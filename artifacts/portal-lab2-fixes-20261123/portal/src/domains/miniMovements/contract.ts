export type MovementScope={identityId:string;accessId:string;role:'seller'|'supply'|'management'|'submanagement'};
export const TYPES=['entry','exit','transfer','return','adjustment','reservation','release','supply_event'] as const;
export type MovementType=typeof TYPES[number];
const SOURCES=['stock.move','vafri.supply.reservation.fraction','vafri.supply.reservation.event','vafri.load.audit'] as const;
type Place={id:string;name:string;inScope:boolean};
export type MovementRow={eventId:string;source:typeof SOURCES[number];occurredAt:string;recordedAt:string;type:MovementType;stockEffect:'in'|'out'|'transfer'|'none';status:string;routeIds:string[];companyId:string|null;product:{id:string;name:string;sku:string}|null;quantity:number|null;uom:{id:string;name:string}|null;from:Place|null;to:Place|null;references:Record<string,string|null>;actor:{id:string;name:string;evidence:'reservation_event_actor'}|null};
export type MovementPage={contract:'route-movement-history/1';scope:MovementScope&{key:string};asOf:string;routes:{id:string;name:string;code:string}[];locations:{id:string;name:string;routeId:string;companyId:string}[];rows:MovementRow[];nextCursor:string|null;scannedCount:number;coverage:{physicalSource:'stock.move:done';eventSources:string[];reservationsAffectPhysicalStock:false;actorMayBeUnknown:true;consignedStockIncluded:false;historyScope:'own_attributed_journeys_and_assignments'|'currently_granted_route_locations';excluded:string[];pagination:'signed_keyset_refresh_on_detected_native_edit';emptyPageMayContinue:true}};
const bad=():never=>{throw new Error('invalid_movement_history');};
const obj=(v:unknown):Record<string,unknown>=>v&&typeof v==='object'&&!Array.isArray(v)?v as Record<string,unknown>:bad();
const text=(v:unknown,empty=false):string=>typeof v==='string'&&(empty||v.trim().length>0)?v:bad();
const arr=(v:unknown):unknown[]=>Array.isArray(v)?v:bad();
const bool=(v:unknown):boolean=>typeof v==='boolean'?v:bad();
const iso=(v:unknown):string=>{const s=text(v);return /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(?:\.\d+)?(?:Z|\+00:00)$/.test(s)&&Number.isFinite(Date.parse(s))?s:bad();};
const one=<T extends string>(v:unknown,values:readonly T[]):T=>values.includes(v as T)?v as T:bad();
const named=(v:unknown)=>{const x=obj(v);return {id:text(x.id),name:text(x.name)};};
const place=(v:unknown):Place|null=>v===null?null:{...named(v),inScope:bool(obj(v).inScope)};
export function parseMovements(value:unknown,expected:MovementScope):MovementPage{
 const b=obj(value),s=obj(b.scope);if(b.contract!=='route-movement-history/1'||s.identityId!==expected.identityId||s.accessId!==expected.accessId||s.role!==expected.role||!/^[a-f0-9]{64}$/.test(text(s.key)))bad();
 one(s.role,['seller','supply','management','submanagement'] as const);
 const routes=arr(b.routes).map(v=>{const x=obj(v);return {...named(v),code:text(x.code,true)};});
 const locations=arr(b.locations).map(v=>{const x=obj(v);return {...named(v),routeId:text(x.routeId),companyId:text(x.companyId)};});
 if(new Set(routes.map(r=>r.id)).size!==routes.length||new Set(locations.map(r=>r.id)).size!==locations.length)bad();
 const rows=arr(b.rows).map((v):MovementRow=>{const x=obj(v),source=one(x.source,SOURCES),stockEffect=one(x.stockEffect,['in','out','transfer','none'] as const),physical=source==='stock.move';
  const quantity=x.quantity===null?null:typeof x.quantity==='number'&&Number.isFinite(x.quantity)&&x.quantity>=0?x.quantity:bad();
  if(physical?(quantity===null||stockEffect==='none'||x.status!=='done'):(quantity!==null||stockEffect!=='none'))bad();
  const eventType=one(x.type,TYPES);if(physical?['reservation','release','supply_event'].includes(eventType):!['reservation','release','supply_event'].includes(eventType))bad();
  const refs=obj(x.references);const allowed=physical?['moveId','pickingId','pickingName']:source==='vafri.load.audit'?['saleOperationId']:['requestId','folio'];
  const references:Record<string,string|null>={};for(const [k,v] of Object.entries(refs)){if(!allowed.includes(k))bad();references[k]=v===null?null:text(v,true);}
  const actor=x.actor===null?null:(()=>{const a=obj(x.actor);if(a.evidence!=='reservation_event_actor'||source!=='vafri.supply.reservation.event')bad();return {...named(a),evidence:'reservation_event_actor' as const};})();
  const eventId=text(x.eventId);if(!eventId.startsWith(source+':'))bad();
  const product=x.product===null?null:{...named(x.product),sku:text(obj(x.product).sku,true)};
  const uom=x.uom===null?null:named(x.uom);if(physical&&(!product||!uom))bad();
  return {eventId,source,stockEffect,quantity,status:text(x.status),type:one(x.type,TYPES),occurredAt:iso(x.occurredAt),recordedAt:iso(x.recordedAt),routeIds:arr(x.routeIds).map(v=>text(v)),companyId:x.companyId===null?null:text(x.companyId),product,uom,from:place(x.from),to:place(x.to),references,actor};
 });
 const c=obj(b.coverage);if(c.physicalSource!=='stock.move:done'||c.reservationsAffectPhysicalStock!==false||c.actorMayBeUnknown!==true||c.consignedStockIncluded!==false||c.pagination!=='signed_keyset_refresh_on_detected_native_edit'||c.emptyPageMayContinue!==true)bad();
 const eventSources=arr(c.eventSources).map(v=>one(v,SOURCES.slice(1)));const excluded=arr(c.excluded).map(v=>text(v));
 if(!Number.isInteger(b.scannedCount)||Number(b.scannedCount)<0||Number(b.scannedCount)>100)bad();
 return {contract:'route-movement-history/1',scope:{...expected,key:text(s.key)},asOf:iso(b.asOf),routes,locations,rows,nextCursor:b.nextCursor===null?null:text(b.nextCursor),scannedCount:Number(b.scannedCount),coverage:{physicalSource:'stock.move:done',eventSources,reservationsAffectPhysicalStock:false,actorMayBeUnknown:true,consignedStockIncluded:false,historyScope:one(c.historyScope,['own_attributed_journeys_and_assignments','currently_granted_route_locations'] as const),excluded,pagination:'signed_keyset_refresh_on_detected_native_edit',emptyPageMayContinue:true}};
}
