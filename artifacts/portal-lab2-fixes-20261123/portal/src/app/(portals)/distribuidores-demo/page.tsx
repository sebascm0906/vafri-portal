import { PortalExperience } from "@/components/PortalExperience";
import { portalDefinitions } from "@/portals";
export default function Page() {
  return <PortalExperience portal={portalDefinitions.distribuidores} />;
}
