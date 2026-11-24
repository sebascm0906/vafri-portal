import {notFound} from 'next/navigation';
import {PortalGuard} from '@/auth/PortalGuard';
import {CatalogConsultation} from '@/domains/catalog/CatalogConsultation';
export default function Page(){
 if((process.env.CATALOG_LAB!=='1'&&process.env.CATALOG_CONSULTATION!=='1'))notFound();
 return <PortalGuard role="submanagement"><CatalogConsultation/></PortalGuard>;
}
