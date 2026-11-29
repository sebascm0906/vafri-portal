import type {PortalScope} from '@/auth/portal-api';
export type CloseRole='warehouse'|'accounting'|'management'|'submanagement';
export type Dossier={loadId:string;routeId:string;routeName?:string;companyId:string;sellerName:string;state:'active'|'return_requested'|'difference'|'received'|'closed';revision:number;expected:{productId:string;name:string;quantity:number}[];counts:{productId:string;quantity:number}[];differences:{productId:string;expected:number;counted:number;difference:number}[];blockers:string[];collections:{cashCents:number;transferCents:number;unappliedCount:number};manifestDigest:string|null;returnPickingId:string|null;events:{action:string;actor:string;at:string;evidence:string}[]};
export type Unsupplied={journeyId:string;routeName:string;at:string;actor:string};
export type Notice={code:string;cents:number;count:number};
export type Workspace={schemaVersion:1;scope:PortalScope;role?:CloseRole;dossiers:Dossier[];unsupplied?:Unsupplied[];notices?:Notice[]};
const obj=(x:unknown):x is Record<string,unknown>=>!!x&&typeof x==='object'&&!Array.isArray(x);
const str=(x:unknown):x is string=>typeof x==='string'&&x.length>0;
const num=(x:unknown)=>Number.isSafeInteger(x)&&Number(x)>=0;
export const sameScope=(a:PortalScope,b:PortalScope|undefined)=>!!b&&a.identityId===b.identityId&&a.accessId===b.accessId&&a.companyId===b.companyId;
export function parseWorkspace(value:unknown,scope:PortalScope):Workspace{
 const fail=():never=>{throw new Error('No se pudo validar la empresa o el corte recibido de Odoo.');};
 if(!obj(value)||value.schemaVersion!==1||!obj(value.scope)||!sameScope(value.scope as PortalScope,scope)||!Array.isArray(value.dossiers))return fail();
 if(value.role!==undefined&&!['warehouse','accounting','management','submanagement'].includes(String(value.role)))return fail();
 if(value.unsupplied!==undefined&&(!Array.isArray(value.unsupplied)||!value.unsupplied.every(u=>obj(u)&&['journeyId','routeName','at'].every(k=>str(u[k]))&&typeof u.actor==='string')))return fail();
 if(value.notices!==undefined&&(!Array.isArray(value.notices)||!value.notices.every(n=>obj(n)&&str(n.code)&&num(n.cents)&&num(n.count))))return fail();
 const seen=new Set();
 for(const d of value.dossiers){
  if(!obj(d)||!['loadId','routeId','companyId','sellerName'].every(k=>str(d[k]))||d.companyId!==scope.companyId||seen.has(d.loadId)||!['active','return_requested','difference','received','closed'].includes(String(d.state))||!num(d.revision))return fail();
  if(d.routeName!==undefined&&!str(d.routeName))return fail();
  seen.add(d.loadId);
  for(const key of ['expected','counts']){const rows=d[key];if(!Array.isArray(rows)||rows.some(r=>!obj(r)||!str(r.productId)||!num(r.quantity)||(key==='expected'&&!str(r.name)))||new Set(rows.map(r=>r.productId)).size!==rows.length)return fail();}
  if(!Array.isArray(d.differences)||!d.differences.every(r=>obj(r)&&str(r.productId)&&num(r.expected)&&num(r.counted)&&Number.isSafeInteger(r.difference)&&Number(r.counted)-Number(r.expected)===r.difference)||!Array.isArray(d.blockers)||!d.blockers.every(str)||!obj(d.collections)||!['cashCents','transferCents','unappliedCount'].every(k=>num((d.collections as Record<string,unknown>)[k]))||!(d.manifestDigest===null||(str(d.manifestDigest)&&/^[0-9a-f]{64}$/.test(d.manifestDigest)))||!(d.returnPickingId===null||(str(d.returnPickingId)&&/^[1-9][0-9]*$/.test(d.returnPickingId)))||!Array.isArray(d.events)||!d.events.every(e=>obj(e)&&['action','actor','at'].every(k=>str(e[k]))&&typeof e.evidence==='string'))return fail();
  const expected=d.expected as Dossier['expected'],counts=d.counts as Dossier['counts'];
  // After an adjustment authorized by Gerencia the count may differ from the expected quantities; the differences say by how much.
  const adjusted=(d.differences as unknown[]).length>0;
  if(counts.some(c=>!expected.some(p=>p.productId===c.productId))||((d.state==='received'||d.state==='closed')&&(counts.length!==expected.length||(!adjusted&&expected.some(p=>counts.find(c=>c.productId===p.productId)?.quantity!==p.quantity)))))return fail();
 }
 return value as unknown as Workspace;
}
export const stateLabels:Record<Dossier['state'],string>={active:'En recorrido',return_requested:'Regreso solicitado',difference:'Diferencia pendiente',received:'Sobrante recibido · pendiente de cierre',closed:'Semana cerrada'};
export const eventLabels:Record<string,string>={return_requested:'Regreso solicitado',difference:'Diferencia en el conteo',received:'Sobrante recibido',closed:'Semana cerrada',adjusted:'Ajuste autorizado por Gerencia',late_conflict:'Operación recibida después del corte',late_conflict_reviewed:'Operación tardía revisada por Gerencia'};
export const blockerLabels:Record<string,string>={pending_deliveries:'Hay ventas pendientes de entregar',stock_reserved:'Hay mercancía reservada',unapplied_collections:'Hay ventas con saldo por cobrar',late_conflict:'Hay operaciones recibidas después del corte',stock_difference:'El conteo no coincide con Odoo',not_received:'Falta recibir el sobrante'};
// «Cobros registrados sin aplicar» counts registered collections; this blocker also covers sales with no collection yet.
export const blockerText=(b:string,d:Pick<Dossier,'collections'>)=>b==='unapplied_collections'&&d.collections.unappliedCount>0
 ?`Hay ${d.collections.unappliedCount} ${d.collections.unappliedCount===1?'cobro registrado':'cobros registrados'} sin aplicar`
 :blockerLabels[b]??'Pendiente que requiere revisión en Odoo';
