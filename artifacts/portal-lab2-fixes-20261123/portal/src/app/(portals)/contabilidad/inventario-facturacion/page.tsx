import {PortalGuard} from "@/auth/PortalGuard";
import {CompanyBillingInventory} from "@/domains/weeklyInvoicing/CompanyBillingInventory";
export default function Page(){return <PortalGuard role="accounting"><CompanyBillingInventory canConfirm/></PortalGuard>;}
