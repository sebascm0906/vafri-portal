import {PortalGuard} from "@/auth/PortalGuard";
import {BillingInventory} from "@/domains/weeklyInvoicing/BillingInventory";
export default function Page(){return <PortalGuard role="management"><BillingInventory/></PortalGuard>;}
