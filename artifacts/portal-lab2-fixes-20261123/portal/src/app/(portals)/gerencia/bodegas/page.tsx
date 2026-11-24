import {PortalGuard} from '@/auth/PortalGuard';
import {PhysicalWarehouses} from '@/domains/physicalWarehouses/PhysicalWarehouses';
export default function Page(){return <PortalGuard role="management"><PhysicalWarehouses/></PortalGuard>;}
