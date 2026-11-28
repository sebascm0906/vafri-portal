import {PortalGuard} from '@/auth/PortalGuard';
import {CustomerApplication} from '@/domains/sellerOnboarding/CustomerApplication';
export default function Page(){return <PortalGuard role="seller"><CustomerApplication/></PortalGuard>;}
