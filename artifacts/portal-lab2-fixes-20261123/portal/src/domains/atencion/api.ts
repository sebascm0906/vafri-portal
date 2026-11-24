import { guard, type Context } from "@/api/demo-context";
export { guard, type Context } from "@/api/demo-context";
export type Customer = {
  id: string;
  name: string;
  phone: string;
  rfc: string;
  route: string;
  visit: string;
  sequence: number;
  purchases: number[];
};
export type Presale = {
  id: string;
  customerId: string;
  sku: string;
  quantity: number;
  delivery: string;
  visit: string;
  fiscal: string;
};
export function createAtencionApi() {
  let state = {
    customers: [
      {
        id: "C1",
        name: "Refaccionaria Centro",
        phone: "443 555 0101",
        rfc: "DEMO010101AAA",
        route: "Ruta Norte",
        visit: "2026-09-10",
        sequence: 4,
        purchases: [2500, 3100, 2800],
      },
      {
        id: "C2",
        name: "Taller El Pistón",
        phone: "443 555 0102",
        rfc: "DEMO020202BBB",
        route: "Ruta Poniente",
        visit: "2026-09-11",
        sequence: 2,
        purchases: [1800],
      },
    ] as Customer[],
    presales: [] as Presale[],
    applications: [
      {
        id: "A1",
        name: "Refaccionaria La Esperanza",
        phone: "443 555 0199",
        rfc: "DEMO030303CCC",
        seller: "Daniel Salas",
        status: "Pendiente",
        observation: "",
      },
    ],
    audit: [] as string[],
  };
  const read = () => structuredClone(state);
  const log = (c: Context, m: string) =>
    `${new Date().toISOString()} · ${c.employee} · ${m}`;
  return {
    read,
    presale(
      c: Context,
      input: {
        customerId: string;
        sku: string;
        quantity: number;
        delivery: string;
      },
    ) {
      guard(c, "atencion");
      const customer = state.customers.find((x) => x.id === input.customerId);
      if (
        !customer ||
        !["10026 / 11016", "1005A", "1005B", "1005P"].includes(input.sku) ||
        !Number.isInteger(input.quantity) ||
        input.quantity < 1 ||
        !["Ruta móvil", "CEDIS", "Paquetería"].includes(input.delivery)
      )
        throw Error("Revisa cliente, producto, cantidad y entrega.");
      const p: Presale = {
        id: `PRE-${state.presales.length + 1}`,
        customerId: customer.id,
        sku: input.sku,
        quantity: input.quantity,
        delivery: input.delivery,
        visit: customer.visit,
        fiscal: "Pendiente",
      };
      state = {
        ...state,
        presales: [...state.presales, p],
        audit: [
          log(c, `Preventa ${p.id} registrada; solicitud pendiente`),
          ...state.audit,
        ],
      };
      return structuredClone(p);
    },
    fiscal(c: Context, id: string, invoice: boolean, confirmed: boolean) {
      guard(c, "atencion");
      if (!confirmed) throw Error("Confirma primero la decisión del cliente.");
      const p = state.presales.find((x) => x.id === id);
      if (!p || p.fiscal !== "Pendiente")
        throw Error("Definición fiscal no disponible.");
      state = {
        ...state,
        presales: state.presales.map((x) =>
          x.id === id
            ? {
                ...x,
                fiscal: invoice
                  ? "Con factura · Vafri S.A. de C.V."
                  : "Sin factura · Vafri RESICO",
              }
            : x,
        ),
        audit: [
          log(c, `${id}: cliente confirmó ${invoice ? "con" : "sin"} factura`),
          ...state.audit,
        ],
      };
    },
    review(
      c: Context,
      id: string,
      decision: "Aprobada" | "Devuelta",
      observation: string,
    ) {
      guard(c, "atencion");
      const a = state.applications.find((x) => x.id === id);
      if (
        !a ||
        a.status !== "Pendiente" ||
        !["Aprobada", "Devuelta"].includes(decision) ||
        !observation.trim()
      )
        throw Error("Solicitud pendiente y observaciones requeridas.");
      state = {
        ...state,
        applications: state.applications.map((x) =>
          x.id === id
            ? {
                ...x,
                status: decision,
                observation: observation.trim(),
              }
            : x,
        ),
        customers:
          decision === "Aprobada"
            ? [
                ...state.customers,
                {
                  id: a.id,
                  name: a.name,
                  phone: a.phone,
                  rfc: a.rfc,
                  route: "Ruta Norte",
                  visit: "2026-09-10",
                  sequence: 5,
                  purchases: [],
                },
              ]
            : state.customers,
        audit: [log(c, `${id} ${decision}: ${observation}`), ...state.audit],
      };
    },
    update(c: Context, id: string, phone: string, rfc: string) {
      guard(c, "atencion");
      if (
        !phone.trim() ||
        !rfc.trim() ||
        !state.customers.some((x) => x.id === id)
      )
        throw Error("Contacto y RFC requeridos.");
      state = {
        ...state,
        customers: state.customers.map((x) =>
          x.id === id
            ? {
                ...x,
                phone: phone.trim(),
                rfc: rfc.trim(),
              }
            : x,
        ),
        audit: [
          log(c, `${id}: contacto y datos fiscales corregidos`),
          ...state.audit,
        ],
      };
    },
    schedule(
      c: Context,
      id: string,
      visit: string,
      sequence: number,
      reason: string,
    ) {
      guard(c, "atencion");
      const customer = state.customers.find((x) => x.id === id);
      if (
        !customer ||
        !/^\d{4}-\d{2}-\d{2}$/.test(visit) ||
        !Number.isInteger(sequence) ||
        sequence < 1 ||
        !reason.trim()
      )
        throw Error("Fecha, secuencia positiva y motivo requeridos.");
      state = {
        ...state,
        customers: state.customers.map((x) =>
          x.id === id
            ? {
                ...x,
                visit,
                sequence,
              }
            : x,
        ),
        audit: [
          log(
            c,
            `${id}: ${customer.visit} / ${customer.sequence} → ${visit} / ${sequence}. ${reason}`,
          ),
          ...state.audit,
        ],
      };
    },
  };
}
