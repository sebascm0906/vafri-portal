import {PortalGuard} from '@/auth/PortalGuard';
import {ExecutiveCustomers} from '@/domains/customers/ExecutiveCustomers';
export default function Page(){return <PortalGuard role="submanagement"><ExecutiveCustomers/></PortalGuard>;}
