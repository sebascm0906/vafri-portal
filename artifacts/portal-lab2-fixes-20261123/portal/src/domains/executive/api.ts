import { guard, type Context } from "@/api/demo-context";
export type Filters = {
  period: string;
  cedis: string;
  route: string;
};
export type Authorization = {
  id: string;
  type: string;
  title: string;
  applicant: string;
  context: string;
  evidence: string;
  status: string;
  executed: boolean;
  audit: string[];
};
const fixtures: Authorization[] = [
  {
    id: "AUT-CR-01",
    type: "Crédito",
    title: "Excepción de crédito",
    applicant: "Daniel Salas · Ventas",
    context:
      "Refaccionaria La Esperanza · saldo $48,900 · 74 días · límite actual $35,000; propuesto $60,000. Pedido para temporada alta.",
    evidence:
      "Estado de cuenta demo FAC-391 y solicitud firmada. Tres pagos puntuales en 90 días.",
    status: "Pendiente",
    executed: false,
    audit: [],
  },
  {
    id: "AUT-RT-01",
    type: "Ruta",
    title: "Cambio de ruta",
    applicant: "Carmen Ríos · Ruta",
    context:
      "Ruta Poniente · Jueves, secuencia 4 → Viernes, secuencia 2. Taller El Pistón y Refaccionaria Roma.",
    evidence: "Confirmación ficticia de recepción para viernes.",
    status: "Pendiente",
    executed: false,
    audit: [],
  },
  {
    id: "AUT-CA-01",
    type: "Cargas",
    title: "Carga especial",
    applicant: "Iván Torres · Almacén",
    context:
      "CEDIS Naucalpan → Ruta Poniente. 24 piezas 10026 / 11016 y 12 piezas 1005A.",
    evidence:
      "Pronóstico de ruta y fotografía de ubicación ficticios. Disponibilidad informativa: 38 y 19 piezas.",
    status: "Pendiente",
    executed: false,
    audit: [],
  },
  {
    id: "AUT-FI-01",
    type: "Razón social fiscal",
    title: "Razón social fiscal",
    applicant: "Laura Méndez · Contabilidad",
    context:
      "Taller El Pistón: Taller El Pistón S.A. de C.V. → Servicios El Pistón S.A. de C.V. Actualización antes de siguiente factura.",
    evidence: "Constancia de situación fiscal ficticia.",
    status: "Pendiente",
    executed: false,
    audit: [],
  },
];
const metrics = [
  {
    period: "Mes actual",
    cedis: "CEDIS Morelia",
    route: "Ruta Norte",
    sales: 184500,
    collections: 128000,
    overdue: 48900,
    loads: 12,
    inventory: 1450,
    visits: 32,
    planned: 40,
  },
  {
    period: "Mes actual",
    cedis: "CEDIS Uruapan",
    route: "Ruta Poniente",
    sales: 142000,
    collections: 110500,
    overdue: 18600,
    loads: 9,
    inventory: 920,
    visits: 25,
    planned: 30,
  },
  {
    period: "Mes anterior",
    cedis: "CEDIS Morelia",
    route: "Ruta Norte",
    sales: 158000,
    collections: 120000,
    overdue: 24000,
    loads: 10,
    inventory: 1320,
    visits: 35,
    planned: 40,
  },
];
export const defaultFilters: Filters = {
  period: "Mes actual",
  cedis: "Todos",
  route: "Todas",
};
export type ReportAudit = {
  time: string;
  employee: string;
  action: "Exportar" | "Compartir simulado";
  name: string;
  filters: Filters;
  summary: {
    sales: number;
    collections: number;
    overdue: number;
    loads: number;
    inventory: number;
    visits: number;
    planned: number;
  };
};
export function createExecutiveApi() {
  let reportAudit: ReportAudit[] = [];
  let authorizations = structuredClone(fixtures);
  const reader = {
    read: () => ({
      authorizations: structuredClone(authorizations),
    }),
    dashboard(filters: Filters) {
      const rows = metrics.filter(
        (r) =>
          (filters.period === "Trimestre actual" ||
            r.period === filters.period) &&
          (filters.cedis === "Todos" || r.cedis === filters.cedis) &&
          (filters.route === "Todas" || r.route === filters.route),
      );
      return rows.reduce(
        (s, r) => ({
          sales: s.sales + r.sales,
          collections: s.collections + r.collections,
          overdue: s.overdue + r.overdue,
          loads: s.loads + r.loads,
          inventory: s.inventory + r.inventory,
          visits: s.visits + r.visits,
          planned: s.planned + r.planned,
        }),
        {
          sales: 0,
          collections: 0,
          overdue: 0,
          loads: 0,
          inventory: 0,
          visits: 0,
          planned: 0,
        },
      );
    },
    alerts(filters: Filters) {
      return metrics
        .filter(
          (r) =>
            (filters.period === "Trimestre actual" ||
              r.period === filters.period) &&
            (filters.cedis === "Todos" || r.cedis === filters.cedis) &&
            (filters.route === "Todas" || r.route === filters.route),
        )
        .flatMap((r) => [
          {
            id: `${r.period}-${r.route}-credit`,
            title: "Crédito vencido",
            priority: "Crítica",
            detail: `${r.route} · ${r.cedis} · saldo vencido $${r.overdue.toLocaleString("es-MX")}`,
            evidence:
              "Estado de cuenta de demostración. Documento FAC-391, revisión de antigüedad.",
            log: "Contabilidad registró saldo pendiente de cobro.",
          },
          {
            id: `${r.period}-${r.route}-route`,
            title: "Ruta atrasada",
            priority: "Alta",
            detail: `${r.route}: ${r.visits} de ${r.planned} visitas completadas.`,
            evidence: "Agenda y registro de visitas de demostración.",
            log: "Última visita registrada; seguimiento requerido.",
          },
          {
            id: `${r.period}-${r.route}-load`,
            title: "Diferencia de carga",
            priority: "Alta",
            detail: `${r.cedis} · ${r.route}: carga CA-204 con 12 piezas de diferencia.`,
            evidence: "Remisión CA-204 y conteo físico de demostración.",
            log: "Almacén reportó diferencia; pendiente de seguimiento.",
          },
          {
            id: `${r.period}-${r.route}-payment`,
            title: "Cobro pendiente",
            priority: "Media",
            detail: `${r.route}: COB-318 espera validación.`,
            evidence: "Referencia y comprobante del vendedor, datos ficticios.",
            log: "Vendedor registró el cobro; Contabilidad debe validar.",
          },
          ...authorizations
            .filter((a) => a.status === "Pendiente")
            .slice(0, 1)
            .map((a) => ({
              id: `${r.period}-${r.route}-authorization`,
              title: "Solicitud pendiente de autorización",
              priority: "Media",
              detail: `${a.id} · ${a.title}`,
              evidence: a.evidence,
              log: `Solicitante: ${a.applicant}. Pendiente de Gerencia.`,
            })),
        ]);
    },
  };
  return {
    reports: {
      read: () => structuredClone(reportAudit),
      create(
        context: Context,
        filters: Filters,
        action: ReportAudit["action"],
      ) {
        if (!["gerencia", "subgerencia"].includes(context.role))
          throw Error("Rol sin permiso para reportes ejecutivos.");
        guard(
          context,
          context.role === "gerencia" ? "gerencia" : "subgerencia",
        );
        if (!["Exportar", "Compartir simulado"].includes(action))
          throw Error("Acción de reporte inválida.");
        const entry: ReportAudit = {
          time: new Date().toISOString(),
          employee: context.employee,
          action,
          name: "vafri-reporte-demo.csv",
          filters: structuredClone(filters),
          summary: reader.dashboard(filters),
        };
        reportAudit = [...reportAudit, entry];
        return structuredClone(entry);
      },
    },
    reader,
    manager: {
      ...reader,
      decide(
        c: Context,
        id: string,
        decision: "Aprobada" | "Rechazada",
        comment: string,
      ) {
        guard(c, "gerencia");
        const a = authorizations.find((x) => x.id === id);
        if (
          !a ||
          a.status !== "Pendiente" ||
          !comment.trim() ||
          !["Aprobada", "Rechazada"].includes(decision)
        )
          throw Error("Solicitud pendiente y comentario obligatorio.");
        authorizations = authorizations.map((x) =>
          x.id === id
            ? {
                ...x,
                status: decision,
                audit: [
                  ...x.audit,
                  `${new Date().toISOString()} · ${c.employee} · ${decision}: ${comment.trim()}`,
                ],
              }
            : x,
        );
      },
    },
  };
}
