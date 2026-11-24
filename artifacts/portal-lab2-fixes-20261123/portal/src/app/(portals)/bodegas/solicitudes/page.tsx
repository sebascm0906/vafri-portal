import {WarehouseInbox} from '@/domains/supply/WarehouseInbox';
import {SupplyAvailability} from '@/domains/supply/Availability';
export default function Page(){return process.env.NEXT_PUBLIC_ROUTE_SUPPLY==='1'?<WarehouseInbox/>:<SupplyAvailability/>;}
