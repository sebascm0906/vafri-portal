import { PortalGuard } from "@/auth/PortalGuard";
import { AccountingWorkspace } from "@/domains/accounting/AccountingWorkspace";
export default function Page(){return <PortalGuard role="accounting"><AccountingWorkspace/></PortalGuard>;}
