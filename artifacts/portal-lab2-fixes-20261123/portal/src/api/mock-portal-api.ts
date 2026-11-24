import type { PortalRole } from "@/auth/session";
import type { PortalApi, PortalOverview } from "./portal-api";

const summaries: Record<PortalRole, string> = {
  distribuidores: "Solicitudes y definición fiscal de demostración.",
  almacen: "Recepciones, transferencias e inventario de demostración.",
  atencion: "Clientes, preventas y altas de demostración.",
  gerencia: "KPIs, alertas y autorizaciones de demostración.",
  subgerencia: "Consulta ejecutiva y reportes de demostración.",
  contabilidad: "Cobros, documentos y cortes de demostración.",
};

export class MockPortalApi implements PortalApi {
  async getOverview(portal: PortalRole): Promise<PortalOverview> {
    return { portal, isDemo: true, summary: summaries[portal] };
  }
}
