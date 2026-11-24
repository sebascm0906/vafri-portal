import type { EmployeeSession } from "@/auth/session";
export type WarehouseActor = EmployeeSession & { interventionReason?: string };
export const warehouses = [
  "cedis-morelia",
  "cedis-uruapan",
  "movil-01",
  "movil-02",
  "movil-03",
] as const;
export type Warehouse = (typeof warehouses)[number];
export const warehouseName = (id: Warehouse) =>
  ({
    "cedis-morelia": "CEDIS Morelia",
    "cedis-uruapan": "CEDIS Uruapan",
    "movil-01": "Móvil 01",
    "movil-02": "Móvil 02",
    "movil-03": "Móvil 03",
  })[id];
export const products = [
  {
    id: "10026-11016",
    code: "10026 / 11016",
    name: "Aceite lubricante ISO 68",
  },
  { id: "1005A", code: "1005A", name: "Filtro deshidratador 3/8" },
  { id: "1005B", code: "1005B", name: "Filtro deshidratador 1/2" },
  { id: "1005P", code: "1005P", name: "Filtro deshidratador 5/8" },
];
type Stock = {
  onHand: number;
  reserved: number;
  inTransit: number;
  location: string;
};
type Line = {
  productId: string;
  expected: number;
  received: number;
  reason: string;
  resolved: boolean;
};
type Receipt = {
  id: string;
  source: string;
  sourceWarehouse?: Warehouse;
  destination: Warehouse;
  status: "counting" | "released";
  lines: Line[];
};
type Request = {
  id: string;
  source: Warehouse;
  destination: string;
  createdAt: string;
  productId: string;
  quantity: number;
  status: "ready" | "assignment-pending" | "assignment-confirmed";
};
type Transfer = {
  id: string;
  source: Warehouse;
  destination: Warehouse;
  productId: string;
  quantity: number;
  status:
    | "preparing"
    | "driver-review"
    | "recount-required"
    | "documentation-pending"
    | "departure-authorized"
    | "departed";
  documentStatus: "not-requested" | "pending" | "valid";
};
export type TransferAction =
  | "review"
  | "reject"
  | "recount"
  | "accept"
  | "document"
  | "depart";
export type AlmacenState = {
  stock: Record<Warehouse, Record<string, Stock>>;
  receipts: Receipt[];
  requests: Request[];
  transfers: Transfer[];
  movements: {
    reference: string;
    type: string;
    productId: string;
    quantity: number;
    origin: string;
    destination: string;
    employee: string;
    employeeNumber: string;
    role: EmployeeSession["role"];
    interventionReason?: string;
    timestamp: string;
    differenceReason?: string;
    documentStatus?: string;
  }[];
};
function initial(): AlmacenState {
  const totals = [
    [28, 42, 16, 9],
    [18, 24, 11, 7],
    [6, 7, 2, 1],
    [9, 5, 4, 3],
    [4, 3, 1, 2],
  ];
  const reserved = [
    [6, 8, 2, 3],
    [3, 5, 2, 1],
    [1, 2, 0, 0],
    [2, 1, 1, 1],
    [0, 1, 0, 0],
  ];
  const transit = [
    [8, 12, 5, 2],
    [4, 6, 10, 2],
    [0, 4, 3, 2],
    [0, 6, 5, 1],
    [3, 5, 4, 2],
  ];
  const stock = Object.fromEntries(
    warehouses.map((w, i) => [
      w,
      Object.fromEntries(
        products.map((p, j) => [
          p.id,
          {
            onHand: totals[i][j],
            reserved: reserved[i][j],
            inTransit: transit[i][j],
            location:
              i < 2
                ? `Rack ${i === 0 ? "A" : "B"}-0${j + 1} · Nivel 1`
                : `Gaveta 0${j + 1}`,
          },
        ]),
      ),
    ]),
  ) as AlmacenState["stock"];
  const line = (
    productId: string,
    expected: number,
    received = expected,
  ): Line => ({ productId, expected, received, reason: "", resolved: false });
  return {
    stock,
    receipts: [
      {
        id: "REC-1028",
        source: "Proveedor · Autopartes del Bajío",
        destination: "cedis-morelia",
        status: "counting",
        lines: [line("1005A", 24, 20), line("10026-11016", 12)],
      },
      {
        id: "REC-1029",
        source: "CEDIS Uruapan · transferencia recibida",
        sourceWarehouse: "cedis-uruapan",
        destination: "cedis-morelia",
        status: "counting",
        lines: [line("1005B", 10)],
      },
    ],
    requests: [
      {
        id: "SOL-014",
        source: "cedis-morelia",
        destination: "Distribuidor Centro",
        createdAt: "2026-08-03T08:30:00",
        productId: "1005A",
        quantity: 4,
        status: "ready",
      },
      {
        id: "SOL-021",
        source: "cedis-morelia",
        destination: "Distribuidor Norte",
        createdAt: "2026-08-11T09:15:00",
        productId: "1005B",
        quantity: 3,
        status: "ready",
      },
    ],
    transfers: [
      {
        id: "TFM-0248",
        source: "cedis-morelia",
        destination: "movil-02",
        productId: "10026-11016",
        quantity: 12,
        status: "preparing",
        documentStatus: "not-requested",
      },
    ],
    movements: [],
  };
}
export function createAlmacenApi(isOnline: () => boolean) {
  const state = initial();
  function permit(actor: WarehouseActor, write = false) {
    if (actor.role !== "almacen" && actor.role !== "gerencia")
      throw Error("Sin permiso de Almacén");
    if (write && actor.role === "gerencia" && !actor.interventionReason?.trim())
      throw Error(
        "Indica el motivo de intervención gerencial antes de operar.",
      );
    if (write && !isOnline())
      throw Error("Se requiere conexión para registrar movimientos.");
  }
  function receipt(id: string) {
    const r = state.receipts.find((r) => r.id === id);
    if (!r) throw Error("Recepción no encontrada");
    return r;
  }
  function editable(id: string) {
    const r = receipt(id);
    if (r.status === "released")
      throw Error("Recepción liberada: captura bloqueada");
    return r;
  }
  function transfer(id: string) {
    const t = state.transfers.find((t) => t.id === id);
    if (!t) throw Error("Transferencia no encontrada");
    return t;
  }
  function number(n: number) {
    if (!Number.isSafeInteger(n) || n < 0) throw Error("Cantidad inválida");
  }
  function available(w: Warehouse, p: string, n: number) {
    number(n);
    const s = state.stock[w][p];
    if (!s || n > s.onHand - s.reserved)
      throw Error("Cantidad supera existencia disponible");
    return s;
  }
  function trace(
    actor: WarehouseActor,
    reference: string,
    type: string,
    productId: string,
    quantity: number,
    origin: string,
    destination: string,
    differenceReason?: string,
    documentStatus?: string,
  ) {
    state.movements.unshift({
      reference,
      type,
      productId,
      quantity,
      origin,
      destination,
      employee: actor.name,
      employeeNumber: actor.employeeNumber,
      role: actor.role,
      interventionReason:
        actor.role === "gerencia"
          ? actor.interventionReason?.trim()
          : undefined,
      differenceReason,
      documentStatus,
      timestamp: new Date().toISOString(),
    });
  }
  return {
    read(actor: WarehouseActor): AlmacenState {
      permit(actor);
      return structuredClone(state);
    },
    count(
      actor: WarehouseActor,
      id: string,
      productId: string,
      received: number,
      reason: string,
    ) {
      permit(actor, true);
      const r = editable(id);
      number(received);
      const l = r.lines.find((l) => l.productId === productId);
      if (!l) throw Error("Producto no encontrado");
      l.received = received;
      l.reason = reason;
      l.resolved = false;
      trace(
        actor,
        id,
        "Conteo actualizado",
        productId,
        received,
        r.source,
        warehouseName(r.destination),
        reason,
      );
    },
    resolve(actor: WarehouseActor, id: string, productId: string) {
      permit(actor, true);
      const r = editable(id);
      const l = r.lines.find((l) => l.productId === productId);
      if (!l || !l.reason.trim()) throw Error("Indica un motivo de diferencia");
      if (l.resolved) return;
      l.resolved = true;
      trace(
        actor,
        id,
        "Diferencia resuelta",
        productId,
        l.received - l.expected,
        r.source,
        warehouseName(r.destination),
      );
    },
    releaseReceipt(actor: WarehouseActor, id: string) {
      permit(actor, true);
      const r = receipt(id);
      if (r.status === "released") return;
      if (
        r.lines.some(
          (l) => l.received !== l.expected && (!l.resolved || !l.reason.trim()),
        )
      )
        throw Error("Resuelve cada diferencia con motivo antes de liberar");
      // Validate every source balance before the first stock mutation.
      if (
        r.sourceWarehouse &&
        r.lines.some(
          (l) =>
            state.stock[r.sourceWarehouse!][l.productId].inTransit < l.received,
        )
      ) {
        throw Error(
          "No hay stock en tránsito suficiente para liberar esta recepción",
        );
      }
      for (const l of r.lines) {
        if (r.sourceWarehouse)
          state.stock[r.sourceWarehouse][l.productId].inTransit -= l.received;
        state.stock[r.destination][l.productId].onHand += l.received;
        trace(
          actor,
          id,
          "Recepción liberada",
          l.productId,
          l.received,
          r.source,
          warehouseName(r.destination),
          l.reason,
        );
      }
      r.status = "released";
    },
    createReceipt(
      actor: WarehouseActor,
      destination: Warehouse,
      source: string,
      productId: string,
      expected: number,
    ) {
      permit(actor, true);
      number(expected);
      if (
        !warehouses.slice(0, 2).includes(destination) ||
        !source.trim() ||
        !products.some((p) => p.id === productId) ||
        expected === 0
      )
        throw Error("Completa origen, producto y cantidad esperada");
      const id = `REC-${1030 + state.receipts.length - 2}`;
      state.receipts.push({
        id,
        source: source.trim(),
        sourceWarehouse: warehouses
          .slice(0, 2)
          .find((w) => warehouseName(w) === source.trim()),
        destination,
        status: "counting",
        lines: [
          { productId, expected, received: 0, reason: "", resolved: false },
        ],
      });
      trace(
        actor,
        id,
        "Recepción creada",
        productId,
        expected,
        source.trim(),
        warehouseName(destination),
      );
      return id;
    },
    prepareRequest(actor: WarehouseActor, id: string) {
      permit(actor, true);
      const r = state.requests.find((r) => r.id === id);
      if (!r) throw Error("Solicitud no encontrada");
      if (r.status !== "ready") return;
      const first = state.requests
        .filter((x) => x.source === r.source && x.status === "ready")
        .sort((a, b) => a.createdAt.localeCompare(b.createdAt))[0];
      if (first.id !== r.id)
        throw Error("Prepara la solicitud anterior para respetar FIFO");
      const s = available(r.source, r.productId, r.quantity);
      s.reserved += r.quantity;
      r.status = "assignment-pending";
      trace(
        actor,
        id,
        "Reserva para lista de asignación",
        r.productId,
        r.quantity,
        warehouseName(r.source),
        r.destination,
      );
    },
    confirmAssignmentDemo(actor: WarehouseActor, id: string) {
      permit(actor, true);
      const r = state.requests.find((r) => r.id === id);
      if (!r || r.status !== "assignment-pending")
        throw Error("Asignación pendiente requerida");
      r.status = "assignment-confirmed";
      trace(
        actor,
        id,
        "Asignación confirmada (respuesta demo)",
        r.productId,
        r.quantity,
        warehouseName(r.source),
        r.destination,
      );
    },
    transferQuantity(actor: WarehouseActor, id: string, quantity: number) {
      permit(actor, true);
      const t = transfer(id);
      if (!["preparing", "recount-required"].includes(t.status))
        throw Error("Carga bloqueada durante validación");
      available(t.source, t.productId, quantity);
      if (quantity === 0) throw Error("Cantidad debe ser mayor a cero");
      t.quantity = quantity;
      trace(
        actor,
        id,
        "Cantidad de carga actualizada",
        t.productId,
        quantity,
        warehouseName(t.source),
        warehouseName(t.destination),
      );
    },
    transfer(actor: WarehouseActor, id: string, action: TransferAction) {
      permit(actor, true);
      const t = transfer(id);
      if (action === "depart" && t.status === "departed") return;
      const s = state.stock[t.source][t.productId];
      if (action === "review" && t.status === "preparing") {
        available(t.source, t.productId, t.quantity);
        s.reserved += t.quantity;
        t.status = "driver-review";
      } else if (action === "reject" && t.status === "driver-review") {
        s.reserved -= t.quantity;
        t.status = "recount-required";
        t.documentStatus = "not-requested";
      } else if (action === "recount" && t.status === "recount-required") {
        t.status = "preparing";
      } else if (action === "accept" && t.status === "driver-review") {
        t.status = "documentation-pending";
        t.documentStatus = "pending";
      } else if (
        action === "document" &&
        t.status === "documentation-pending"
      ) {
        t.documentStatus = "valid";
        t.status = "departure-authorized";
      } else if (
        action === "depart" &&
        t.status === "departure-authorized" &&
        t.documentStatus === "valid"
      ) {
        if (s.reserved < t.quantity || s.onHand < t.quantity)
          throw Error("Reserva insuficiente");
        s.reserved -= t.quantity;
        s.onHand -= t.quantity;
        state.stock[t.destination][t.productId].onHand += t.quantity;
        t.status = "departed";
      } else
        throw Error(
          "Acción no permitida; revisa aceptación y documentación válida",
        );
      const names = {
        review: "Reserva para revisión del chofer",
        reject: "Reconteo requerido",
        recount: "Reconteo completado",
        accept: "Aceptación recibida (demo)",
        document: "Documentación válida (demo)",
        depart: "Salida autorizada",
      };
      trace(
        actor,
        id,
        names[action],
        t.productId,
        t.quantity,
        warehouseName(t.source),
        warehouseName(t.destination),
        undefined,
        t.documentStatus,
      );
    },
  };
}
