"use client";
import { useState } from "react";
import type { PortalDomainProps } from "../portal-domain";
import { createContabilidadApi } from "./api";
import { AccountsPanel } from "./AccountsPanel";
import s from "../executive/Business.module.css";
const money = (n: number) =>
  n.toLocaleString("es-MX", {
    style: "currency",
    currency: "MXN",
  });
export function ContabilidadPortal({
  session,
  section,
  online,
  navigate,
}: PortalDomainProps) {
  const [api] = useState(createContabilidadApi),
    [data, setData] = useState(() => api.read()),
    [selected, setSelected] = useState("P1"),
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
  const run = (action: () => void) => {
    try {
      action();
      setData(api.read());
      setNotice("Operación registrada en la bitácora de demostración.");
    } catch (e) {
      setNotice((e as Error).message);
    }
  };
  const p = data.payments.find((x) => x.id === selected)!;
  return (
    <div className={s.root}>
      {notice?.section === section && (
        <p role="status" className={s.notice}>
          {notice.message}
        </p>
      )}
      {section === "Inicio" && (
        <>
          <h2>Control de cobros y documentos</h2>
          <div className={s.cards}>
            {[
              [
                "Cobros por validar",
                data.payments.filter((x) => x.status === "Pendiente").length,
                "Cobros",
              ],
              [
                "Documentos por timbrar",
                data.documents.filter((x) => x.status === "Por timbrar").length,
                "Documentos",
              ],
              [
                "Cuentas vencidas",
                data.documents.filter((x) => x.balance > 0 && x.days >= 30)
                  .length,
                "Cuentas",
              ],
              [
                "Cortes pendientes",
                data.cuts.filter((x) => x.status === "Pendiente").length,
                "Más",
              ],
            ].map(([title, count, target]) => (
              <button
                className={s.card}
                key={title}
                onClick={() => navigate(String(target))}
              >
                {title}
                <strong>{count}</strong>
                <small>Abrir bandeja →</small>
              </button>
            ))}
          </div>
          <div className={s.panel}>
            <h3>Saldo por cobrar</h3>
            <p>
              {money(data.documents.reduce((sum, d) => sum + d.balance, 0))}
            </p>
            <button onClick={() => navigate("Más")}>
              Correcciones fiscales y cortes de efectivo
            </button>
          </div>
        </>
      )}
      {section === "Cobros" && (
        <>
          <h2>Validación y aplicación</h2>
          <div className={s.split}>
            <div className={s.list}>
              {data.payments.map((x) => (
                <button key={x.id} onClick={() => setSelected(x.id)}>
                  {x.id} · {money(x.amount)}
                  <small>
                    {data.customers.find((c) => c.id === x.customerId)?.name} ·{" "}
                    {x.method}
                  </small>
                  <span>{x.status}</span>
                </button>
              ))}
            </div>
            <article className={s.panel}>
              <span className={s.badge}>{p.status}</span>
              <h3>
                {p.id} · {money(p.amount)}
              </h3>
              <p>{data.customers.find((c) => c.id === p.customerId)?.name}</p>
              <p>Vendedor: Daniel Salas</p>
              <h3>Evidencia de {p.method.toLowerCase()}</h3>
              <p>Referencia: {p.reference || "Faltante"}</p>
              <p>{p.proof || "Comprobante faltante; devolver al vendedor."}</p>
              {p.status === "Pendiente" && (
                <>
                  <button
                    className={s.primary}
                    disabled={!online}
                    onClick={() => run(() => api.validate(context, p.id))}
                  >
                    Validar evidencia
                  </button>
                  <form
                    onSubmit={(e) => {
                      e.preventDefault();
                      const f = new FormData(e.currentTarget);
                      run(() =>
                        api.returnPayment(
                          context,
                          p.id,
                          String(f.get("reason")),
                        ),
                      );
                    }}
                  >
                    <fieldset disabled={!online}>
                      <label>
                        Observación al vendedor
                        <textarea name="reason" required />
                      </label>
                      <button>Devolver cobro</button>
                    </fieldset>
                  </form>
                </>
              )}
              {p.status === "Validado" && (
                <form
                  onSubmit={(e) => {
                    e.preventDefault();
                    const f = new FormData(e.currentTarget);
                    run(() =>
                      api.apply(context, p.id, String(f.get("document"))),
                    );
                  }}
                >
                  <p>Validación completada. El saldo aún no ha cambiado.</p>
                  <fieldset disabled={!online}>
                    <label>
                      Documento destino
                      <select name="document">
                        {data.documents
                          .filter(
                            (d) =>
                              d.customerId === p.customerId && d.balance > 0,
                          )
                          .map((d) => (
                            <option key={d.id} value={d.id}>
                              {d.id} · Saldo {money(d.balance)}
                            </option>
                          ))}
                      </select>
                    </label>
                    <button className={s.primary}>Aplicar al documento</button>
                  </fieldset>
                </form>
              )}
              {p.status === "Aplicado" && (
                <p>Aplicado a {p.documentId}. Saldo actualizado en Cuentas.</p>
              )}
            </article>
          </div>
        </>
      )}
      {section === "Cuentas" && <AccountsPanel data={data} />}
      {section === "Documentos" && (
        <>
          <h2>Documentación fiscal</h2>
          <p className={s.notice}>
            Timbrado de demostración. No genera CFDI, UUID o XML ni comunica con
            SAT.
          </p>
          {data.documents.map((d) => {
            const c = data.customers.find((c) => c.id === d.customerId)!;
            return (
              <article key={d.id} className={s.panel}>
                <span className={s.badge}>{d.status}</span>
                <h3>
                  {d.id} · {c.name}
                </h3>
                <p>
                  Decisión del cliente confirmada:{" "}
                  {d.invoice ? "Con factura" : "Sin factura"}
                </p>
                <p>
                  Razón social:{" "}
                  {d.company || (d.invoice ? c.company : c.resico)}
                </p>
                <button
                  disabled={!online || d.status !== "Por timbrar"}
                  onClick={() => run(() => api.stamp(context, d.id))}
                >
                  Timbrar documento
                </button>
              </article>
            );
          })}
        </>
      )}
      {section === "Más" && (
        <>
          <h2>Excepciones fiscales y efectivo</h2>
          <div className={s.split}>
            <article className={s.panel}>
              <h3>Corregir razón social</h3>
              <p>
                Simulación histórica: este formulario sólo cambia datos de la demo.
                La operación vigente requiere solicitud de Contabilidad, aprobación
                de Gerencia y aplicación posterior desde el portal real.
              </p>
              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  const f = new FormData(e.currentTarget);
                  run(() =>
                    api.correctFiscal(
                      context,
                      String(f.get("customer")),
                      String(f.get("company")),
                      String(f.get("reason")),
                      f.get("kind") as "company" | "resico",
                    ),
                  );
                }}
              >
                <fieldset disabled={!online}>
                  <label>
                    Cliente
                    <select name="customer">
                      {data.customers.map((c) => (
                        <option value={c.id} key={c.id}>
                          {c.name}
                        </option>
                      ))}
                    </select>
                  </label>
                  <label>
                    Asignación
                    <select name="kind">
                      <option value="company">
                        Con factura · S.A. de C.V.
                      </option>
                      <option value="resico">Sin factura · RESICO</option>
                    </select>
                  </label>
                  <label>
                    Nueva razón social
                    <input name="company" required />
                  </label>
                  <label>
                    Motivo de corrección
                    <textarea name="reason" required />
                  </label>
                  <button className={s.primary}>
                    Simular corrección histórica
                  </button>
                </fieldset>
              </form>
            </article>
            <article className={s.panel}>
              <h3>Corte de efectivo</h3>
              {data.cuts.map((c) => (
                <div key={c.id}>
                  <p>
                    {c.id} · {c.seller} · {c.status}
                  </p>
                  <p>Efectivo esperado: {money(c.expected)}</p>
                  {c.status === "Cerrado" ? (
                    <p>
                      Recibido: {money(c.received)} · Diferencia:{" "}
                      {money(c.received - c.expected)}. {c.reason}
                    </p>
                  ) : (
                    <form
                      onSubmit={(e) => {
                        e.preventDefault();
                        const f = new FormData(e.currentTarget);
                        run(() =>
                          api.closeCut(
                            context,
                            c.id,
                            Number(f.get("received")),
                            String(f.get("reason")),
                          ),
                        );
                      }}
                    >
                      <fieldset disabled={!online}>
                        <label>
                          Efectivo recibido
                          <input
                            name="received"
                            type="number"
                            min="0"
                            step="0.01"
                            required
                            defaultValue={c.expected}
                          />
                        </label>
                        <label>
                          Motivo de diferencia
                          <textarea name="reason" />
                        </label>
                        <button className={s.primary}>Cerrar corte</button>
                      </fieldset>
                    </form>
                  )}
                </div>
              ))}
            </article>
          </div>
          <article className={s.panel}>
            <h3>Bitácora contable</h3>
            <ul className={s.audit}>
              {data.audit.length ? (
                data.audit.map((a, i) => <li key={i}>{a}</li>)
              ) : (
                <li>Sin movimientos en esta sesión de demostración.</li>
              )}
            </ul>
          </article>
        </>
      )}
    </div>
  );
}
