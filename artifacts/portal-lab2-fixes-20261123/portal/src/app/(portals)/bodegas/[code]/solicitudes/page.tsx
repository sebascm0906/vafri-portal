import {WarehouseInbox} from '@/domains/supply/WarehouseInbox';
import {SupplyAvailability} from '@/domains/supply/Availability';

export default async function Page({params}:{params:Promise<{code:string}>}){
 const {code}=await params;
 return process.env.NEXT_PUBLIC_ROUTE_SUPPLY==='1'?<WarehouseInbox code={code.toUpperCase()}/>:<SupplyAvailability/>;
}
