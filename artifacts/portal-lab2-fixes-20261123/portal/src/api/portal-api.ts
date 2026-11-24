import type { PortalRole } from "@/auth/session";

export type PortalOverview = {
  portal: PortalRole;
  isDemo: true;
  summary: string;
};

export interface PortalReadApi {
  getOverview(portal: PortalRole): Promise<PortalOverview>;
}

export type PortalApi = PortalReadApi;
