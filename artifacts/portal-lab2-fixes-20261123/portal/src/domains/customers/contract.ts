import type {PortalScope} from '@/auth/portal-api';

export type CustomerRow={id:string;name:string;fiscalName:string;rfc:string;phone:string;mobile:string;city:string};
export type CustomerList={canEditFiscal:boolean;companyName:string;customers:CustomerRow[];nextOffset:number|null;total:number};
export type FieldValue={key:string;label:string;maxLength:number;value:string};
export type FieldGroup={revision:string;editable:boolean;fields:FieldValue[]};
export type Change={field:string;label:string;before:string;after:string};
export type HistoryEntry={id:string;group:'operational'|'fiscal'|'credit';changes:Change[];reason:string;actorName:string;role:string;companyName:string;createdAt:string;appliesToCompanies:string[]};
export type CustomerDetail=CustomerRow&{groups:{operational:FieldGroup;fiscal:FieldGroup};authorizedCompanies:{id:string;name:string}[];history:HistoryEntry[]};

const invalid=()=>new Error('Respuesta de clientes no válida.');
function object(value:unknown):Record<string,unknown>{if(!value||typeof value!=='object'||Array.isArray(value))throw invalid();return value as Record<string,unknown>;}
function text(value:unknown,empty=true):string{if(typeof value!=='string'||(!empty&&!value.trim()))throw invalid();return value;}
function list(value:unknown):unknown[]{if(!Array.isArray(value))throw invalid();return value;}
function sameScope(body:Record<string,unknown>,scope:PortalScope){
 if(body.identityId!==scope.identityId||body.accessId!==scope.accessId||body.companyId!==scope.companyId)throw invalid();
}
function row(value:unknown):CustomerRow{const r=object(value);return {id:text(r.id,false),name:text(r.name,false),fiscalName:text(r.fiscalName),rfc:text(r.rfc),phone:text(r.phone),mobile:text(r.mobile),city:text(r.city)};}
function group(value:unknown):FieldGroup{const g=object(value);if(typeof g.editable!=='boolean')throw invalid();
 return {revision:text(g.revision,false),editable:g.editable,fields:list(g.fields).map(v=>{const f=object(v);if(typeof f.maxLength!=='number')throw invalid();return {key:text(f.key,false),label:text(f.label,false),maxLength:f.maxLength,value:text(f.value)};})};}
export function parseHistory(value:unknown):HistoryEntry{const h=object(value);if(h.group!=='operational'&&h.group!=='fiscal'&&h.group!=='credit')throw invalid();
 return {id:text(h.id,false),group:h.group,reason:text(h.reason,false),actorName:text(h.actorName,false),role:text(h.role,false),companyName:text(h.companyName),createdAt:text(h.createdAt,false),
  appliesToCompanies:list(h.appliesToCompanies).map(v=>text(v,false)),changes:list(h.changes).map(v=>{const c=object(v);return {field:text(c.field,false),label:text(c.label,false),before:text(c.before),after:text(c.after)};})};}
export function parseList(value:unknown,scope:PortalScope):CustomerList{
 const body=object(value);sameScope(body,scope);
 if(typeof body.canEditFiscal!=='boolean'||typeof body.total!=='number')throw invalid();
 if(body.nextOffset!==null&&typeof body.nextOffset!=='number')throw invalid();
 return {canEditFiscal:body.canEditFiscal,companyName:text(body.companyName,false),customers:list(body.customers).map(row),nextOffset:body.nextOffset as number|null,total:body.total};
}
export function parseDetail(value:unknown,scope:PortalScope):CustomerDetail{
 const body=object(value);sameScope(body,scope);const c=object(body.customer);const groups=object(c.groups);
 return {...row(c),groups:{operational:group(groups.operational),fiscal:group(groups.fiscal)},
  authorizedCompanies:list(c.authorizedCompanies).map(v=>{const x=object(v);return {id:text(x.id,false),name:text(x.name,false)};}),
  history:list(c.history).map(parseHistory)};
}
export const ERRORS:Record<string,string>={
 revision_conflict:'El cliente cambió mientras editabas. Recarga la ficha y vuelve a capturar el cambio.',
 idempotency_conflict:'Esta solicitud ya se registró con otros datos. Recarga la ficha.',
 no_changes:'No hay cambios respecto a los datos actuales.',
 reason_required:'Escribe el motivo del cambio.',
 invalid_phone:'Teléfono o celular no válido: usa sólo números, espacios, +, paréntesis o guiones.',
 invalid_email:'El correo no es válido.',
 invalid_zip:'El código postal debe tener 5 dígitos.',
 invalid_rfc:'El RFC no tiene un formato válido.',
 fiscal_name_required:'Para registrar RFC captura también la razón social.',
 forbidden:'Tu acceso no permite editar este cliente.',
};
export const ROLE_LABEL:Record<string,string>={attention:'Atención',accounting:'Facturación',management:'Gerencia',submanagement:'Subgerencia'};
