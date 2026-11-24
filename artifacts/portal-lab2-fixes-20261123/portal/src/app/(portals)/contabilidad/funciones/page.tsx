import {PortalGuard} from "@/auth/PortalGuard";
import {PortalFeatures} from "@/domains/featureMenu/PortalFeatures";
export default function Page(){return <PortalGuard role="accounting"><PortalFeatures role="accounting"/></PortalGuard>;}
