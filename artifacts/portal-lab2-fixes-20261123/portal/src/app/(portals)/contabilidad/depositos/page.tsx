import {PortalGuard} from "@/auth/PortalGuard";
import {BankDeposits} from "@/domains/bankDeposits/BankDeposits";
export default function Page(){return <PortalGuard role="accounting"><BankDeposits/></PortalGuard>;}
