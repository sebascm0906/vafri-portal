import type {PortalScope} from '@/auth/portal-api';

export type Direction='in'|'out'|'transfer';
export type MovementRow={id:string;date:string;type:string;typeLabel:string;direction:Direction;productId:string;sku:string;name:string;uom:string;quantity:number;
 unitCost:number;value:number;recorded:boolean;from:string;to:string;reference:string;folio:string;routeId:string;route:string;seller:string;partner:string;actor:string;reason:string};
export type TypeTotal={type:string;label:string;count:number;in:number;out:number;transfer:number;valueIn:number;valueOut:number;valueTransfer:number};
export type Totals=Omit<TypeTotal,'type'|'label'>&{byType:TypeTotal[]};
export type Movements={scope:PortalScope;role:'management'|'submanagement';companyName:string;currency:string;canRecord:boolean;recordWarehouses:{id:string;label:string}[];
 filters:Query;places:{id:string;kind:'bodega'|'mini'|'parcel';label:string}[];types:{id:string;label:string}[];routes:{id:string;code:string}[];
 totals:Totals;rows:MovementRow[];offset:number;nextOffset:number|null};
export type Query={start:string;end:string;place:string;type:string;routeId:string;q:string;folio:string};
export const obj=(x:unknown):x is Record<string,unknown>=>!!x&&typeof x==='object'&&!Array.isArray(x);
const str=(x:unknown):x is string=>typeof x==='string';
const nonempty=(x:unknown)=>str(x)&&x.length>0;
const num=(x:unknown)=>typeof x==='number'&&Number.isFinite(x);
const nonnegative=(x:unknown)=>num(x)&&Number(x)>=0;
const count=(x:unknown)=>Number.isSafeInteger(x)&&Number(x)>=0;
const id=(x:unknown)=>str(x)&&/^[1-9][0-9]{0,11}$/.test(x);
const row=(r:unknown)=>obj(r)&&['id','date','type','typeLabel','productId','sku','name','uom','from','to','reference','folio','routeId','route','seller','partner','actor','reason'].every(k=>str(r[k]))
 &&nonempty(r.id)&&['in','out','transfer'].includes(String(r.direction))&&nonnegative(r.quantity)&&num(r.unitCost)&&num(r.value)&&typeof r.recorded==='boolean';
const total=(t:unknown)=>obj(t)&&count(t.count)&&['in','out','transfer'].every(k=>nonnegative(t[k]))&&['valueIn','valueOut','valueTransfer'].every(k=>num(t[k]));
export function sameScope(a:unknown,b:PortalScope):boolean{return obj(a)&&a.identityId===b.identityId&&a.accessId===b.accessId&&a.companyId===b.companyId;}
/** Validate the actual server capability; a successful query does not grant capture. */
export function validMovements(v:unknown,scope:PortalScope):v is Movements{
 if(!obj(v)||!sameScope(v.scope,scope)||!obj(v.totals)||!obj(v.filters))return false;
 return ['management','submanagement'].includes(String(v.role))&&nonempty(v.companyName)&&str(v.currency)&&/^[A-Z]{3}$/.test(v.currency)
  &&typeof v.canRecord==='boolean'&&Array.isArray(v.recordWarehouses)&&v.recordWarehouses.every(w=>obj(w)&&id(w.id)&&nonempty(w.label))
  &&['start','end','place','type','routeId','q','folio'].every(k=>str((v.filters as Record<string,unknown>)[k]))
  &&Array.isArray(v.places)&&v.places.every(p=>obj(p)&&nonempty(p.id)&&['bodega','mini','parcel'].includes(String(p.kind))&&nonempty(p.label))
  &&Array.isArray(v.types)&&v.types.every(t=>obj(t)&&nonempty(t.id)&&nonempty(t.label))
  &&Array.isArray(v.routes)&&v.routes.every(r=>obj(r)&&id(r.id)&&nonempty(r.code))
  &&Array.isArray(v.rows)&&v.rows.every(row)&&new Set(v.rows.map(r=>(r as MovementRow).id)).size===v.rows.length
  &&total(v.totals)&&Array.isArray(v.totals.byType)&&v.totals.byType.every(t=>total(t)&&obj(t)&&nonempty(t.type)&&nonempty(t.label))
  &&count(v.offset)&&(v.nextOffset===null||(count(v.nextOffset)&&Number(v.nextOffset)>Number(v.offset)));
}
export function params(q:Query,extra:Record<string,string>={}){
 const p=new URLSearchParams();for(const [k,v] of Object.entries({...q,...extra}))if(v.trim())p.set(k,v.trim());return p.toString();
}
export const quantity=(n:number)=>n.toLocaleString('es-MX',{maximumFractionDigits:3});
export const money=(n:number,currency='MXN')=>n.toLocaleString('es-MX',{style:'currency',currency});
/** Server sends local CDMX text, not UTC; do not reinterpret through browser timezone. */
export const localDate=(t:string)=>t.replace(/^(\d{4})-(\d{2})-(\d{2})/,'$3/$2/$1');
export const MESSAGES:Record<string,string>={
 invalid_request:'Revisa los datos y las cantidades. El periodo máximo es de 366 días.',
 too_many_rows:'Hay demasiados movimientos para este filtro. Acorta el periodo o elige un almacén.',
 reason_required:'Escribe el motivo del ajuste.',
 adjustment_blocked:'No alcanza la existencia disponible para restar esa cantidad.',
 idempotency_conflict:'El registro pendiente requiere revisión. Conservamos su identificador para evitar duplicarlo.',
 conflict:'El alcance cambió. Vuelve al acceso original para recuperar el registro pendiente.',
 forbidden:'Tu acceso cambió o venció. Regresa al acceso único.',unauthenticated:'Tu sesión venció. Ingresa nuevamente.',
};

export function errorMessage(code:string,fallback:string):string{return Object.hasOwn(MESSAGES,code)&&typeof MESSAGES[code]==='string'?MESSAGES[code]:fallback;}
