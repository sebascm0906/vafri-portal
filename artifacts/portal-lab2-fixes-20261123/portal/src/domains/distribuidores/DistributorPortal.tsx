"use client";
import { useEffect, useRef, useState } from "react";
import type { PortalDomainProps } from "../portal-domain";
import {
  createDistributorApi,
  DEMO_BEFORE,
  DEMO_AFTER,
  type DistributorRequest,
  type DistributorView,
} from "./api";
import s from "./distribuidores.module.css";
const date = (value: string) =>
  new Intl.DateTimeFormat("es-MX", {
    timeZone: "America/Mexico_City",
    dateStyle: "medium",
    timeStyle: "short",
  }).format(new Date(value));
function requestStatus(r: DistributorRequest, closed: boolean) {
  return r.confirmation
    ? closed
      ? "Asignación bloqueada al corte"
      : "Confirmada para corte"
    : closed
      ? "En cola · Contactar a Vafri"
      : "Pendiente de confirmación";
}
function Assignment({
  request,
  view,
  online,
  onSave,
}: {
  request: DistributorRequest;
  view: DistributorView;
  online: boolean;
  onSave: (invoice: boolean | null, entity: string) => void;
}) {
  const [invoice, setInvoice] = useState(
    request.confirmation
      ? request.confirmation.requiresInvoice
        ? "yes"
        : "no"
      : "",
  );
  const [entity, setEntity] = useState(request.confirmation?.entityId ?? "");
  return (
    <form
      onSubmit={(e) => {
        e.preventDefault();
        onSave(
          invoice === "yes" ? true : invoice === "no" ? false : null,
          entity,
        );
      }}
    >
      <fieldset disabled={!online || view.cutoffReached} className={s.fields}>
        <legend>Definición fiscal de {request.id}</legend>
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
            {view.entities.map((e) => (
              <option key={e.id} value={e.id}>
                {e.name}
              </option>
            ))}
          </select>
        </label>
        <p>
          Confirma ambos datos. Podrás modificarlos antes del corte; cada cambio
          quedará registrado.
        </p>
        <button className={s.primary} type="submit">
          {request.confirmation
            ? "Guardar cambio de asignación"
            : "Confirmar asignación"}
        </button>
      </fieldset>
    </form>
  );
}
export function DistributorPortal({
  session,
  section,
  online,
  navigate,
}: PortalDomainProps) {
  const runtime = useRef({ now: DEMO_BEFORE, online });
  useEffect(() => {
    runtime.current.online = online;
  }, [online, runtime]);
  // The factory stores these callbacks; only domain operations read the current environment.
  // eslint-disable-next-line react-hooks/refs
  const [api] = useState(() =>
    createDistributorApi(
      () => new Date(runtime.current.now),
      () => runtime.current.online,
    ),
  );
  const [view, setView] = useState(() => api.read(session));
  const [selected, setSelected] = useState("");
  const [query, setQuery] = useState("");
  const [notice, setNotice] = useState<{
    section: string;
    text: string;
    error: boolean;
  } | null>(null);
  const filtered = view.requests.filter((r) =>
    `${r.id} ${r.lines.map((l) => `${l.code} ${l.description}`).join(" ")}`
      .toLowerCase()
      .includes(query.toLowerCase()),
  );
  const current = filtered.find((r) => r.id === selected) ?? filtered[0];
  const pending = view.requests.filter((r) => r.confirmation === null).length;
  function save(invoice: boolean | null, entity: string) {
    if (!current) return;
    try {
      api.confirm(session, current.id, invoice, entity);
      setView(api.read(session));
      setNotice({
        section,
        text: "Asignación guardada en la demo. La solicitud sigue en cola para revisión de Vafri.",
        error: false,
      });
    } catch (error) {
      setNotice({
        section,
        text:
          error instanceof Error
            ? error.message
            : "No fue posible guardar la asignación.",
        error: true,
      });
    }
  }
  return (
    <div className={s.portal}>
      <section className={s.hero}>
        <span className={s.eyebrow}>
          TU DISTRIBUCIÓN · {view.account.region}
        </span>
        <h2>Tu material, con destino definido.</h2>
        <p>
          {view.account.name} · Código {view.account.code}
        </p>
        <p>
          Revisa tus solicitudes y confirma cómo deseas documentarlas antes del
          corte.
        </p>
      </section>
      <section className={s.cutoff} aria-label="Corte de demostración">
        <div>
          <strong>
            {view.cutoffReached
              ? "Corte cerrado · Asignaciones bloqueadas"
              : "Corte abierto · Puedes confirmar o cambiar"}
          </strong>
          <p>Corte simulado: {date(view.cutoff)} · Ciudad de México.</p>
          <p>
            Horario real pendiente de acordar con Vafri. Reloj de la demo:{" "}
            {date(view.now)}.
          </p>
        </div>
        <label>
          Escenario de corte
          <select
            value={view.now}
            onChange={(e) => {
              runtime.current.now = e.target.value;
              setView(api.read(session));
              setNotice(null);
            }}
          >
            <option value={DEMO_BEFORE}>Antes del corte</option>
            <option value={DEMO_AFTER}>Después del corte</option>
          </select>
        </label>
      </section>
      {!online && (
        <p className={s.warning} role="status">
          Sin conexión: puedes consultar. Las confirmaciones están bloqueadas y
          no se guardan en una cola offline.
        </p>
      )}
      {notice?.section === section && (
        <p
          className={notice.error ? s.error : s.success}
          role={notice.error ? "alert" : "status"}
        >
          {notice.text}
        </p>
      )}
      {section === "Inicio" && (
        <>
          <div className={s.metrics}>
            <article>
              <strong>{view.requests.length}</strong>
              <span>Solicitudes en cola</span>
            </article>
            <article>
              <strong>{pending}</strong>
              <span>Sin confirmación</span>
            </article>
            <article>
              <strong>{view.requests.length - pending}</strong>
              <span>Con asignación</span>
            </article>
          </div>
          <section className={s.card}>
            <h3>Primero, lo acumulado</h3>
            <p>
              Las solicitudes se muestran de la más antigua a la más reciente.
              Confirmar los datos no cambia su lugar en la cola FIFO de
              atención.
            </p>
            <button
              className={s.primary}
              onClick={() => navigate("Solicitudes")}
            >
              Revisar mis solicitudes
            </button>
          </section>
          <section className={s.card}>
            <h3>Lo que ocurre después</h3>
            <p>
              Vafri revisa la asignación y continúa con documentación,
              inventario y cobranza. Si no confirmas factura y razón social
              antes del corte, tu material permanece en cola hasta que Vafri
              acuerde la definición contigo por teléfono.
            </p>
          </section>
        </>
      )}
      {section === "Solicitudes" && (
        <>
          <label>
            Buscar solicitud o producto
            <input
              type="search"
              value={query}
              onChange={(e) => {
                setQuery(e.target.value);
                setNotice(null);
              }}
              placeholder="Ej. SOL-D101 o filtro"
            />
          </label>
          <div className={s.split}>
            <section aria-label="Mis solicitudes FIFO" className={s.list}>
              {filtered.map((r) => (
                <button
                  key={r.id}
                  aria-pressed={r.id === current?.id}
                  onClick={() => {
                    setSelected(r.id);
                    setNotice(null);
                  }}
                >
                  <strong>{r.id}</strong>
                  <span>{date(r.createdAt)}</span>
                  <span>{requestStatus(r, view.cutoffReached)}</span>
                </button>
              ))}
              {!filtered.length && (
                <p>No hay solicitudes que coincidan con tu búsqueda.</p>
              )}
            </section>
            {current && (
              <article
                className={s.card}
                aria-label={`Detalle de ${current.id}`}
              >
                <span className={s.eyebrow}>
                  POSICIÓN FIFO{" "}
                  {view.requests.findIndex((r) => r.id === current.id) + 1}
                </span>
                <h3>{current.id}</h3>
                <p>{requestStatus(current, view.cutoffReached)}</p>
                <ul>
                  {current.lines.map((l) => (
                    <li key={l.code}>
                      <strong>
                        {l.code} · {l.description}
                      </strong>
                      <p>Cantidad solicitada: {l.quantity}</p>
                    </li>
                  ))}
                </ul>
                {view.cutoffReached && (
                  <p className={s.warning}>
                    {current.confirmation
                      ? "La asignación quedó bloqueada al corte. Para revisar una excepción, contacta a tu ejecutivo de Vafri."
                      : "La solicitud permanece en cola sin asignación. Contacta a tu ejecutivo de Vafri para resolver la confirmación por teléfono."}
                  </p>
                )}
                <Assignment
                  key={`${current.id}-${current.confirmation?.entityId}-${current.confirmation?.requiresInvoice}-${view.cutoffReached}`}
                  request={current}
                  view={view}
                  online={online}
                  onSave={save}
                />
                <h4>Historial de asignación</h4>
                <ol>
                  {view.audit
                    .filter((a) => a.requestId === current.id)
                    .map((a, i) => (
                      <li key={`${a.timestamp}-${i}`}>
                        <p>
                          {a.previous
                            ? "Cambio de asignación"
                            : "Primera confirmación"}{" "}
                          · {date(a.timestamp)}
                        </p>
                        <p>
                          {a.actorName} · {a.actorCode}
                        </p>
                        {a.previous && (
                          <p>
                            Anterior:{" "}
                            {
                              view.entities.find(
                                (e) => e.id === a.previous!.entityId,
                              )?.name
                            }{" "}
                            ·{" "}
                            {a.previous.requiresInvoice
                              ? "Con factura"
                              : "Sin factura"}
                          </p>
                        )}
                        <p>
                          Actual:{" "}
                          {
                            view.entities.find((e) => e.id === a.next.entityId)
                              ?.name
                          }{" "}
                          ·{" "}
                          {a.next.requiresInvoice
                            ? "Con factura"
                            : "Sin factura"}
                        </p>
                      </li>
                    ))}
                </ol>
                {!view.audit.some((a) => a.requestId === current.id) && (
                  <p>Aún no hay confirmaciones registradas.</p>
                )}
              </article>
            )}
          </div>
        </>
      )}
      {section === "Razones sociales" && (
        <section className={s.card}>
          <h3>Razones sociales de tu cuenta</h3>
          <p>
            Son ejemplos de demostración. En producción sólo estarán disponibles
            los registros autorizados de tu distribuidor.
          </p>
          <ul>
            {view.entities.map((e) => (
              <li key={e.id}>
                <strong>{e.name}</strong>
                <p>{e.id} · Disponible para asignación</p>
              </li>
            ))}
          </ul>
          <p>
            Para agregar o corregir un registro, contacta a tu ejecutivo de
            Vafri.
          </p>
        </section>
      )}
      {section === "Ayuda" && (
        <section className={s.card}>
          <h3>¿Qué puedo hacer aquí?</h3>
          <p>
            Consultar tus solicitudes, confirmar si necesitas factura y elegir
            una de tus razones sociales. No se crean pedidos nuevos desde este
            portal básico.
          </p>
          <h3>¿Qué pasa al corte?</h3>
          <p>
            Se bloquean los cambios. Las solicitudes no confirmadas permanecen
            en cola; Vafri debe resolver la definición contigo por teléfono.
            Esta demo no envía avisos ni realiza llamadas.
          </p>
          <h3>¿Qué guarda esta demo?</h3>
          <p>
            Los cambios se conservan mientras navegas en esta sesión y se
            reinician al recargar. No se comparten con Almacén, otros
            distribuidores ni Odoo. No se generan CFDI ni movimientos de
            inventario o cobros.
          </p>
        </section>
      )}
    </div>
  );
}
