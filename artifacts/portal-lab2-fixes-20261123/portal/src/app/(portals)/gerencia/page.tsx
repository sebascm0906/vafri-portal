import { PortalGuard } from "@/auth/PortalGuard";
import {ExecutiveReal} from "@/domains/executive/ExecutiveReal";
export default function Page() { return <PortalGuard role="management"><ExecutiveReal role="management"/></PortalGuard>; }
