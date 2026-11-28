import {PortalGuard} from '@/auth/PortalGuard';
import {WarehouseLoads} from '@/domains/warehouseLoads/WarehouseLoads';
export default function Page(){return <PortalGuard role="warehouse_view"><WarehouseLoads/></PortalGuard>;}
