import {PortalGuard} from '@/auth/PortalGuard';
import {PhysicalWarehouses} from '@/domains/physicalWarehouses/PhysicalWarehouses';
export default function Page(){return <PortalGuard role="warehouse_view"><PhysicalWarehouses showSupplyRequests={process.env.NEXT_PUBLIC_ROUTE_SUPPLY==='1'}/></PortalGuard>;}
