import {PortalGuard} from '@/auth/PortalGuard';
import {SellerSales} from '@/domains/sellerSales/SellerSales';
export default function Page(){return <PortalGuard role="seller"><SellerSales/></PortalGuard>;}
