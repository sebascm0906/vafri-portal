import type {PortalScope} from '@/auth/portal-api';

export const DAYS=['0','1','2','3','4','5','6'] as const;
export type Day=typeof DAYS[number];
export const DAY_LABEL:Record<Day,string>={'0':'Lunes','1':'Martes','2':'Miércoles','3':'Jueves','4':'Viernes','5':'Sábado','6':'Domingo'};
export type RouteSummary={id:string;code:string;name:string;sellerName:string;companies:string[];revision:number;total:number;unassigned:number;byDay:Record<Day,number>};
export type PlanLine={id:string;name:string;city:string;address:string;weekday:Day|null;authorizedHere:boolean};
export type HistoryEntry={id:string;kind:string;actorName:string;role:string;createdAt:string;reason:string;added:string[];removed:string[];
 moved:{customer:string;before:Day|null;after:Day|null}[];reordered:number;weekStart:string;companies:CompanyResult[]};
export type CompanyResult={company:string;status:string;stops?:number;seller?:string;customers?:string[]};
export type RouteDetail=RouteSummary&{lines:PlanLine[];history:HistoryEntry[]};
export type Candidate={id:string;name:string;city:string;address:string;otherRoutes:string[]};

const invalid=()=>new Error('Respuesta de rutas no válida.');
function object(v:unknown):Record<string,unknown>{if(!v||typeof v!=='object'||Array.isArray(v))throw invalid();return v as Record<string,unknown>;}
function text(v:unknown,empty=true):string{if(typeof v!=='string'||(!empty&&!v.trim()))throw invalid();return v;}
function optional(v:unknown):string{return v===undefined||v===null?'':text(v);}
function list(v:unknown):unknown[]{if(!Array.isArray(v))throw invalid();return v;}
function num(v:unknown):number{if(typeof v!=='number'||!Number.isFinite(v))throw invalid();return v;}
function day(v:unknown):Day|null{if(v===null||v===undefined)return null;if(typeof v!=='string'||!(DAYS as readonly string[]).includes(v))throw invalid();return v as Day;}
function sameScope(b:Record<string,unknown>,s:PortalScope){if(b.identityId!==s.identityId||b.accessId!==s.accessId||b.companyId!==s.companyId)throw invalid();}
function summary(v:unknown):RouteSummary{const r=object(v);const by=object(r.byDay);
 return {id:text(r.id,false),code:text(r.code,false),name:text(r.name,false),sellerName:optional(r.sellerName),companies:list(r.companies).map(c=>text(c,false)),
  revision:num(r.revision),total:num(r.total),unassigned:num(r.unassigned),byDay:Object.fromEntries(DAYS.map(d=>[d,num(by[d])])) as Record<Day,number>};}
export function parseResult(v:unknown):CompanyResult{const c=object(v);return {company:text(c.company,false),status:text(c.status,false),
 stops:c.stops===undefined?undefined:num(c.stops),seller:c.seller===undefined?undefined:optional(c.seller),customers:c.customers===undefined?undefined:list(c.customers).map(x=>text(x))};}
function history(v:unknown):HistoryEntry{const h=object(v);const arr=(x:unknown)=>x===undefined?[]:list(x).map(y=>text(y));
 return {id:text(h.id,false),kind:text(h.kind,false),actorName:optional(h.actorName),role:optional(h.role),createdAt:text(h.createdAt,false),reason:optional(h.reason),
  added:arr(h.added),removed:arr(h.removed),reordered:h.reordered===undefined?0:num(h.reordered),weekStart:optional(h.weekStart),
  moved:h.moved===undefined?[]:list(h.moved).map(m=>{const x=object(m);return {customer:text(x.customer),before:day(x.before),after:day(x.after)};}),
  companies:h.companies===undefined?[]:list(h.companies).map(parseResult)};}
export function parseRoutes(v:unknown,s:PortalScope):{companyName:string;routes:RouteSummary[]}{const b=object(v);sameScope(b,s);return {companyName:text(b.companyName,false),routes:list(b.routes).map(summary)};}
export function parseRoute(v:unknown,s:PortalScope):RouteDetail{const b=object(v);sameScope(b,s);const r=object(b.route);
 return {...summary(r),lines:list(r.lines).map(x=>{const l=object(x);if(typeof l.authorizedHere!=='boolean')throw invalid();
  return {id:text(l.id,false),name:text(l.name,false),city:optional(l.city),address:optional(l.address),weekday:day(l.weekday),authorizedHere:l.authorizedHere};}),
  history:list(r.history).map(history)};}
export function parseCandidates(v:unknown,s:PortalScope):Candidate[]{const b=object(v);sameScope(b,s);
 return list(b.customers).map(x=>{const c=object(x);return {id:text(c.id,false),name:text(c.name,false),city:optional(c.city),address:optional(c.address),otherRoutes:list(c.otherRoutes).map(y=>text(y,false))};});}
export function statusText(r:CompanyResult):string{
 const n=r.stops??0;
 switch(r.status){
  case 'published':return `Publicada: ${n} visitas.`;
  case 'already_published':return `Ya estaba publicada (${n} visitas). Una semana publicada no cambia.`;
  case 'waiting_load':return `Semana generada (${n} visitas). Falta la carga del vendedor de esa semana; vuelve a publicar cuando salga.`;
  case 'multiple_loads':return `Semana generada (${n} visitas), pero el vendedor tiene más de una carga esa semana. Avisa a Administración.`;
  case 'seller_app_missing':return `${r.seller||'El vendedor'} no tiene la app de vendedor activa en esta empresa.`;
  case 'seller_missing':return 'La ruta no tiene vendedor asignado.';
  case 'customers_not_authorized':return `Clientes no autorizados en esta empresa: ${(r.customers??[]).join(', ')}.`;
  default:return r.status;
 }
}
export const ERRORS:Record<string,string>={
 revision_conflict:'Alguien más cambió esta ruta. Recarga para ver la versión actual y vuelve a hacer tus cambios.',
 no_changes:'No hay cambios por guardar.',
 customer_not_authorized:'Uno de los clientes no está autorizado en tu empresa.',
 week_must_start_monday:'La semana debe iniciar en lunes.',
 week_in_past:'No se puede publicar una semana pasada.',
 plan_empty:'Asigna día a al menos un cliente antes de publicar.',
 idempotency_conflict:'Esta solicitud ya se registró con otros datos. Recarga.',
 forbidden:'Tu acceso no permite esta acción.',
};
