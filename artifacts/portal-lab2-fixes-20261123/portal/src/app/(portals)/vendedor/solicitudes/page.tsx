import {Supply} from '@/domains/supply/Supply';
import {SupplyAvailability} from '@/domains/supply/Availability';
export default function Page(){return process.env.NEXT_PUBLIC_ROUTE_SUPPLY==='1'?<Supply/>:<SupplyAvailability/>;}
