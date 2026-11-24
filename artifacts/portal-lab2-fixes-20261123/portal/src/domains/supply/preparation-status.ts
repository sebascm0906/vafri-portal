export type PreparationScope={identityId:number;assignmentId:number;companyIds:number[]};
export type PreparationLine={productId:number;uomId:number;requested:number;prepared:number|null;missing:number|null;reason:string|null};
export type PreparationSlice={companyId:number;warehouseId:number;physicalWarehouseId:number;linkId:number|null;state:'pending'|'prepared';terminal:boolean;loadId:string|null;preparedAt:string|null;lines:PreparationLine[]};
export type PreparationItem={requestId:string;assignmentId:number;state:'pending'|'partial'|'prepared';terminal:boolean;slices:PreparationSlice[]};
export type PreparationPage={version:1;identityId:number;assignmentId:number;items:PreparationItem[];nextCursor:number|null};
const object=(v:unknown):v is Record<string,unknown>=>typeof v==='object'&&v!==null&&!Array.isArray(v);
const id=(v:unknown):v is number=>Number.isSafeInteger(v)&&Number(v)>0;
const number=(v:unknown):v is number=>typeof v==='number'&&Number.isFinite(v);
function check(ok:unknown):asserts ok{if(!ok)throw Error('tracking_invalid');}
export const sliceKey=(s:Pick<PreparationSlice,'companyId'|'warehouseId'|'physicalWarehouseId'>)=>`${s.companyId}:${s.warehouseId}:${s.physicalWarehouseId}`;
export function parsePreparationStatus(value:unknown,scope:PreparationScope,after=0):PreparationPage{
 check(object(value)&&value.version===1&&value.identityId===scope.identityId&&value.assignmentId===scope.assignmentId&&Array.isArray(value.items)&&value.items.length<=100);
 check(value.nextCursor===null||(id(value.nextCursor)&&value.nextCursor>after));
 const requests=new Set<string>();
 for(const item of value.items){
  check(object(item)&&typeof item.requestId==='string'&&/^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(item.requestId)&&!requests.has(item.requestId.toLowerCase())&&item.assignmentId===scope.assignmentId&&Array.isArray(item.slices)&&item.slices.length>0&&item.slices.length<=100);
  requests.add(item.requestId.toLowerCase());const triples=new Set<string>();const products=new Set<number>();let terminalCount=0;
  for(const slice of item.slices){
   check(object(slice)&&id(slice.companyId)&&scope.companyIds.includes(slice.companyId)&&id(slice.warehouseId)&&id(slice.physicalWarehouseId)&&(slice.linkId===null||id(slice.linkId))&&Array.isArray(slice.lines)&&slice.lines.length>0&&slice.lines.length<=100);
   const key=`${slice.companyId}:${slice.warehouseId}:${slice.physicalWarehouseId}`;check(!triples.has(key));triples.add(key);
   check((slice.state==='pending'&&slice.terminal===false)||(slice.state==='prepared'&&slice.terminal===true));
   if(slice.terminal){terminalCount++;check(id(slice.linkId));check(typeof slice.preparedAt==='string'&&/^\d{4}-\d\d-\d\dT\d\d:\d\d:\d\d(?:\.\d+)?Z$/.test(slice.preparedAt)&&Number.isFinite(Date.parse(slice.preparedAt))&&new Date(slice.preparedAt).toISOString().slice(0,19)===slice.preparedAt.slice(0,19));}
   else check(slice.preparedAt===null&&slice.loadId===null);
   let positive=false;
   for(const line of slice.lines){
    check(object(line)&&id(line.productId)&&!products.has(line.productId)&&id(line.uomId)&&number(line.requested)&&line.requested>0);products.add(line.productId);
    if(!slice.terminal){check(line.prepared===null&&line.missing===null&&line.reason===null);continue;}
    check(number(line.prepared)&&line.prepared>=0&&line.prepared<=line.requested&&number(line.missing)&&line.missing===line.requested-line.prepared&&typeof line.reason==='string'&&(line.missing===0||line.reason.trim().length>0));
    positive ||= line.prepared>0;
   }
   if(slice.terminal)check(positive?(typeof slice.loadId==='string'&&slice.loadId.trim().length>0):slice.loadId===null);
  }
  const expected=terminalCount===0?'pending':terminalCount===item.slices.length?'prepared':'partial';check(item.state===expected&&item.terminal===(expected==='prepared'));
 }
 return value as unknown as PreparationPage;
}
/** Presentation only; the original double remains unchanged for validation. */
export function formatSupplyQuantity(value:number){return String(Number(value.toFixed(3)));}
