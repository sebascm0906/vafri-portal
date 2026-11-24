import { AttentionReal } from "@/domains/atencion/AttentionReal";
import { PortalGuard } from "@/auth/PortalGuard";
export default function AtencionPage() { return <PortalGuard role="attention"><AttentionReal unified /></PortalGuard>; }
