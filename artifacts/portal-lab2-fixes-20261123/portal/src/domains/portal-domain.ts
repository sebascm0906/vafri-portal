import type { EmployeeSession } from "@/auth/session";

/** Demo domain boundary. Connectivity must be checked again by each mutation API. */
export type PortalDomainProps = {
  session: EmployeeSession;
  section: string;
  online: boolean;
  navigate: (section: string) => void;
};
