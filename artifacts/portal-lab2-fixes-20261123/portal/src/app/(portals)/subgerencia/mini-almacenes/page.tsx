import {PortalGuard} from '@/auth/PortalGuard';
import {MiniWarehouses} from '@/domains/miniWarehouses/MiniWarehouses';
export default function Page(){return <PortalGuard role="submanagement"><MiniWarehouses/></PortalGuard>;}
