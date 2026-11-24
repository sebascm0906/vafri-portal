import {PortalGuard} from '@/auth/PortalGuard';
import {RoutePlanner} from '@/domains/routePlanning/RoutePlanner';
export default function Page(){return <PortalGuard role="management"><RoutePlanner/></PortalGuard>;}
