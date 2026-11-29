"use client";
import { useEffect, useRef, useState, useContext, type FormEvent } from "react";
import Link from "next/link";
import {
  AttentionApi,
  AttentionError,
  type Application,
  type AttentionSession,
  type Contact,
  type VisitIntent,
  type WeeklyRoute,
} from "./real-api";
import s from "./AttentionReal.module.css";
import shell from "@/components/OperationalShell.module.css";
import { PortalScopeContext } from "@/auth/PortalGuard";
import { recoverOperationalSession } from "@/auth/portal-api";
import { CustomerDirectory } from "./CustomerDirectory";
import { CustomerWorkspace } from "@/domains/customers/CustomerWorkspace";
import login from "@/components/EmployeeLogin.module.css";
const stateLabels = {
  received: "En revisión",
  returned: "Devuelta",
  approved: "Aprobada",
  superseded: "Corregida",
};
type PendingVisit = { routeId: string; intent: VisitIntent };
// Memory only: retain uncertain receipts while the shared access guard remounts this
// screen. Keys include actor/company; no automatic retry across identities or reloads.
let pendingVisitMemory: Record<string, PendingVisit> = {};
export function AttentionReal({ unified = false }: { unified?: boolean }) {
  const expectedScope = useContext(PortalScopeContext);
  const [api] = useState(() => new AttentionApi());
  const [session, setSession] = useState<AttentionSession | null>(null);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const lock = useRef(false);
  const generation = useRef(0);
  const initialRestore = useRef<Promise<AttentionSession> | null>(null);
  const [online, setOnline] = useState(true);
  const [message, setMessage] = useState("");
  const [applications, setApplications] = useState<Application[]>([]);
  const seenApplications = useRef<Set<string> | null>(null);
  const [newApplications, setNewApplications] = useState<string[]>([]);
  const [inboxStale, setInboxStale] = useState(false);
  const [inboxReady, setInboxReady] = useState(false);
  function receiveApplications(rows: Application[]) {
    const pendingIds = new Set(rows.filter(a => a.state === "received").map(a => a.id));
    const seen = seenApplications.current;
    const arrived = seen ? [...pendingIds].filter(id => !seen.has(id)) : [];
    seenApplications.current = new Set([...(seen ?? []), ...rows.map(a => a.id)]);
    setNewApplications(previous => [...new Set([...previous, ...arrived])].filter(id => pendingIds.has(id)));
    setApplications(rows);
    setInboxReady(true);
    setInboxStale(false);
  }
  const [routes, setRoutes] = useState<WeeklyRoute[]>([]);
  const [agendaState, setAgendaState] = useState<"loading" | "error" | "ready">("loading");
  const [customers, setCustomers] = useState<Contact[]>([]);
  const [section, setSection] = useState("Altas");
  useEffect(() => {
    const readSection = () => setSection(window.location.hash === "#clientes" ? "Clientes" : window.location.hash === "#visitas" ? "Visitas extraordinarias" : "Altas");
    readSection();
    window.addEventListener("hashchange", readSection);
    return () => window.removeEventListener("hashchange", readSection);
  }, []);
  function navigateSection(name: string) {
    setSection(name);
  }
  // In-memory only. Uncertain submissions survive reauthentication, isolated by actor/company.
  const [pendingByScope, setPendingByScope] = useState<
    Record<string, PendingVisit>
  >(unified ? pendingVisitMemory : {});
  const scope = session ? `${session.companyId}:${session.employeeId}` : null;
  const pending = scope ? pendingByScope[scope] : undefined;
  function setPending(value: PendingVisit | null) {
    if (!scope) return;
    setPendingByScope((previous) => {
      const next = { ...(unified ? pendingVisitMemory : previous) };
      if (value) next[scope] = value;
      else delete next[scope];
      if (unified) pendingVisitMemory = next;
      return next;
    });
  }
  async function sendVisit(routeId: string, intent: VisitIntent) {
    try {
      await api.visit(routeId, intent);
      setPending(null);
    } catch (error) {
      // These authoritative rejections guarantee this request did not add a visit.
      if (
        error instanceof AttentionError &&
        (error.status === 422 ||
          error.code === "version_conflict" ||
          error.code === "invalid_transition")
      )
        setPending(null);
      throw error;
    }
  }
  async function refresh() {
    const version = generation.current;
    setAgendaState("loading");
    try {
      const captured = await api.checkSession();
      const [a, r, c] = await Promise.all([
        api.applications(),
        api.routes(),
        api.customers(),
      ]);
      await api.checkSession();
      if (version !== generation.current || api.session !== captured)
        throw new AttentionError("stale_response");
      receiveApplications(a.applications);
      setRoutes(r.routes);
      setCustomers(c.customers);
      setAgendaState("ready");
    } catch (error) {
      if (
        version === generation.current &&
        error instanceof AttentionError &&
        (error.status === 401 || error.status === 403)
      )
        clear();
      else if (version === generation.current && !(error instanceof AttentionError && error.code === "stale_response"))
        setAgendaState("error");
      throw error;
    }
  }
  async function searchContacts(query: string): Promise<Contact[]> {
    const version = generation.current;
    const captured = api.session;
    try {
      const result = await api.contacts(query);
      if (version !== generation.current || api.session !== captured)
        throw new AttentionError("stale_response");
      return result.contacts;
    } catch (error) {
      if (version === generation.current && error instanceof AttentionError && [401, 403].includes(error.status)) {
        clear();
        setMessage("La sesión cambió. Ingresa nuevamente.");
      }
      throw error;
    }
  }
  function clear() {
    generation.current += 1;
    api.session = null;
    setSession(null);
    setApplications([]);
    seenApplications.current = null;
    setNewApplications([]);
    setInboxReady(false);
    setInboxStale(false);
    setRoutes([]);
    setCustomers([]);
    setAgendaState("loading");
  }
  useEffect(() => {
    if (!session || loading) return;
    let active = true;
    let polling = false;
    async function poll() {
      if (!active || polling || lock.current || !navigator.onLine || document.visibilityState === "hidden") return;
      polling = true;
      const version = generation.current;
      try {
        const captured = await api.checkSession();
        const result = await api.applications();
        await api.checkSession();
        if (!active || version !== generation.current || api.session !== captured) return;
        receiveApplications(result.applications);
      } catch (error) {
        if (!active || version !== generation.current) return;
        if (error instanceof AttentionError && (error.status === 401 || error.status === 403)) {
          clear();
          setMessage("La sesión venció o no tienes permiso de Atención. Ingresa nuevamente.");
        } else setInboxStale(true);
      } finally { polling = false; }
    }
    const timer = setInterval(() => void poll(), 15000);
    const resume = () => void poll();
    document.addEventListener("visibilitychange", resume);
    window.addEventListener("online", resume);
    return () => {
      active = false;
      clearInterval(timer);
      document.removeEventListener("visibilitychange", resume);
      window.removeEventListener("online", resume);
    };
    // Reads only session-bound API and refs; never closes over form drafts.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [session, loading, api]);
  useEffect(() => {
    if (!session) return;
    let timer: ReturnType<typeof setTimeout>;
    function expire() {
      const remaining = Date.parse(session!.expiresAt) - Date.now();
      if (remaining <= 0) {
        // The server may have slid the expiry on activity: confirm before closing.
        api.checkSession().then((value) => setSession(value)).catch((error) => {
          // A transient failure must not close the screen; retry shortly.
          if (!(error instanceof AttentionError && [401, 403].includes(error.status))) {
            timer = setTimeout(expire, 15000);
            return;
          }
          clear();
          setMessage("La sesión venció. Ingresa nuevamente.");
        });
      } else timer = setTimeout(expire, Math.min(remaining, 2147483647));
    }
    expire();
    return () => clearTimeout(timer);
    // Session expiry must invalidate data and in-flight reads.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [session]);
  useEffect(() => {
    let active = true;
    const connection = () => setOnline(navigator.onLine);
    connection();
    window.addEventListener("online", connection);
    window.addEventListener("offline", connection);
    // StrictMode replays effects; share one restoration so a late first response
    // cannot replace the session reference used by the active refresh.
    const restoration =
      initialRestore.current ??
      (initialRestore.current = unified
        ? recoverOperationalSession(
            "attention",
            () => api.restore(),
            expectedScope,
          )
        : api.restore());
    restoration
      .then(async (value) => {
        if (active) {
          setSession(value);
          try {
            await refresh();
          } catch (error) {
            if (!active || (error instanceof AttentionError && error.code === "stale_response")) return;
            if (error instanceof AttentionError && [401, 403].includes(error.status)) {
              setMessage("La sesión venció o no tienes permiso de Atención. Ingresa nuevamente.");
            } else {
              setInboxStale(true);
              setMessage("No se pudo cargar la información de Atención. Pulsa Actualizar para reintentar.");
            }
          }
        }
      })
      .catch((e) => {
        if (active && !(e instanceof AttentionError && e.status === 401))
          setMessage("No fue posible recuperar la sesión. Ingresa nuevamente.");
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
      generation.current += 1;
      window.removeEventListener("online", connection);
      window.removeEventListener("offline", connection);
    }; /* session restoration only */ // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [api]);
  async function run(action: () => Promise<void>) {
    if (lock.current) return;
    generation.current += 1;
    lock.current = true;
    setBusy(true);
    setMessage("");
    try {
      await action();
    } catch (e) {
      if (e instanceof AttentionError && e.code === "stale_response") return;
      if (
        e instanceof AttentionError &&
        (e.status === 401 || e.status === 403)
      ) {
        clear();
        setMessage(
          "La sesión venció o no tienes permiso de Atención. Ingresa nuevamente.",
        );
      } else if (
        e instanceof AttentionError &&
        (e.code === "version_conflict" || e.code === "invalid_transition")
      ) {
        try {
          await refresh();
          setMessage("La información cambió. Se actualizó la lista; revisa antes de decidir nuevamente.");
        } catch (refreshError) {
          if (refreshError instanceof AttentionError && refreshError.code === "stale_response") return;
          if (refreshError instanceof AttentionError && [401, 403].includes(refreshError.status)) {
            setMessage("La sesión venció o no tienes permiso de Atención. Ingresa nuevamente.");
          } else {
            setInboxStale(true);
            setMessage("La información cambió, pero no se pudo actualizar la lista. Pulsa Actualizar antes de decidir nuevamente.");
          }
        }
      } else if (e instanceof AttentionError && e.code === "weekly_close_conflict") {
        setMessage("La visita requiere revisión por cierre semanal. Conservamos el identificador original; no se confirmó la visita.");
      } else if (e instanceof AttentionError && e.status === 422) {
        setMessage(
          "Revisa los datos de la visita o solicitud. El servidor rechazó el cambio; corrige antes de enviar nuevamente.",
        );
      } else
        setMessage(
          e instanceof AttentionError && e.code === "offline"
            ? "Se requiere conexión. No se guardan operaciones pendientes."
            : "No se pudo confirmar la operación. Reintenta para verificar el resultado.",
        );
    } finally {
      lock.current = false;
      setBusy(false);
    }
  }
  async function signIn(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const form = new FormData(e.currentTarget);
    await run(async () => {
      const value = await api.login(
        String(form.get("employeeNumber")),
        String(form.get("pin")),
      );
      generation.current += 1;
      setSession(value);
      await refresh();
    });
  }
  if (loading)
    return (
      <main className={shell.loginPage}>
        <p role="status">Verificando sesión de Atención…</p>
      </main>
    );
  if (!session && unified)
    return (
      <main className={shell.loginPage}>
        <h1>Recuperar acceso de Atención</h1>
        <p>
          {message ||
            "Tu sesión operativa requiere validación. Vuelve al acceso único y selecciona Atención."}
        </p>
        <Link href="/">Ir al acceso único</Link>
      </main>
    );
  if (!session)
    return (
      <main className={shell.loginPage}>
        <Link href="/">← Todos los portales</Link>
        <form className={login.form} onSubmit={signIn}>
          <p className={login.eyebrow}>Acceso operativo · Odoo</p>
          <h1>Vafri Atención</h1>
          <p>Ingresa con tu ID de empleado y NIP autorizado para Atención.</p>
          <label>
            Número de empleado
            <input name="employeeNumber" autoComplete="username" required />
          </label>
          <label>
            NIP
            <input
              name="pin"
              type="password"
              autoComplete="current-password"
              inputMode="numeric"
              required
            />
          </label>
          <button disabled={busy || !online}>Ingresar a Atención</button>
          {message && <p role="alert">{message}</p>}
        </form>
        <Link href="/atencion-demo">Ver demostración con datos simulados</Link>
      </main>
    );
  return (
    <div className={unified ? s.page : shell.page}>
      {!unified && (
        <header className={shell.header}>
          <Link href="/">Vafri · Atención</Link>
          <div className={shell.headerInfo}>
            <span>
              Operación real · Empresa {session.companyId} · {session.name}
            </span>
            <button
              disabled={busy}
              onClick={() =>
                run(async () => {
                  await api.logout();
                  clear();
                })
              }
            >
              Cerrar sesión
            </button>
          </div>
        </header>
      )}
      <main className={shell.workspace}>
        <div className={s.root}>
          <header className={s.heading}><div><h1>{section}</h1>
          <p role="status" aria-live="polite">
            {inboxReady ? `Altas pendientes: ${applications.filter(a => a.state === "received").length}` : inboxStale ? "No se pudieron consultar las altas pendientes." : "Consultando altas pendientes…"}
          </p>
          </div><button disabled={busy || !online} onClick={() => run(refresh)}>Actualizar</button></header>
          {(inboxStale || !online) && <p role="status">Pendientes sin actualizar. Se conserva la última consulta; se reintentará al recuperar conexión.</p>}
          {newApplications.length > 0 && (
            <aside className={s.notice} aria-label="Avisos de altas">
              <p role="status" aria-live="polite">Nuevas altas por revisar: {newApplications.length}</p>
              <button onClick={() => { setSection("Altas"); setNewApplications([]); }}>Ver altas</button>
              <button onClick={() => setNewApplications([])}>Cerrar aviso</button>
            </aside>
          )}
          {!online && (
            <p role="alert">
              Sin conexión. Se requiere conexión para guardar; no se encolan
              cambios.
            </p>
          )}
          {message && (
            <p role="status" className={s.notice}>
              {message}
            </p>
          )}
          {section === "Clientes" && <><CustomerWorkspace /><CustomerDirectory contactsOnly key={JSON.stringify([scope, session.deviceId, session.csrfToken, expectedScope, generation.current, agendaState])} searchContacts={!expectedScope || expectedScope.companyId === session.companyId ? searchContacts : undefined} customers={customers} companyId={session.companyId} status={agendaState} onApplications={() => navigateSection("Altas")} onVisits={() => navigateSection("Visitas extraordinarias")} /></>}
          {section === "Altas" && (
            <>
              <p>
                Autoriza clientes para esta empresa. No concede crédito ni
                permisos de venta.
              </p>
              {inboxReady && !inboxStale && !applications.length && (
                <p>No hay solicitudes para esta empresa.</p>
              )}
              {applications.map((a) => (
                <article key={`${a.id}:${a.revision}`} className={s.application}>
                  <div className={s.applicationHeading}>
                  <span className={s.badge} data-state={a.state}>
                    {stateLabels[a.state]} · Revisión {a.revision}
                  </span>
                  <h2>{a.payload.businessName}</h2>
                  <p>
                    {a.payload.contactName} · {a.payload.phone}
                  </p>
                  </div>
                  <details className={s.review}><summary>{a.state === "received" ? "Revisar alta" : "Ver detalle"}</summary><div className={s.reviewBody}>
                  <dl className={s.facts}><div><dt>Dirección</dt><dd>{a.payload.address}</dd></div><div><dt>Notas de ruta</dt><dd>{a.payload.routeNotes || "Sin notas"}</dd></div></dl>
                  <p>
                    Recibida:{" "}
                    {Number.isFinite(Date.parse(a.receivedAt))
                      ? new Intl.DateTimeFormat("es-MX", {
                          dateStyle: "medium",
                          timeStyle: "short",
                        }).format(new Date(a.receivedAt))
                      : "Fecha no disponible"}
                  </p>
                  {a.previousApplicationId && (
                    <p>Corrección de una solicitud anterior</p>
                  )}
                  {a.supersededById && <p>Sustituida por una corrección</p>}
                  {a.reason && <p>Decisión: {a.reason}</p>}
                  {a.partnerId && <p>Cliente autorizado para esta empresa</p>}
                  {a.state === "received" && (
                    <DecisionForm
                      api={api}
                      onFailure={(error) => {
                        if (
                          error instanceof AttentionError &&
                          (error.status === 401 || error.status === 403)
                        ) {
                          clear();
                          setMessage("La sesión cambió. Ingresa nuevamente.");
                        }
                      }}
                      disabled={busy || !online}
                      onDecision={(decision, reason, partnerId) =>
                        run(async () => {
                          await api.decide(
                            a.id,
                            a.revision,
                            decision,
                            reason,
                            partnerId,
                          );
                          await refresh();
                          setMessage("Decisión registrada.");
                        })
                      }
                    />
                  )}
                  </div></details>
                </article>
              ))}
            </>
          )}
          {section === "Visitas extraordinarias" && (
            <>
              <p>
                Agrega una visita sin modificar las paradas originales ni el
                inventario.
              </p>
              {pending && (
                <div className={s.panel}>
                  <p>
                    Visita pendiente de confirmación:{" "}
                    {customers.find(
                      (customer) => customer.id === pending.intent.customerId,
                    )?.name ?? "Cliente autorizado"}{" "}
                    · {pending.intent.scheduledDate}. El reintento conserva el
                    identificador original.
                  </p>
                  <button
                    disabled={busy || !online}
                    onClick={() =>
                      run(async () => {
                        await sendVisit(pending.routeId, pending.intent);
                        await refresh();
                        setMessage("Visita confirmada.");
                      })
                    }
                  >
                    Reintentar misma visita
                  </button>
                </div>
              )}
              {agendaState === "loading" && <p role="status">Consultando agenda…</p>}
              {agendaState === "error" && <p role="status">No se pudo consultar la agenda. Pulsa Actualizar para reintentar.</p>}
              {agendaState === "ready" && !routes.length && <p>No hay recorridos publicados.</p>}
              {agendaState === "ready" && routes.map((r) => (
                <article className={s.panel} key={`${r.id}:${r.revision}`}>
                  <h2>
                    {r.name} · {r.sellerName}
                  </h2>
                  <p>
                    {r.startDate} al {r.endDate} · Revisión {r.revision}
                  </p>
                  <ul>
                    {r.stops.map((stop) => (
                      <li key={stop.id}>
                        {stop.scheduledDate} · {stop.sequence}.{" "}
                        {stop.customerName} ·{" "}
                        {stop.kind === "extraordinary"
                          ? "Extraordinaria"
                          : "Programada"}
                      </li>
                    ))}
                  </ul>
                  <form
                    onSubmit={(e) => {
                      e.preventDefault();
                      const f = new FormData(e.currentTarget);
                      const intent = {
                        id: crypto.randomUUID(),
                        expectedRevision: r.revision,
                        customerId: String(f.get("customer")),
                        scheduledDate: String(f.get("date")),
                        reason: String(f.get("reason")),
                      };
                      if (!intent.reason.trim()) return;
                      void run(async () => {
                        setPending({ routeId: r.id, intent });
                        await sendVisit(r.id, intent);
                        await refresh();
                        setMessage("Visita agregada.");
                      });
                    }}
                  >
                    <fieldset
                      disabled={
                        busy || !online || !!pending || !customers.length
                      }
                    >
                      <label>
                        Cliente autorizado
                        <select name="customer" required>
                          <option value="">Selecciona un cliente</option>
                          {customers.map((c) => (
                            <option key={c.id} value={c.id}>
                              {c.name}
                            </option>
                          ))}
                        </select>
                      </label>
                      <label>
                        Fecha de visita
                        <input
                          name="date"
                          type="date"
                          min={r.startDate}
                          max={r.endDate}
                          required
                        />
                      </label>
                      <label>
                        Motivo de la visita
                        <textarea name="reason" required maxLength={2000} />
                      </label>
                      <button>Agregar visita extraordinaria</button>
                    </fieldset>
                  </form>
                </article>
              ))}
            </>
          )}
        </div>
      </main>
      {!unified && <nav
        className={shell.navigation}
        aria-label="Navegación de Atención"
        style={{ gridTemplateColumns: "repeat(3,minmax(0,1fr))" }}
      >
        {["Altas", "Clientes", "Visitas extraordinarias"].map((name) => (
          <button
            key={name}
            aria-current={section === name ? "page" : undefined}
            onClick={() => navigateSection(name)}
          >
            {name}{name === "Altas" && inboxReady && <span aria-hidden="true"> · {applications.filter(a => a.state === "received").length}</span>}
          </button>
        ))}
      </nav>}
    </div>
  );
}
function DecisionForm({
  api,
  disabled,
  onDecision,
  onFailure,
}: {
  api: AttentionApi;
  onFailure: (error: unknown) => void;
  disabled: boolean;
  onDecision: (
    decision: "approve" | "return",
    reason: string,
    partnerId?: string,
  ) => Promise<void>;
}) {
  const [mode, setMode] = useState("new");
  const [query, setQuery] = useState("");
  const [contacts, setContacts] = useState<Contact[]>([]);
  const [selected, setSelected] = useState("");
  const [reason, setReason] = useState("");
  const [searching, setSearching] = useState(false);
  const [error, setError] = useState("");
  const searchGeneration = useRef(0);
  const mounted = useRef(true);
  useEffect(() => {
    mounted.current = true;
    return () => { mounted.current = false; searchGeneration.current += 1; };
  }, []);
  function invalidateSearch() {
    searchGeneration.current += 1;
    setContacts([]);
    setSelected("");
    setSearching(false);
    setError("");
  }
  return (
    <form
      onSubmit={(e) => {
        e.preventDefault();
        const decision = (e.nativeEvent as SubmitEvent).submitter?.getAttribute(
          "value",
        ) as "approve" | "return";
        if (!reason.trim() || !decision) return;
        if (decision === "approve" && mode === "existing" && !selected) {
          setError("Selecciona explícitamente un contacto.");
          return;
        }
        void onDecision(
          decision,
          reason,
          mode === "existing" ? selected : undefined,
        );
      }}
    >
      <fieldset disabled={disabled}>
        <label>
          Destino del alta
          <select
            value={mode}
            onChange={(e) => {
              setMode(e.target.value);
              invalidateSearch();
            }}
          >
            <option value="new">
              Crear contacto exclusivo de esta empresa
            </option>
            <option value="existing">Vincular contacto existente</option>
          </select>
        </label>
        {mode === "existing" && (
          <>
            <label>
              Buscar contacto
              <input
                value={query}
                minLength={2}
                maxLength={100}
                onChange={(e) => {
                  setQuery(e.target.value);
                  invalidateSearch();
                }}
              />
            </label>
            <button
              type="button"
              disabled={searching || query.trim().length < 2}
              onClick={async () => {
                const ticket = ++searchGeneration.current;
                setSearching(true);
                setError("");
                try {
                  const result = await api.contacts(query);
                  if (mounted.current && ticket === searchGeneration.current) setContacts(result.contacts);
                } catch (error) {
                  if (!mounted.current) return;
                  // Revocation remains authoritative even if the search text changed.
                  if (error instanceof AttentionError && [401, 403].includes(error.status)) onFailure(error);
                  if (ticket === searchGeneration.current) setError(
                    "No fue posible buscar contactos. Revisa la sesión y conexión.",
                  );
                } finally {
                  if (mounted.current && ticket === searchGeneration.current) setSearching(false);
                }
              }}
            >
              Buscar contactos
            </button>
            <label>
              Contacto existente
              <select
                value={selected}
                onChange={(e) => setSelected(e.target.value)}
              >
                <option value="">Selecciona un contacto</option>
                {contacts.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.name} · {c.phone} · {c.address}
                  </option>
                ))}
              </select>
            </label>
          </>
        )}
        <label>
          Motivo de la decisión
          <textarea
            value={reason}
            onChange={(e) => setReason(e.target.value)}
            required
            maxLength={2000}
          />
        </label>
        {error && <p role="alert">{error}</p>}
        <div className={s.actions}>
          <button
            className={s.primary}
            value="approve"
            disabled={!reason.trim() || (mode === "existing" && !selected)}
          >
            Aprobar alta
          </button>
          <button value="return" disabled={!reason.trim()}>
            Devolver con motivo
          </button>
        </div>
      </fieldset>
    </form>
  );
}
