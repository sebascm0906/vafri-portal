import {PortalGuard} from "@/auth/PortalGuard";
import {WarehouseMovements} from "@/domains/warehouseMovements/WarehouseMovements";
export default function Page(){return <PortalGuard role="submanagement"><WarehouseMovements/></PortalGuard>;}
