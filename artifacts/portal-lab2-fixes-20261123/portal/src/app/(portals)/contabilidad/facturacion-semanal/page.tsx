import {PortalGuard} from "@/auth/PortalGuard";
import {WeeklyInvoicing} from "@/domains/weeklyInvoicing/WeeklyInvoicing";
export default function Page(){return <PortalGuard role="accounting"><WeeklyInvoicing/></PortalGuard>;}
