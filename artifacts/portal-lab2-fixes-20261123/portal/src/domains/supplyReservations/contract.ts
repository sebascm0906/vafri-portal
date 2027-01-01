// HTTP v2 transport scope. REQUEST parsing waits for the final backend envelope.
type SessionAuthority={identityId:number;expiresAt:number;csrfToken:string};
export type ReservationScope=SessionAuthority&(
 |{role:'seller';assignmentId:number;accessId:string;companyIds:number[]}
 |{role:'warehouse';companyId:number;accessId:string}
);
export class ReservationAccessError extends Error {
 constructor(){super('Tu acceso ya no permite esta operación. Vuelve al acceso único.');}
}
export function assertScope(scope:ReservationScope){
 const id=(value:number)=>Number.isSafeInteger(value)&&value>0;
 if(!id(scope.identityId)||!Number.isFinite(scope.expiresAt)||scope.expiresAt<=Date.now()||!scope.csrfToken||
 (scope.role==='seller'?(!id(scope.assignmentId)||!scope.companyIds.length||scope.companyIds.some(x=>!id(x))):(!id(scope.companyId)||!scope.accessId)))throw new ReservationAccessError();
}
export function scopeKey(scope:ReservationScope){
 assertScope(scope);
 return JSON.stringify(scope.role==='seller'?['seller',scope.identityId,scope.assignmentId,[...scope.companyIds].sort((a,b)=>a-b)]:['warehouse',scope.identityId,scope.companyId,scope.accessId]);
}
export type Product={id:number;name:string;code:string;/** Old «CAT-…» code, never shown: recognizes pasted lists. */internalCode?:string;uom:string;rounding:number;companyId:number;/** Almacén only: free stock in that warehouse. */available?:number;/** Printed catalog key and brand (seller search). */key?:string;brand?:string;/** VFB/VFC/VFR… from the catalog, never derived from the clave. */formula?:string};
export type Customer={id:number;name:string;companyIds:number[]};
export type ReservationLine={productId:number;quantity:number;productName:string;productCode:string;uomId:number;uom:string;rounding:number;companyId?:number;linkId?:number;reason?:string;/** Catalog data Odoo sends since 2026-12-16; absent in older answers. */catalogKey?:string;brand?:string;formula?:string};
export type Fraction={linkId:number;companyId:number;warehouseId:number;physicalWarehouseId:number;warehouseName:string;physicalWarehouseName:string;state:'reserved'|'preparing'|'confirmed'|'released'|'cancelled';revision:number;originalLines:ReservationLine[];draftLines:ReservationLine[];finalLines:ReservationLine[]|null;pickingId:number|null;authority:'warehouse_confirmation'|null;canStart:boolean;canDraft:boolean;canConfirm:boolean;blockingReason:string|null;destination:{id:number;name:string;usage:string}|null;/** Almacén, open fractions: «Disponible» per product id (free stock + this fraction's reservation). */availability?:Record<string,number>|null;updatedAt?:string};
/** Parcel carriers (owner 2026-11-28). */
export type Carrier='paquete_express'|'tres_guerras';
export const CARRIERS:Record<Carrier,string>={paquete_express:'Paquete Express',tres_guerras:'Tres Guerras'};
export type Reservation={requestId:string;folio?:string;identityId:number;sellerName?:string;assignmentId:number;routeId:number;routeName:string;purpose:'resupply'|'customer';customerId:number|null;customerName:string|null;fulfillment:'truck'|'parcel';carrier?:Carrier|null;state:'reserved'|'preparing'|'completed'|'cancelled'|'released';revision:number;canCancel:boolean;createdAt:string;originalLines:ReservationLine[];fractions:Fraction[]};
export type Workspace={enabled:boolean;capabilities:string[];routeName?:string};
type Obj=Record<string,unknown>;
const object=(v:unknown):v is Obj=>!!v&&typeof v==='object'&&!Array.isArray(v);
const id=(v:unknown):v is number=>Number.isSafeInteger(v)&&Number(v)>0;
const text=(v:unknown):v is string=>typeof v==='string';
const rev=(v:unknown)=>Number.isSafeInteger(v)&&Number(v)>=0;
const number=(v:unknown):v is number=>typeof v==='number'&&Number.isFinite(v);
const uuid=(v:unknown)=>text(v)&&/^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(v);
function requireValue(ok:unknown):asserts ok {if(!ok)throw Error('La respuesta no corresponde al acceso o contiene datos inválidos.');}
const companyAllowed=(v:unknown,s:ReservationScope)=>id(v)&&(s.role==='seller'?s.companyIds.includes(v):v===s.companyId);
export function context(value:unknown,s:ReservationScope):Obj{
 assertScope(s);requireValue(object(value)&&value.version===2&&value.contractVersion==='2.0.0'&&object(value.scope));
 const c=value.scope;requireValue(c.identityId===s.identityId&&c.portalAccessId===s.accessId&&(s.role==='seller'?c.assignmentId===s.assignmentId:c.companyId===s.companyId));return value;
}
function envelope(value:unknown,s:ReservationScope){const v=context(value,s);requireValue(v.identityId===s.identityId&&v.portalAccessId===s.accessId&&(s.role==='seller'?v.assignmentId===s.assignmentId:v.companyId===s.companyId));return v;}
export function parseWorkspace(value:unknown,s:ReservationScope):Workspace{
 const v=envelope(value,s);const allowed=s.role==='seller'?['supply.reserve','supply.cancel-own','supply.read']:['supply.start','supply.draft','supply.confirm'];
 requireValue(typeof v.enabled==='boolean'&&Array.isArray(v.capabilities)&&v.capabilities.every(x=>text(x)&&allowed.includes(x))&&new Set(v.capabilities).size===v.capabilities.length&&(v.enabled||v.capabilities.length===0));
 if(s.role==='seller'&&v.enabled)requireValue(id(v.routeId)&&text(v.routeName));
 return {enabled:v.enabled,capabilities:v.capabilities as string[],...(text(v.routeName)?{routeName:v.routeName}:{})};
}
function lines(value:unknown,s:ReservationScope,original:boolean):ReservationLine[]{
 requireValue(Array.isArray(value));const seen=new Set<number>();
 for(const l of value){requireValue(object(l)&&id(l.productId)&&!seen.has(l.productId)&&number(l.quantity)&&l.quantity>=0&&id(l.uomId)&&text(l.productName)&&text(l.productCode)&&text(l.uom)&&number(l.rounding)&&l.rounding>0&&[l.catalogKey,l.brand,l.formula].every(x=>x===undefined||text(x)));seen.add(l.productId);
  requireValue(Math.abs(l.quantity/l.rounding-Math.round(l.quantity/l.rounding))<1e-6);
  if(original)requireValue(companyAllowed(l.companyId,s)&&id(l.linkId)&&l.quantity>0);
  else requireValue(text(l.reason));
 }
 return value as ReservationLine[];
}
export function parseRequest(value:unknown,s:ReservationScope):Reservation{
 const v=context(value,s);requireValue((v.folio===undefined||text(v.folio))&&(v.sellerName===undefined||text(v.sellerName))&&uuid(v.requestId)&&id(v.identityId)&&id(v.assignmentId)&&id(v.routeId)&&text(v.routeName)&&rev(v.revision)&&typeof v.canCancel==='boolean'&&text(v.createdAt)&&Number.isFinite(Date.parse(v.createdAt))&&['reserved','preparing','completed','cancelled','released'].includes(String(v.state)));
 if(s.role==='seller')requireValue(v.identityId===s.identityId&&v.assignmentId===s.assignmentId);
 requireValue(v.carrier===undefined||v.carrier===null||(v.fulfillment==='parcel'&&String(v.carrier) in CARRIERS));
 requireValue(v.purpose==='resupply'?(v.customerId===null&&v.customerName===null&&v.fulfillment==='truck'):(v.purpose==='customer'&&id(v.customerId)&&text(v.customerName)&&['truck','parcel'].includes(String(v.fulfillment))));
 const originals=lines(v.originalLines,s,true);requireValue(originals.length>0&&Array.isArray(v.fractions)&&v.fractions.length>0);const seen=new Set<number>();
 for(const f of v.fractions){requireValue(object(f)&&id(f.linkId)&&!seen.has(f.linkId)&&companyAllowed(f.companyId,s)&&id(f.warehouseId)&&id(f.physicalWarehouseId)&&text(f.warehouseName)&&text(f.physicalWarehouseName)&&rev(f.revision)&&['reserved','preparing','confirmed','released','cancelled'].includes(String(f.state)));seen.add(f.linkId);
  const orig=lines(f.originalLines,s,true);const draft=lines(f.draftLines,s,false);requireValue(orig.every(l=>l.linkId===f.linkId&&l.companyId===f.companyId)&&orig.every(l=>draft.some(d=>d.productId===l.productId)));
  if(f.finalLines!==null)lines(f.finalLines,s,false);
  requireValue(typeof f.canStart==='boolean'&&typeof f.canDraft==='boolean'&&typeof f.canConfirm==='boolean'&&(f.blockingReason===null||text(f.blockingReason)));
  requireValue(f.availability===undefined||f.availability===null||(object(f.availability)&&Object.entries(f.availability).every(([k,q])=>/^[1-9][0-9]*$/.test(k)&&number(q)&&q>=0)));
  requireValue(f.updatedAt===undefined||(text(f.updatedAt)&&Number.isFinite(Date.parse(f.updatedAt))));
  requireValue(f.destination===null||(object(f.destination)&&id(f.destination.id)&&text(f.destination.name)&&text(f.destination.usage)));
  if(s.role==='seller')requireValue(!f.canStart&&!f.canDraft&&!f.canConfirm);
  if(f.canConfirm)requireValue(f.state==='preparing'&&f.destination!==null&&f.blockingReason===null);
  requireValue(f.state==='confirmed'?(id(f.pickingId)&&f.authority==='warehouse_confirmation'&&Array.isArray(f.finalLines)):f.pickingId===null);
 }
 requireValue(originals.every(l=>seen.has(l.linkId!)));return v as unknown as Reservation;
}
function page(value:unknown,s:ReservationScope){const v=envelope(value,s);requireValue(Array.isArray(v.items)&&(v.nextCursor===null||id(v.nextCursor)));return {items:v.items,nextCursor:v.nextCursor as number|null};}
export function parseRequests(value:unknown,s:ReservationScope){const p=page(value,s);const items=p.items.map(x=>parseRequest(x,s));requireValue(new Set(items.map(x=>x.requestId.toLowerCase())).size===items.length);return {...p,items};}
export function parseProducts(value:unknown,s:ReservationScope){const p=page(value,s);for(const v of p.items)requireValue(object(v)&&id(v.id)&&text(v.name)&&text(v.code)&&text(v.uom)&&number(v.rounding)&&v.rounding>0&&companyAllowed(v.companyId,s)&&(v.available===undefined||(number(v.available)&&v.available>=0))&&(v.key===undefined||typeof v.key==='string')&&(v.brand===undefined||typeof v.brand==='string')&&(v.formula===undefined||typeof v.formula==='string'));requireValue(new Set(p.items.map(x=>(x as Obj).id)).size===p.items.length);return {...p,items:p.items as Product[]};}
export function parseCustomers(value:unknown,s:ReservationScope){const p=page(value,s);requireValue(s.role==='seller');for(const v of p.items)requireValue(object(v)&&id(v.id)&&text(v.name)&&Array.isArray(v.companyIds)&&v.companyIds.length>0&&v.companyIds.every(x=>companyAllowed(x,s)));return {...p,items:p.items as Customer[]};}
/** Almacén views (owner 2026-11-28). Terminadas keeps only the last `doneDays` days; older ones live in Historial. */
export type Stage='received'|'preparing'|'done'|'history';
export const STAGE_STATES:Record<Stage,Fraction['state'][]>={received:['reserved'],preparing:['preparing'],done:['confirmed','released'],history:['reserved','preparing','confirmed','released','cancelled']};
export type Summary={received:number;preparing:number;done:number;doneDays:number};
export function parseSummary(value:unknown,s:ReservationScope):Summary{
 const v=envelope(value,s);const count=(x:unknown)=>Number.isSafeInteger(x)&&Number(x)>=0;
 requireValue(count(v.received)&&count(v.preparing)&&count(v.done)&&id(v.doneDays));
 return {received:v.received as number,preparing:v.preparing as number,done:v.done as number,doneDays:v.doneDays as number};
}
