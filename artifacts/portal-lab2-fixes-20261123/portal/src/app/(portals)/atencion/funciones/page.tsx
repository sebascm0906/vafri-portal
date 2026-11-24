import {PortalGuard} from "@/auth/PortalGuard";
import {PortalFeatures} from "@/domains/featureMenu/PortalFeatures";
export default function Page(){return <PortalGuard role="attention"><PortalFeatures role="attention"/></PortalGuard>;}
