import {PortalGuard} from "@/auth/PortalGuard";
import {WeeklyCloseWorkspace} from "@/domains/weeklyClose/WeeklyCloseWorkspace";
export default function Page(){return <PortalGuard role="warehouse"><WeeklyCloseWorkspace role="warehouse"/></PortalGuard>;}
