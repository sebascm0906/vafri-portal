import { PortalExperience } from "@/components/PortalExperience";
import { portalDefinitions } from "@/portals";

export default function AlmacenPage() {
  return <PortalExperience portal={portalDefinitions.almacen} />;
}
