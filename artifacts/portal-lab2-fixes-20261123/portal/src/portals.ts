import type { PortalRole } from "@/auth/session";

export type PortalDefinition = {
  role: PortalRole;
  name: string;
  navigation: readonly string[];
};

export const portalDefinitions = {
  distribuidores: {
    role: "distribuidores",
    name: "Distribuidores",
    navigation: ["Inicio", "Solicitudes", "Razones sociales", "Ayuda"],
  },
  almacen: {
    role: "almacen",
    name: "Almacén",
    navigation: [
      "Inicio",
      "Recepciones",
      "Transferencias",
      "Inventario",
      "Más",
    ],
  },
  atencion: {
    role: "atencion",
    name: "Atención a Clientes",
    navigation: ["Inicio", "Clientes", "Preventas", "Altas", "Más"],
  },
  gerencia: {
    role: "gerencia",
    name: "Gerencia",
    navigation: [
      "Inicio",
      "Alertas",
      "Almacenes",
      "Autorizaciones",
      "Reportes",
      "Más",
    ],
  },
  subgerencia: {
    role: "subgerencia",
    name: "Subgerencia",
    navigation: ["Inicio", "Alertas", "Autorizaciones", "Reportes", "Más"],
  },
  contabilidad: {
    role: "contabilidad",
    name: "Facturación",
    navigation: ["Inicio", "Cobros", "Cuentas", "Documentos", "Más"],
  },
} as const satisfies Record<PortalRole, PortalDefinition>;
