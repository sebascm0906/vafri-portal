import type {PortalScope} from '@/auth/portal-api';

export type InvoiceDraft={id:string;companyId:string;company:string;partner:string;total:number;origin:string;state:string;name:string|null;paid:boolean;cfdi:string|null;uuid:string|null;cfdiError:string|null};
export type Listed={order:string;customer:string;issuer:string|null;total:number;code:string|null};
export type Batch={id:string;route:string;week:string;state:'draft'|'blocked'|'error';error:string|null;documents:InvoiceDraft[];quotes:Listed[];rifNotes:Listed[];pending:Listed[]};
export type Workspace={scope:PortalScope;role:string;batches:Batch[]};

const bad=()=>new Error('Respuesta de facturación no válida.');
const obj=(v:unknown):Record<string,unknown>=>{if(!v||typeof v!=='object'||Array.isArray(v))throw bad();return v as Record<string,unknown>;};
const str=(v:unknown):string=>{if(typeof v!=='string')throw bad();return v;};
const optStr=(v:unknown):string|null=>v===null||v===undefined?null:str(v);
const num=(v:unknown):number=>{if(typeof v!=='number'||!Number.isFinite(v))throw bad();return v;};
const list=(v:unknown):unknown[]=>{if(v===undefined||v===null)return [];if(!Array.isArray(v))throw bad();return v;};
const listed=(v:unknown):Listed=>{const l=obj(v);return {order:str(l.order),customer:optStr(l.customer)??'',issuer:optStr(l.issuer),total:l.total===undefined?0:num(l.total),code:optStr(l.code)};};

export function parseDocument(y:unknown):InvoiceDraft{const d=obj(y);return {id:String(num(d.id)),companyId:optStr(d.companyId)??'',company:str(d.company),partner:str(d.partner),total:num(d.total),origin:str(d.origin),state:str(d.state),name:optStr(d.name),paid:d.paid===true,cfdi:optStr(d.cfdi),uuid:optStr(d.uuid),cfdiError:optStr(d.cfdiError)};}
export type ConfirmResult={code:string;documents:{id:string;partner?:string;errors?:string[]}[]};
export function parseWorkspace(v:unknown,scope:PortalScope):Workspace{
 const w=obj(v);const s=obj(w.scope);
 if(w.schemaVersion!==1||s.identityId!==scope.identityId||s.accessId!==scope.accessId||s.companyId!==scope.companyId)throw bad();
 return {scope,role:str(w.role),batches:list(w.batches).map(x=>{const b=obj(x);const state=str(b.state);if(!['draft','blocked','error'].includes(state))throw bad();
  return {id:String(num(b.id)),route:str(b.route),week:str(b.week),state:state as Batch['state'],error:optStr(b.error),
   documents:list(b.documents).map(parseDocument),
   quotes:list(b.quotes).map(listed),rifNotes:list(b.rifNotes).map(listed),pending:list(b.pending).map(listed)};})};
}
export const STATE:Record<Batch['state'],string>={draft:'Borradores listos',blocked:'Documentos pendientes',error:'Error al preparar'};
export const PENDING:Record<string,string>={commercial_configuration_invalid:'Falta configuración comercial (rol de empresa, factura obligatoria o RIF de la ruta).',route_missing:'La venta no tiene ruta publicada.',several_documents:'La venta mezcla documentos distintos.'};
export const money=(v:number)=>v.toLocaleString('es-MX',{style:'currency',currency:'MXN'});
