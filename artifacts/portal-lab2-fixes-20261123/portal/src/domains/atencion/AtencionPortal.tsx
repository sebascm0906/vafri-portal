"use client";
import { useState } from "react";
import type { PortalDomainProps } from "../portal-domain";
import { createAtencionApi } from "./api";
import s from "../executive/Business.module.css";
export function AtencionPortal({
  session,
  section,
  online,
  navigate,
}: PortalDomainProps) {
  const [api] = useState(createAtencionApi),
    [data, setData] = useState(() => api.read()),
    [query, setQuery] = useState(""),
    [customerId, setCustomerId] = useState("C1"),
    [notice, setNoticeState] = useState<{
      section: string;
      message: string;
    } | null>(null);
  const setNotice = (message: string) => setNoticeState({ section, message });
  const context = {
    role: session.role,
    online,
    employee: session.name,
  };
  const run = (action: () => unknown) => {
    try {
      action();
      setData(api.read());
      setNotice("Operación registrada en la demostración.");
    } catch (e) {
      setNotice((e as Error).message);
    }
  };
  const customer = data.customers.find((x) => x.id === customerId)!;
  const choices = (
    <select
      name="customer"
      value={customerId}
      onChange={(e) => setCustomerId(e.target.value)}
    >
      {data.customers.map((c) => (
        <option key={c.id} value={c.id}>
          {c.name}
        </option>
      ))}
    </select>
  );
  return (
    <div className={s.root}>
      {notice?.section === section && (
        <p className={s.notice} role="status">
          {notice.message}
        </p>
      )}
      {section === "Inicio" && (
        <>
          <h2>Prioridades de atención</h2>
          <div className={s.cards}>
            {[
              [
                "Solicitudes de alta",
                data.applications.filter((a) => a.status === "Pendiente")
                  .length,
                "Altas",
              ],
              ["Preventas abiertas", data.presales.length, "Preventas"],
              [
                "Definición fiscal",
                data.presales.filter((p) => p.fiscal === "Pendiente").length,
                "Preventas",
              ],
              ["Clientes activos", data.customers.length, "Clientes"],
            ].map(([label, count, target]) => (
              <button
                key={label}
                className={s.card}
                onClick={() => navigate(String(target))}
              >
                {label}
                <strong>{count}</strong>
                <small>Consultar →</small>
              </button>
            ))}
          </div>
          <div className={s.panel}>
            <h3>Agenda y urgencias</h3>
            <p>
              Consulta próximas visitas, registra cambios excepcionales y
              programa salida por paquetería.
            </p>
            <div className={s.actions}>
              <button onClick={() => navigate("Más")}>
                Administrar agenda
              </button>
              <button onClick={() => navigate("Preventas")}>
                Programar urgencia
              </button>
            </div>
          </div>
        </>
      )}
      {section === "Clientes" && (
        <>
          <h2>Ficha única de cliente</h2>
          <label>
            Buscar por nombre, teléfono o código
            <input
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Nombre, teléfono o código"
            />
          </label>
          <div className={s.split}>
            <div className={s.list}>
              {data.customers
                .filter((c) =>
                  `${c.name} ${c.phone} ${c.id}`
                    .toLocaleLowerCase()
                    .includes(query.toLocaleLowerCase()),
                )
                .map((c) => (
                  <button key={c.id} onClick={() => setCustomerId(c.id)}>
                    {c.name}
                    <small>
                      {c.id} · {c.route}
                    </small>
                  </button>
                ))}
              {!data.customers.some((c) =>
                `${c.name} ${c.phone} ${c.id}`
                  .toLowerCase()
                  .includes(query.toLowerCase()),
              ) && <p>Sin clientes con esa búsqueda.</p>}
            </div>
            <article className={s.panel}>
              <h3>{customer.name}</h3>
              <p>
                {customer.id} · Activo · {customer.route}
              </p>
              <p>
                Próxima visita: {customer.visit} · Secuencia {customer.sequence}
              </p>
              <p>Compras: {customer.purchases.length} de 3 requeridas</p>
              <span className={s.badge}>
                {customer.purchases.length < 3
                  ? "Crédito bloqueado · faltan compras"
                  : "Propuesta de crédito disponible"}
              </span>
              {customer.purchases.length >= 3 && (
                <p>
                  Promedio de tickets: $
                  {(
                    customer.purchases.reduce((n, x) => n + x, 0) /
                    customer.purchases.length
                  ).toLocaleString("es-MX")}
                  . Historial de pago puntual; propuesta demostrativa sujeta a
                  revisión.
                </p>
              )}
              <h3>Historial de compras</h3>
              {customer.purchases.length ? (
                customer.purchases.map((amount, i) => (
                  <p key={i}>
                    Compra {i + 1} · ${amount.toLocaleString("es-MX")} · Pagada
                  </p>
                ))
              ) : (
                <p>Cliente nuevo; sin compras.</p>
              )}
              <form
                key={customer.id}
                onSubmit={(e) => {
                  e.preventDefault();
                  const f = new FormData(e.currentTarget);
                  run(() =>
                    api.update(
                      context,
                      customer.id,
                      String(f.get("phone")),
                      String(f.get("rfc")),
                    ),
                  );
                }}
              >
                <fieldset disabled={!online}>
                  <label>
                    Teléfono
                    <input
                      name="phone"
                      defaultValue={customer.phone}
                      required
                    />
                  </label>
                  <label>
                    RFC de demostración
                    <input name="rfc" defaultValue={customer.rfc} required />
                  </label>
                  <button>Guardar datos de cliente</button>
                </fieldset>
              </form>
              <hr />
              <h3>Solicitudes abiertas</h3>
              {data.presales
                .filter((p) => p.customerId === customer.id)
                .map((p) => (
                  <p key={p.id}>
                    {p.id} · {p.quantity} × {p.sku} · {p.delivery} · {p.fiscal}
                  </p>
                ))}
              <button onClick={() => navigate("Más")}>
                Cambiar agenda con motivo
              </button>
            </article>
          </div>
        </>
      )}
      {section === "Preventas" && (
        <>
          <h2>Solicitudes para próxima visita</h2>
          <p className={s.notice}>
            La preventa es una solicitud pendiente. No reserva existencias; la
            definición fiscal se registra después de la confirmación del
            cliente.
          </p>
          <div className={s.split}>
            <article className={s.panel}>
              <h3>Nueva preventa / urgencia</h3>
              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  const f = new FormData(e.currentTarget);
                  run(() =>
                    api.presale(context, {
                      customerId: String(f.get("customer")),
                      sku: String(f.get("sku")),
                      quantity: Number(f.get("quantity")),
                      delivery: String(f.get("delivery")),
                    }),
                  );
                }}
              >
                <fieldset disabled={!online}>
                  <label>Cliente{choices}</label>
                  <label>
                    Producto
                    <select name="sku">
                      {["10026 / 11016", "1005A", "1005B", "1005P"].map(
                        (sku) => (
                          <option key={sku}>{sku}</option>
                        ),
                      )}
                    </select>
                  </label>
                  <label>
                    Cantidad
                    <input
                      name="quantity"
                      type="number"
                      min="1"
                      step="1"
                      defaultValue="1"
                      required
                    />
                  </label>
                  <label>
                    Entrega
                    <select name="delivery">
                      <option>Ruta móvil</option>
                      <option>CEDIS</option>
                      <option>Paquetería</option>
                    </select>
                  </label>
                  <p>
                    Paquetería: salida urgente desde CEDIS. El vendedor cobra en
                    la siguiente visita programada; la secuencia se conserva.
                  </p>
                  <button className={s.primary}>
                    Registrar solicitud pendiente
                  </button>
                </fieldset>
              </form>
            </article>
            <div className={s.list}>
              {data.presales.length === 0 && (
                <div className={s.panel}>
                  <h3>Sin preventas registradas</h3>
                  <p>
                    Registra la primera solicitud del cliente para su próxima
                    visita.
                  </p>
                </div>
              )}
              {data.presales.map((p) => (
                <article key={p.id} className={s.panel}>
                  <span className={s.badge}>Solicitud pendiente</span>
                  <h3>
                    {p.id} ·{" "}
                    {data.customers.find((c) => c.id === p.customerId)?.name}
                  </h3>
                  <p>
                    {p.quantity} × {p.sku} · {p.delivery}
                  </p>
                  <p>
                    Visita programada: {p.visit}
                    {p.delivery === "Paquetería"
                      ? " · Cobro posterior por vendedor"
                      : ""}
                  </p>
                  <p>Definición fiscal: {p.fiscal}</p>
                  {p.fiscal === "Pendiente" && (
                    <form
                      onSubmit={(e) => {
                        e.preventDefault();
                        const f = new FormData(e.currentTarget);
                        run(() =>
                          api.fiscal(
                            context,
                            p.id,
                            f.get("invoice") === "yes",
                            f.get("confirmed") === "on",
                          ),
                        );
                      }}
                    >
                      <fieldset disabled={!online}>
                        <label>
                          Decisión del cliente
                          <select name="invoice">
                            <option value="yes">Con factura</option>
                            <option value="no">Sin factura</option>
                          </select>
                        </label>
                        <label>
                          <input name="confirmed" type="checkbox" required />
                          El cliente confirmó esta decisión
                        </label>
                        <button>Registrar definición fiscal</button>
                      </fieldset>
                    </form>
                  )}
                </article>
              ))}
            </div>
          </div>
        </>
      )}
      {section === "Altas" && (
        <>
          <h2>Solicitudes enviadas por vendedores</h2>
          {data.applications.map((a) => (
            <article key={a.id} className={s.panel}>
              <span className={s.badge}>{a.status}</span>
              <h3>{a.name}</h3>
              <p>
                {a.id} · Vendedor: {a.seller}
              </p>
              <p>
                {a.phone} · RFC: {a.rfc}
              </p>
              <p>
                Al aprobar se activa el cliente; el crédito permanece bloqueado
                hasta completar tres compras.
              </p>
              {a.status === "Pendiente" ? (
                <form
                  onSubmit={(e) => {
                    e.preventDefault();
                    const f = new FormData(e.currentTarget),
                      decision = (
                        e.nativeEvent as SubmitEvent
                      ).submitter?.getAttribute("value") as
                        | "Aprobada"
                        | "Devuelta";
                    run(() =>
                      api.review(
                        context,
                        a.id,
                        decision,
                        String(f.get("observation")),
                      ),
                    );
                  }}
                >
                  <fieldset disabled={!online}>
                    <label>
                      Revisión / observaciones
                      <textarea name="observation" required />
                    </label>
                    <div className={s.actions}>
                      <button className={s.primary} value="Aprobada">
                        Aprobar alta
                      </button>
                      <button value="Devuelta">
                        Devolver con observaciones
                      </button>
                    </div>
                  </fieldset>
                </form>
              ) : (
                <p>{a.observation}</p>
              )}
            </article>
          ))}
        </>
      )}
      {section === "Más" && (
        <>
          <h2>Agenda y trazabilidad</h2>
          <article className={s.panel}>
            <h3>Cambio excepcional de visita</h3>
            <p>
              La nueva fecha y secuencia se reflejan en la ficha del cliente y
              las siguientes solicitudes.
            </p>
            <form
              onSubmit={(e) => {
                e.preventDefault();
                const f = new FormData(e.currentTarget);
                run(() =>
                  api.schedule(
                    context,
                    String(f.get("customer")),
                    String(f.get("visit")),
                    Number(f.get("sequence")),
                    String(f.get("reason")),
                  ),
                );
              }}
            >
              <fieldset disabled={!online}>
                <label>Cliente{choices}</label>
                <label>
                  Nueva visita
                  <input
                    key={`visit-${customer.id}`}
                    name="visit"
                    type="date"
                    required
                    defaultValue={customer.visit}
                  />
                </label>
                <label>
                  Nueva secuencia
                  <input
                    key={`sequence-${customer.id}`}
                    name="sequence"
                    type="number"
                    min="1"
                    step="1"
                    required
                    defaultValue={customer.sequence}
                  />
                </label>
                <label>
                  Motivo del cambio
                  <textarea name="reason" required />
                </label>
                <button className={s.primary}>Guardar cambio de agenda</button>
              </fieldset>
            </form>
          </article>
          <article className={s.panel}>
            <h3>Bitácora de atención</h3>
            <ul className={s.audit}>
              {data.audit.length ? (
                data.audit.map((a, i) => <li key={i}>{a}</li>)
              ) : (
                <li>Sin cambios en esta sesión de demostración.</li>
              )}
            </ul>
          </article>
        </>
      )}
    </div>
  );
}
