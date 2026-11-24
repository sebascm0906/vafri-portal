import { guard, type Context } from "@/api/demo-context";
export function createContabilidadApi() {
  let state = {
    customers: [
      {
        id: "C1",
        name: "Refaccionaria Centro",
        company: "Vafri S.A. de C.V.",
        resico: "Vafri RESICO",
      },
      {
        id: "C2",
        name: "Taller El Pistón",
        company: "Vafri Occidente S.A. de C.V.",
        resico: "Vafri Occidente RESICO",
      },
    ],
    documents: [
      {
        id: "D1",
        customerId: "C1",
        balance: 4500,
        days: 65,
        invoice: true,
        confirmed: true,
        status: "Por timbrar",
        company: "",
      },
      {
        id: "D2",
        customerId: "C2",
        balance: 1800,
        days: 35,
        invoice: false,
        confirmed: true,
        status: "Sin factura · RESICO",
        company: "Vafri Occidente RESICO",
      },
    ],
    payments: [
      {
        id: "P1",
        customerId: "C1",
        amount: 1500,
        method: "Transferencia",
        reference: "DEMO-318",
        proof: "Comprobante ficticio COB-318 · 1,500 MXN",
        status: "Pendiente",
        documentId: "",
      },
      {
        id: "P2",
        customerId: "C2",
        amount: 800,
        method: "Transferencia",
        reference: "",
        proof: "",
        status: "Pendiente",
        documentId: "",
      },
      {
        id: "P3",
        customerId: "C1",
        amount: 1000,
        method: "Efectivo",
        reference: "K1",
        proof: "Entrega del vendedor Daniel Salas",
        status: "Pendiente",
        documentId: "",
      },
    ],
    cuts: [
      {
        id: "K1",
        seller: "Daniel Salas",
        expected: 1000,
        received: 0,
        status: "Pendiente",
        reason: "",
      },
    ],
    audit: [] as string[],
  };
  const audit = (c: Context, m: string) => [
    `${new Date().toISOString()} · ${c.employee} · ${m}`,
    ...state.audit,
  ];
  return {
    read: () => structuredClone(state),
    validate(c: Context, id: string) {
      guard(c, "contabilidad");
      const p = state.payments.find((x) => x.id === id);
      if (!p || p.status !== "Pendiente")
        throw Error("El cobro no está pendiente.");
      if (p.method === "Transferencia" && (!p.reference || !p.proof))
        throw Error("Transferencia requiere referencia y comprobante.");
      if (
        p.method === "Efectivo" &&
        !state.cuts.some((x) => x.id === p.reference && x.status === "Cerrado")
      )
        throw Error("Cierra y verifica primero el corte de efectivo.");
      state = {
        ...state,
        payments: state.payments.map((x) =>
          x.id === id
            ? {
                ...x,
                status: "Validado",
              }
            : x,
        ),
        audit: audit(c, `${id} validado, sin cambio de saldo`),
      };
    },
    apply(c: Context, id: string, documentId: string) {
      guard(c, "contabilidad");
      const p = state.payments.find((x) => x.id === id),
        d = state.documents.find((x) => x.id === documentId);
      if (
        !p ||
        p.status !== "Validado" ||
        !d ||
        d.customerId !== p.customerId ||
        d.balance < p.amount
      )
        throw Error(
          "Selecciona un documento abierto del cliente con saldo suficiente.",
        );
      state = {
        ...state,
        payments: state.payments.map((x) =>
          x.id === id
            ? {
                ...x,
                status: "Aplicado",
                documentId,
              }
            : x,
        ),
        documents: state.documents.map((x) =>
          x.id === documentId
            ? {
                ...x,
                balance: x.balance - p.amount,
              }
            : x,
        ),
        audit: audit(c, `${id} aplicado a ${documentId}: $${p.amount}`),
      };
    },
    returnPayment(c: Context, id: string, reason: string) {
      guard(c, "contabilidad");
      if (
        !reason.trim() ||
        !state.payments.some((x) => x.id === id && x.status === "Pendiente")
      )
        throw Error("Cobro pendiente y observación requeridos.");
      state = {
        ...state,
        payments: state.payments.map((x) =>
          x.id === id
            ? {
                ...x,
                status: "Devuelto",
              }
            : x,
        ),
        audit: audit(c, `${id} devuelto: ${reason}`),
      };
    },
    correctFiscal(
      c: Context,
      id: string,
      company: string,
      reason: string,
      kind: "company" | "resico" = "company",
    ) {
      guard(c, "contabilidad");
      const customer = state.customers.find((x) => x.id === id);
      if (!customer || !company.trim() || !reason.trim())
        throw Error("Razón social y motivo requeridos.");
      state = {
        ...state,
        customers: state.customers.map((x) =>
          x.id === id
            ? {
                ...x,
                [kind]: company.trim(),
              }
            : x,
        ),
        audit: audit(c, `${id}: ${customer[kind]} → ${company}. ${reason}`),
      };
    },
    stamp(c: Context, id: string) {
      guard(c, "contabilidad");
      const d = state.documents.find((x) => x.id === id),
        customer = state.customers.find((x) => x.id === d?.customerId);
      if (
        !d ||
        !d.invoice ||
        !d.confirmed ||
        d.status !== "Por timbrar" ||
        !customer?.company
      )
        throw Error(
          "Se requiere decisión confirmada con factura y razón social asignada.",
        );
      state = {
        ...state,
        documents: state.documents.map((x) =>
          x.id === id
            ? {
                ...x,
                status: "Timbrado demo",
                company: customer.company,
              }
            : x,
        ),
        audit: audit(c, `${id} timbrado demostrativo con ${customer.company}`),
      };
    },
    closeCut(c: Context, id: string, received: number, reason: string) {
      guard(c, "contabilidad");
      const cut = state.cuts.find((x) => x.id === id);
      if (
        !cut ||
        cut.status !== "Pendiente" ||
        !Number.isFinite(received) ||
        received < 0 ||
        (received !== cut.expected && !reason.trim())
      )
        throw Error(
          "Corte pendiente, importe válido y motivo de diferencia requeridos.",
        );
      state = {
        ...state,
        cuts: state.cuts.map((x) =>
          x.id === id
            ? {
                ...x,
                received,
                status: "Cerrado",
                reason,
              }
            : x,
        ),
        audit: audit(
          c,
          `${id} cerrado: esperado ${cut.expected}, recibido ${received}, diferencia ${received - cut.expected}. ${reason}`,
        ),
      };
    },
  };
}
export function creditStatus(balance: number, days: number) {
  return balance === 0
    ? "Al corriente"
    : days >= 60
      ? "Bloqueado · 60+ días"
      : days >= 30
        ? "Atención · 30–59 días"
        : "Al corriente";
}
