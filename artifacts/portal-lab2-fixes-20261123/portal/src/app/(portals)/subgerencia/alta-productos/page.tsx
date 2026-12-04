import {PortalGuard} from "@/auth/PortalGuard";
import {ProductOnboarding} from "@/domains/productOnboarding/ProductOnboarding";
export default function Page(){return <PortalGuard role="submanagement"><ProductOnboarding/></PortalGuard>;}
