import {PortalGuard} from '@/auth/PortalGuard';
import {SellerHome} from '@/domains/sellerHome/SellerHome';
export default function Page(){return <PortalGuard role="seller"><SellerHome/></PortalGuard>;}
