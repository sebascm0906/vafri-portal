"use client";
import { useState } from "react";
import type { PortalDomainProps } from "../portal-domain";
import {
  defaultFilters,
  createExecutiveApi,
  type Filters,
  type Authorization,
  type ReportAudit,
} from "./api";
import s from "./Business.module.css";
const money = (n: number) =>
  n.toLocaleString("es-MX", {
    style: "currency",
    currency: "MXN",
    maximumFractionDigits: 0,
  });
function Decision({
  authorization,
  online,
  employee,
  onDone,
  manager,
}: {
  authorization: Authorization;
  online: boolean;
  employee: string;
  onDone: (message: string) => void;
  manager: ReturnType<typeof createExecutiveApi>["manager"];
}) {
  return (
    <form
      onSubmit={(e) => {
        e.preventDefault();
        const f = new FormData(e.currentTarget);
        try {
          const decision = (
            e.nativeEvent as SubmitEvent
          ).submitter?.getAttribute("value") as "Aprobada" | "Rechazada";
          manager.decide(
            {
              role: "gerencia",
              online,
              employee,
            },
            authorization.id,
            decision,
            String(f.get("comment")),
          );
          onDone(
            `Solicitud ${decision.toLowerCase()}. La operación queda a cargo del portal responsable.`,
          );
        } catch (error) {
          onDone((error as Error).message);
        }
      }}
    >
      <fieldset disabled={!online || authorization.status !== "Pendiente"}>
        <label>
          Comentario obligatorio
          <textarea name="comment" required />
        </label>
        <div className={s.actions}>
          <button className={s.primary} value="Aprobada">
            Aprobar
          </button>
          <button value="Rechazada">Rechazar</button>
        </div>
      </fieldset>
    </form>
  );
}
export function ExecutivePortal({
  session,
  section,
  online,
  navigate,
}: PortalDomainProps) {
  const [demo] = useState(createExecutiveApi);
  const [filters, setFilters] = useState<Filters>(defaultFilters),
    [selected, setSelected] = useState("AUT-CR-01"),
    [alertId, setAlertId] = useState(""),
    [notice, setNoticeState] = useState<{
      section: string;
      message: string;
    } | null>(null);
  const setNotice = (message: string) => setNoticeState({ section, message });
  const api = demo.reader;
  const [data, setData] = useState(() => api.read());
  const [reportAudit, setReportAudit] = useState<ReportAudit[]>([]);
  const [preparedReport, setPreparedReport] = useState<{
    csv: string;
    filters: string;
  } | null>(null);
  const dashboard = api.dashboard(filters),
    alerts = api.alerts(filters),
    a = data.authorizations.find((x) => x.id === selected)!;
  const alert = alerts.find((x) => x.id === alertId) || alerts[0];
  const report = [
    ["Indicador", "Valor"],
    ["Periodo", filters.period],
    ["CEDIS", filters.cedis],
    ["Ruta", filters.route],
    ["Ventas", dashboard.sales],
    ["Cobranza", dashboard.collections],
    ["Vencido", dashboard.overdue],
    ["Cargas", dashboard.loads],
    ["Inventario", dashboard.inventory],
    ["Visitas", `${dashboard.visits}/${dashboard.planned}`],
  ]
    .map((row) => row.join(","))
    .join("\n");
  const recordReport = (action: ReportAudit["action"]) => {
    try {
      demo.reports.create(
        { role: session.role, online, employee: session.name },
        filters,
        action,
      );
      setReportAudit(demo.reports.read());
      if (action === "Exportar")
        setPreparedReport({ csv: report, filters: JSON.stringify(filters) });
      setNotice(
        action === "Exportar"
          ? "Reporte demo preparado para descargar."
          : "Compartir simulado registrado. No se envió el reporte a ninguna persona o servicio.",
      );
    } catch (error) {
      setNotice((error as Error).message);
    }
  };
  return (
    <div className={s.root}>
      {notice?.section === section && (
        <p role="status" className={s.notice}>
          {notice.message}
        </p>
      )}
      <div className={s.filters}>
        {(
          [
            [
              "period",
              "Periodo",
              ["Mes actual", "Mes anterior", "Trimestre actual"],
            ],
            ["cedis", "CEDIS", ["Todos", "CEDIS Morelia", "CEDIS Uruapan"]],
            ["route", "Ruta", ["Todas", "Ruta Norte", "Ruta Poniente"]],
          ] as const
        ).map(([key, label, options]) => (
          <label key={key}>
            {label}
            <select
              value={filters[key]}
              onChange={(e) =>
                setFilters({
                  ...filters,
                  [key]: e.target.value,
                })
              }
            >
              {options.map((o) => (
                <option key={o}>{o}</option>
              ))}
            </select>
          </label>
        ))}
      </div>
      {section === "Inicio" && (
        <>
          <h2>Panorama de la operación</h2>
          <div className={s.cards}>
            {[
              [
                "Ventas / cobranza",
                money(dashboard.sales),
                `${money(dashboard.collections)} cobrados`,
              ],
              [
                "Crédito / vencido",
                money(dashboard.overdue),
                "Consultar alertas",
              ],
              [
                "Cargas / inventario",
                String(dashboard.loads),
                `${dashboard.inventory} piezas informativas`,
              ],
              [
                "Avance de rutas",
                `${dashboard.visits}/${dashboard.planned}`,
                dashboard.planned
                  ? `${Math.round((dashboard.visits / dashboard.planned) * 100)}% completado`
                  : "Sin operación",
              ],
            ].map(([label, value, detail]) => (
              <button
                className={s.card}
                key={label}
                onClick={() => navigate("Alertas")}
              >
                {label}
                <strong>{value}</strong>
                <small>{detail}</small>
              </button>
            ))}
          </div>
          <div className={s.panel}>
            <h3>Decisiones pendientes</h3>
            <p>
              {
                data.authorizations.filter((x) => x.status === "Pendiente")
                  .length
              }{" "}
              solicitudes requieren revisión de Gerencia.
            </p>
            <button onClick={() => navigate("Autorizaciones")}>
              Revisar autorizaciones →
            </button>
          </div>
        </>
      )}
      {section === "Alertas" && (
        <>
          <h2>Seguimiento prioritario</h2>
          {!alerts.length ? (
            <p className={s.panel}>No hay alertas con estos filtros.</p>
          ) : (
            <div className={s.split}>
              <div className={s.list}>
                {alerts.map((x) => (
                  <button key={x.id} onClick={() => setAlertId(x.id)}>
                    {x.title}
                    <small>
                      {x.priority} · {x.detail}
                    </small>
                  </button>
                ))}
              </div>
              <article className={s.panel}>
                <span className={s.badge}>{alert.priority}</span>
                <h3>{alert.title}</h3>
                <p>{alert.detail}</p>
                <h3>Evidencia</h3>
                <p>{alert.evidence}</p>
                <h3>Bitácora</h3>
                <p>{alert.log}</p>
              </article>
            </div>
          )}
        </>
      )}
      {section === "Autorizaciones" && (
        <>
          <h2>Revisión de excepciones</h2>
          <div className={s.split}>
            <div className={s.list}>
              {data.authorizations.map((x) => (
                <button key={x.id} onClick={() => setSelected(x.id)}>
                  {x.title}
                  <small>
                    {x.id} · {x.status}
                  </small>
                </button>
              ))}
            </div>
            <article className={s.panel}>
              <span className={s.badge}>{a.status}</span>
              <h3>{a.title}</h3>
              <p>{a.applicant}</p>
              <p>{a.context}</p>
              <h3>Evidencia</h3>
              <p>{a.evidence}</p>
              <p className={s.notice}>
                La resolución registra una decisión; la operación no se ejecuta
                desde este portal.
              </p>
              {session.role === "gerencia" ? (
                <Decision
                  manager={demo.manager}
                  key={a.id}
                  authorization={a}
                  online={online}
                  employee={session.name}
                  onDone={(message) => {
                    setData(api.read());
                    setNotice(message);
                  }}
                />
              ) : (
                <p>Sólo Gerencia puede resolver esta solicitud.</p>
              )}
              <h3>Bitácora de decisión</h3>
              <ul className={s.audit}>
                {a.audit.length ? (
                  a.audit.map((x, i) => <li key={i}>{x}</li>)
                ) : (
                  <li>Solicitud recibida · Pendiente de resolución.</li>
                )}
              </ul>
            </article>
          </div>
        </>
      )}
      {section === "Reportes" && (
        <article className={s.panel}>
          <h2>Reporte ejecutivo</h2>
          <p>
            Resumen demostrativo con los filtros actuales. {filters.period} ·{" "}
            {filters.cedis} · {filters.route}.
          </p>
          <dl>
            <dt>Ventas</dt>
            <dd>{money(dashboard.sales)}</dd>
            <dt>Cobranza</dt>
            <dd>{money(dashboard.collections)}</dd>
            <dt>Vencido</dt>
            <dd>{money(dashboard.overdue)}</dd>
            <dt>Visitas</dt>
            <dd>
              {dashboard.visits}/{dashboard.planned}
            </dd>
          </dl>
          <div className={s.actions}>
            <button disabled={!online} onClick={() => recordReport("Exportar")}>
              Exportar reporte demo
            </button>
            <button
              disabled={!online}
              onClick={() => recordReport("Compartir simulado")}
            >
              Simular compartir reporte
            </button>
          </div>
          {online &&
            preparedReport &&
            preparedReport.filters === JSON.stringify(filters) && (
              <a
                download="vafri-reporte-demo.csv"
                href={`data:text/csv;charset=utf-8,${encodeURIComponent("\uFEFF" + preparedReport.csv)}`}
              >
                Descargar reporte CSV de demostración
              </a>
            )}
          <h3>Bitácora de reportes demo</h3>
          <ul className={s.audit}>
            {reportAudit.length ? (
              reportAudit.map((entry, index) => (
                <li key={index}>
                  {entry.time} · {entry.employee} · {entry.action} ·{" "}
                  {entry.name}
                  <br />
                  {entry.filters.period} · {entry.filters.cedis} ·{" "}
                  {entry.filters.route}
                  <br />
                  Ventas: {money(entry.summary.sales)} · Cobranza:{" "}
                  {money(entry.summary.collections)} · Vencido:{" "}
                  {money(entry.summary.overdue)}
                </li>
              ))
            ) : (
              <li>Sin reportes generados en esta sesión.</li>
            )}
          </ul>
        </article>
      )}
      {section === "Más" && (
        <article className={s.panel}>
          <h2>Tu espacio ejecutivo</h2>
          <p>
            {session.name} · Empleado {session.employeeNumber}
          </p>
          <p>
            {session.role === "gerencia"
              ? "Consulta indicadores y resuelve excepciones con comentario."
              : "Consulta indicadores, evidencia y resoluciones de Gerencia."}
          </p>
          <div className={s.actions}>
            <button onClick={() => navigate("Reportes")}>
              Preparar reporte
            </button>
            <button
              onClick={() => {
                setFilters(defaultFilters);
                setNotice("Filtros restablecidos.");
              }}
            >
              Restablecer filtros
            </button>
          </div>
          <p>Los datos son ficticios; no se ejecutan operaciones en Odoo.</p>
        </article>
      )}
    </div>
  );
}
