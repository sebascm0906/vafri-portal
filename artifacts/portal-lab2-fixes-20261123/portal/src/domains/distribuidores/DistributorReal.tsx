"use client";
import { useContext, useEffect, useRef, useState } from "react";
import { PortalScopeContext } from "@/auth/PortalGuard";
import {
  DistributorApi,
  DistributorError,
  type DistributorRequest,
  type Submitted,
  type DistributorWorkspace,
} from "./real-api";
import styles from "./distribuidores.module.css";
import ui from "./DistributorReal.module.css";
import { NewRequest } from "./NewRequest";
import {requestState, cutoffClosed} from "./request-state";
const format = (value: string, zone: string) =>
  new Intl.DateTimeFormat("es-MX", {
    timeZone: zone,
    dateStyle: "medium",
    timeStyle: "short",
  }).format(new Date(value));
const message = (error: unknown) => {
  const code = error instanceof DistributorError ? error.code : "";
  return (
    (
      {
        unauthenticated:
          "Tu sesión terminó o cambió el acceso. Ingresa de nuevo desde el portal.",
        forbidden: "Este acceso ya no está autorizado.",
        cutoff_reached:
          "El corte ya ocurrió. Actualiza para consultar la asignación guardada.",
        revision_conflict:
          "La solicitud cambió en Odoo. Actualiza y revisa la información antes de guardar.",
        no_open_cutoff:
          "No hay un corte abierto, así que la solicitud no se envió. Contacta a Atención a Cliente.",
        product_unavailable:
          "Un producto de la solicitud ya no está disponible. Contacta a Atención a Cliente.",
        classification_pending:
          "Un producto de la solicitud no tiene línea comercial. Contacta a Atención a Cliente.",
        mixed_request_classes:
          "La solicitud mezcla misceláneo con pastas o tacón. Contacta a Atención a Cliente para separarla.",
        empty_request: "La solicitud no tiene productos.",
        invalid_request: "Revisa la selección de factura y razón social.",
        not_found: "Esta solicitud ya no está disponible.",
      } as Record<string, string>
    )[code] ||
    "No se pudo confirmar el resultado. Actualiza para consultar lo guardado en Odoo antes de intentar otro cambio."
  );
};
function Assignment({
  row,
  view,
  disabled,
  onSave,
}: {
  row: DistributorRequest;
  view: DistributorWorkspace;
  disabled: boolean;
  onSave: (row: DistributorRequest, invoice: boolean, entity: string) => void;
}) {
  const [invoice, setInvoice] = useState(
    row.confirmation ? (row.confirmation.requiresInvoice ? "yes" : "no") : "",
  );
  const [entity, setEntity] = useState(row.confirmation?.entityId ?? "");
  const closed = row.cutoffReached || !row.cutoff;
  return (
    <form
      onSubmit={(e) => {
        e.preventDefault();
        if (invoice && entity && !disabled && !closed)
          onSave(row, invoice === "yes", entity);
      }}
    >
      <fieldset className={styles.fields} disabled={disabled || closed}>
        <legend>Definición fiscal de {row.name}</legend>
        <label>
          ¿Requieres factura?
          <select value={invoice} onChange={(e) => setInvoice(e.target.value)}>
            <option value="">Selecciona una opción</option>
            <option value="yes">Sí, requiero factura</option>
            <option value="no">No requiero factura</option>
          </select>
        </label>
        <label>
          Razón social de destino
          <select value={entity} onChange={(e) => setEntity(e.target.value)}>
            <option value="">Selecciona tu razón social</option>
            {view.entities.map((item) => (
              <option key={item.id} value={item.id}>
                {item.name}
              </option>
            ))}
          </select>
        </label>
        <button
          className={styles.primary}
          disabled={
            disabled ||
            closed ||
            !invoice ||
            !entity ||
            !view.entities.some((e) => e.id === entity)
          }
        >
          {row.confirmation
            ? "Guardar cambio de asignación"
            : "Confirmar asignación"}
        </button>
      </fieldset>
    </form>
  );
}
export function DistributorReal() {
  const scope = useContext(PortalScopeContext);
  const identityId = scope?.identityId,
    accessId = scope?.accessId,
    companyId = scope?.companyId;
  const [view, setView] = useState<DistributorWorkspace | null>(null);
  const [section, setSection] = useState("Solicitudes");
  const [query, setQuery] = useState("");
  const [created, setCreated] = useState<string[]>([]);
  const [api, setApi] = useState<DistributorApi | null>(null);
  const matching =
    view?.requests.filter((row) =>
      [
        row.name,
        ...row.lines.flatMap((line) => [line.code, line.description]),
      ].some((value) =>
        value
          .toLocaleLowerCase("es-MX")
          .includes(query.trim().toLocaleLowerCase("es-MX")),
      ),
    ) ?? [];
  const [elapsed, setElapsed] = useState(0);
  useEffect(() => {
    const started = performance.now();
    const timer = setInterval(
      () => setElapsed(performance.now() - started),
      1000,
    );
    return () => clearInterval(timer);
  }, [view]);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [busy, setBusy] = useState(true);
  const [blocked, setBlocked] = useState(false);
  const control = useRef<{
    api: DistributorApi;
    active: boolean;
    working: boolean;
  } | null>(null);
  async function refresh() {
    const current = control.current;
    if (!current || !current.active || current.working) return;
    current.working = true;
    setBusy(true);
    setNotice("");
    try {
      const result = await current.api.read();
      if (current.active) {
        setElapsed(0);
        setView(result);
        setError("");
        setBlocked(false);
      }
    } catch (e) {
      if (current.active) {
        setView(null);
        setBlocked(true);
        setError(message(e));
      }
    } finally {
      current.working = false;
      if (current.active) setBusy(false);
    }
  }
  useEffect(() => {
    if (!identityId || !accessId || !companyId) return;
    const current = {
      api: new DistributorApi({ identityId, accessId, companyId }),
      active: true,
      working: true,
    };
    control.current = current;
    current.api
      .read()
      .then((result) => {
        if (current.active) {
          setApi(current.api);
          setElapsed(0);
          setView(result);
          setError("");
          setBlocked(false);
        }
      })
      .catch((e) => {
        if (current.active) {
          setView(null);
          setError(message(e));
          setBlocked(true);
        }
      })
      .finally(() => {
        current.working = false;
        if (current.active) setBusy(false);
      });
    return () => {
      current.active = false;
      current.api.dispose();
    };
  }, [identityId, accessId, companyId]);
  async function save(
    row: DistributorRequest,
    invoice: boolean,
    entity: string,
  ) {
    const current = control.current;
    if (!current || !current.active || current.working || blocked) return;
    current.working = true;
    setBusy(true);
    setError("");
    setNotice("");
    try {
      const result = await current.api.confirm(
        row.id,
        row.revision,
        invoice,
        entity,
      );
      if (current.active) {
        setElapsed(0);
        setView(result);
        setBlocked(false);
        setNotice("Confirmación guardada en Odoo.");
      }
    } catch (e) {
      if (current.active) {
        setBlocked(true);
        setError(message(e));
        if (
          e instanceof DistributorError &&
          ["unauthenticated", "forbidden"].includes(e.code)
        )
          setView(null);
      }
    } finally {
      current.working = false;
      if (current.active) setBusy(false);
    }
  }
  function submitted(result: Submitted) {
    setElapsed(0);
    setView(result);
    setCreated(result.created);
    setQuery("");
    setSection("Solicitudes");
    setNotice(
      result.created.length > 1
        ? "Solicitud enviada en dos partes, porque el misceláneo va aparte de pastas y tacón. Falta confirmar la factura de cada una."
        : "Solicitud enviada. Falta confirmar si requieres factura.",
    );
  }
  return (
    <main
      className={`${styles.portal} ${ui.portal}`}
      
    >
      <nav
        aria-label="Distribuidores"
        className={ui.navigation}
      >
        {["Inicio", ...(view?.ordering ? ["Nueva solicitud"] : []), "Solicitudes", "Razones sociales", "Ayuda"].map((name) => (
          <button
            key={name}
            aria-pressed={section === name}
            onClick={() => {
              setSection(name);
              setNotice("");
            }}
          >
            {name}
          </button>
        ))}
      </nav>
      <section className={styles.hero}>
        <span className={styles.eyebrow}>DISTRIBUIDORES</span>
        <h1>{view?.account.name ?? "Solicitudes de distribuidor"}</h1>
        <p>
          Consulta tus solicitudes y define su asignación fiscal antes del
          corte.
        </p>
        <button disabled={busy} onClick={() => void refresh()}>
          Actualizar
        </button>
        {view && (
          <p>Última consulta: {format(view.serverNow, "America/Monterrey")}</p>
        )}
      </section>
      {busy && <p role="status">Consultando Odoo…</p>}
      {error && <p role="alert">{error}</p>}
      {notice && <p role="status">{notice}</p>}
      {view && <div className={ui.counts} aria-label="Estado de solicitudes">{([['pending','Por confirmar'],['attention','Requieren Atención'],['confirmed','Confirmadas']] as const).map(([state,label])=><div key={state}><strong>{view.requests.filter(r=>requestState(r,view.serverNow,elapsed)===state).length}</strong><span>{label}</span></div>)}</div>}
      {view && section === "Inicio" && (
        <section className={styles.card}>
          <h2>Tu cola de solicitudes</h2>
          <p>
            {view.requests.length} solicitudes en total. Las solicitudes sin confirmar con corte vencido o sin corte configurado requieren Atención a Cliente.
          </p>
          <p>
            Se muestran primero las solicitudes más antiguas. Las cantidades
            solicitadas no representan existencias reservadas.
          </p>
          <button onClick={() => setSection("Solicitudes")}>
            Ver solicitudes
          </button>
        </section>
      )}
      {view?.ordering && api && scope && (
        <div hidden={section !== "Nueva solicitud"}>
          <NewRequest
            key={scope.accessId}
            api={api}
            ordering={view.ordering}
            closed={
              !view.ordering.period ||
              Date.parse(view.ordering.period.cutoff) <=
                Date.parse(view.serverNow) + elapsed
            }
            disabled={busy || blocked}
            onSent={submitted}
          />
        </div>
      )}
      {view && section === "Razones sociales" && (
        <section className={styles.card}>
          <h2>Razones sociales autorizadas</h2>
          {view.entities.length ? (
            <ul>
              {view.entities.map((e) => (
                <li key={e.id}>{e.name}</li>
              ))}
            </ul>
          ) : (
            <p>
              No tienes razones sociales autorizadas. Contacta a Atención a
              Cliente.
            </p>
          )}
        </section>
      )}
      {section === "Ayuda" && (
        <section className={styles.card}>
          <h2>Ayuda</h2>
          {view?.ordering && (
            <p>
              En Nueva solicitud busca por clave, FMSI, marca o nombre, agrega
              las piezas y envía. No aparta existencias. Si te equivocas
              después de enviar, contacta a Atención a Cliente.
            </p>
          )}
          <p>
            Confirma si requieres factura y selecciona una razón social
            autorizada. Puedes cambiar la asignación hasta el corte indicado en
            cada solicitud.
          </p>
          <p>
            Después del corte, las solicitudes sin confirmar permanecen en cola.
            Contacta a Atención a Cliente para resolverlas por teléfono.
          </p>
          <p>
            Se requiere conexión. Si no puedes comprobar un cambio, pulsa
            Actualizar para consultar el resultado antes de intentarlo
            nuevamente.
          </p>
        </section>
      )}
      {view && section === "Solicitudes" && (
        <label>
          Buscar solicitud o producto
          <input value={query} onChange={(e) => setQuery(e.target.value)} />
        </label>
      )}
      {view &&
        section === "Solicitudes" &&
        (matching.length ? (
          matching.map((stored) => {
            const row = {
              ...stored,
              cutoffReached:
                cutoffClosed(stored, view.serverNow, elapsed),
            };
            return (
              <section className={styles.card} key={row.id}>
                <span className={styles.eyebrow}>
                  {row.region || "Sin región configurada"} ·{" "}
                  {format(row.createdAt, row.timeZone)}
                </span>
                <h2>{row.name}</h2>
                <p className={ui.state} data-state={requestState(row,view.serverNow,elapsed)}>{row.confirmation ? (row.cutoffReached ? "Confirmada · Asignación bloqueada al corte" : "Confirmada para corte") : row.cutoffReached ? "Requiere Atención · No disponible para confirmar" : "Por confirmar"}</p>
                <p>
                  {row.cutoff
                    ? `Corte: ${format(row.cutoff, row.timeZone)} (${row.timeZone})`
                    : "Sin corte configurado. Contacta a Atención a Cliente."}
                </p>
                <details className={ui.detail} open={created.includes(row.id) || undefined}><summary>Ver detalle y asignación · {row.lines.length} {row.lines.length === 1 ? "producto" : "productos"}</summary>
                <ul>
                  {row.lines.map((line, index) => (
                    <li key={index}>
                      {line.description} · {line.code} · Cantidad:{" "}
                      {line.quantity}{" "}
                      {line.unit
                        ? line.unit === "pieza" && line.quantity !== 1
                          ? "piezas"
                          : line.unit
                        : "(unidad sin especificar)"}
                    </li>
                  ))}
                </ul>
                <Assignment
                  key={`${row.id}:${row.revision}`}
                  row={row}
                  view={view}
                  disabled={busy || blocked}
                  onSave={(r, i, e) => void save(r, i, e)}
                />
                {row.confirmation && (
                  <p>
                    Guardado en Odoo: factura{" "}
                    {row.confirmation.requiresInvoice ? "sí" : "no"} ·{" "}
                    {view.entities.find(
                      (e) => e.id === row.confirmation?.entityId,
                    )?.name ?? "Razón social previamente autorizada"}
                    .
                  </p>
                )}
                </details>
                <details className={ui.detail}><summary>Historial ({row.audit.length})</summary>
                {row.audit.length ? (
                  <ul>
                    {row.audit.map((a) => (
                      <li key={a.id}>
                        {a.actorName} · {format(a.timestamp, row.timeZone)} ·{" "}
                        {a.previous
                          ? `Factura ${a.previous.requiresInvoice ? "sí" : "no"}, ${view.entities.find((e) => e.id === a.previous?.entityId)?.name ?? "razón social anterior"}`
                          : "Sin confirmar"}{" "}
                        → Factura {a.next.requiresInvoice ? "sí" : "no"},{" "}
                        {view.entities.find((e) => e.id === a.next.entityId)
                          ?.name ?? "razón social registrada"}
                      </li>
                    ))}
                  </ul>
                ) : (
                  <p>Todavía no hay confirmaciones.</p>
                )}
                </details>
              </section>
            );
          })
        ) : (
          <p>No hay solicitudes que mostrar.</p>
        ))}
    </main>
  );
}
