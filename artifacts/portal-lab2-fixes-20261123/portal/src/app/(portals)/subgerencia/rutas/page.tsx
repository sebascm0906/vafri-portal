import {PortalGuard} from '@/auth/PortalGuard';
import {RoutePlanner} from '@/domains/routePlanning/RoutePlanner';
export default function Page(){return <PortalGuard role="submanagement"><RoutePlanner/></PortalGuard>;}
