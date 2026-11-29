import {PhysicalWarehouses} from '@/domains/physicalWarehouses/PhysicalWarehouses';

export default async function Page({params}:{params:Promise<{code:string}>}){
 const {code}=await params;
 return <PhysicalWarehouses operational code={code.toUpperCase()}/>;
}
