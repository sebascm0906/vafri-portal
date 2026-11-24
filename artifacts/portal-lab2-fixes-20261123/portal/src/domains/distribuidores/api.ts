import type { EmployeeSession } from "@/auth/session";

export const DEMO_BEFORE = "2026-09-11T21:00:00.000Z";
export const DEMO_CUTOFF = "2026-09-11T22:00:00.000Z";
export const DEMO_AFTER = "2026-09-11T22:05:00.000Z";
export type FiscalChoice = { requiresInvoice: boolean; entityId: string };
export type DistributorRequest = {
  id: string;
  accountCode: string;
  createdAt: string;
  region: string;
  lines: { code: string; description: string; quantity: number }[];
  confirmation: FiscalChoice | null;
};
export type DistributorAudit = {
  requestId: string;
  actorCode: string;
  actorName: string;
  timestamp: string;
  previous: FiscalChoice | null;
  next: FiscalChoice;
};
const accounts = [
  {
    code: "D1001",
    name: "Distribuidor Norte · Demo",
    region: "Norte",
    entities: [
      { id: "NORTE-A", name: "Comercial Norte A · Ejemplo" },
      { id: "NORTE-B", name: "Comercial Norte B · Ejemplo" },
    ],
  },
  {
    code: "D1002",
    name: "Distribuidor Sur · Demo",
    region: "Sur",
    entities: [{ id: "SUR-A", name: "Comercial Sur A · Ejemplo" }],
  },
];
function initial(): DistributorRequest[] {
  return [
    {
      id: "SOL-D103",
      accountCode: "D1001",
      createdAt: "2026-09-09T16:00:00Z",
      region: "Norte",
      lines: [
        {
          code: "1005B",
          description: "Filtro deshidratador 1/2",
          quantity: 12,
        },
      ],
      confirmation: null,
    },
    {
      id: "SOL-D101",
      accountCode: "D1001",
      createdAt: "2026-08-28T16:00:00Z",
      region: "Norte",
      lines: [
        {
          code: "1005A",
          description: "Filtro deshidratador 3/8",
          quantity: 24,
        },
      ],
      confirmation: null,
    },
    {
      id: "SOL-D102",
      accountCode: "D1001",
      createdAt: "2026-09-04T16:00:00Z",
      region: "Norte",
      lines: [
        {
          code: "10026-11016",
          description: "Aceite lubricante ISO 68",
          quantity: 8,
        },
      ],
      confirmation: null,
    },
    {
      id: "SOL-D201",
      accountCode: "D1002",
      createdAt: "2026-09-02T16:00:00Z",
      region: "Sur",
      lines: [
        { code: "1005P", description: "Filtro deshidratador 5/8", quantity: 6 },
      ],
      confirmation: null,
    },
  ];
}
/** Local demo boundary. Production must authorize account scope and time on the server. */
export function createDistributorApi(now: () => Date, isOnline: () => boolean) {
  const requests = initial();
  const audit: DistributorAudit[] = [];
  function account(actor: EmployeeSession) {
    const found = accounts.find((a) => a.code === actor.employeeNumber);
    if (actor.role !== "distribuidores" || !found)
      throw Error("Acceso de distribuidor no autorizado.");
    return found;
  }
  function clock() {
    const value = now();
    if (!Number.isFinite(value.getTime()))
      throw Error("No fue posible validar el horario de corte.");
    return value;
  }
  return {
    read(actor: EmployeeSession) {
      const own = account(actor);
      const timestamp = clock();
      return structuredClone({
        account: own,
        entities: own.entities,
        requests: requests
          .filter((r) => r.accountCode === own.code)
          .sort((a, b) => a.createdAt.localeCompare(b.createdAt)),
        audit: audit.filter((e) => e.actorCode === own.code),
        cutoffReached: timestamp.getTime() >= Date.parse(DEMO_CUTOFF),
        now: timestamp.toISOString(),
        cutoff: DEMO_CUTOFF,
      });
    },
    confirm(
      actor: EmployeeSession,
      requestId: string,
      requiresInvoice: boolean | null,
      entityId: string,
    ) {
      const own = account(actor);
      if (!isOnline())
        throw Error("Se requiere conexión para confirmar la asignación.");
      const timestamp = clock();
      if (timestamp.getTime() >= Date.parse(DEMO_CUTOFF))
        throw Error(
          "El corte ya ocurrió. La asignación está bloqueada; contacta a Vafri.",
        );
      const request = requests.find(
        (r) => r.id === requestId && r.accountCode === own.code,
      );
      if (!request) throw Error("Solicitud no disponible para tu cuenta.");
      if (typeof requiresInvoice !== "boolean")
        throw Error("Confirma expresamente si requieres factura.");
      if (!own.entities.some((e) => e.id === entityId))
        throw Error("Selecciona una razón social de tu cuenta.");
      if (
        request.confirmation?.entityId === entityId &&
        request.confirmation.requiresInvoice === requiresInvoice
      )
        return;
      const next = { requiresInvoice, entityId };
      audit.unshift({
        requestId,
        actorCode: own.code,
        actorName: own.name,
        timestamp: timestamp.toISOString(),
        previous: request.confirmation ? { ...request.confirmation } : null,
        next: { ...next },
      });
      request.confirmation = next;
    },
  };
}
export type DistributorView = ReturnType<
  ReturnType<typeof createDistributorApi>["read"]
>;
