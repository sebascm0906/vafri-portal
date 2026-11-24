import { PortalGuard } from "@/auth/PortalGuard";
import { DistributorReal } from "@/domains/distribuidores/DistributorReal";
export default function Page() {
  return (
    <PortalGuard role="distributor">
      <DistributorReal />
    </PortalGuard>
  );
}
