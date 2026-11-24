import type {PortalScope} from '@/auth/portal-api';

export type ApplicationPayload={businessName:string;contactName:string;phone:string;address:string;routeNotes:string};
export type Application={id:string;state:string;revision:number;payload:ApplicationPayload;receivedAt:string;reason:string;
 sellerName:string;decidedBy:string;decidedRole:string;partnerName:string;superseded:boolean};
export type Candidate={id:string;name:string;phone:string;address:string;authorized:boolean};

const invalid=()=>new Error('Respuesta de altas no válida.');
function object(value:unknown):Record<string,unknown>{if(!value||typeof value!=='object'||Array.isArray(value))throw invalid();return value as Record<string,unknown>;}
function text(value:unknown,empty=true):string{if(typeof value!=='string'||(!empty&&!value.trim()))throw invalid();return value;}
function optional(value:unknown):string{return value===undefined||value===null?'':text(value);}
function list(value:unknown):unknown[]{if(!Array.isArray(value))throw invalid();return value;}
function sameScope(body:Record<string,unknown>,scope:PortalScope){
 if(body.identityId!==scope.identityId||body.accessId!==scope.accessId||body.companyId!==scope.companyId)throw invalid();
}
export function parseApplication(value:unknown):Application{
 const a=object(value);const p=object(a.payload);if(typeof a.revision!=='number')throw invalid();
 return {id:text(a.id,false),state:text(a.state,false),revision:a.revision,receivedAt:text(a.receivedAt,false),reason:optional(a.reason),
  sellerName:optional(a.sellerName),decidedBy:optional(a.decidedBy),decidedRole:optional(a.decidedRole),partnerName:optional(a.partnerName),
  superseded:a.supersededById!==undefined&&a.supersededById!==null,
  payload:{businessName:text(p.businessName,false),contactName:optional(p.contactName),phone:optional(p.phone),address:optional(p.address),routeNotes:optional(p.routeNotes)}};
}
export function parseApplications(value:unknown,scope:PortalScope):{companyName:string;applications:Application[]}{
 const body=object(value);sameScope(body,scope);
 return {companyName:text(body.companyName,false),applications:list(body.applications).map(parseApplication)};
}
export function parseCandidates(value:unknown,scope:PortalScope):Candidate[]{
 const body=object(value);sameScope(body,scope);
 return list(body.contacts).map(v=>{const c=object(v);if(typeof c.authorized!=='boolean')throw invalid();
  return {id:text(c.id,false),name:text(c.name,false),phone:optional(c.phone),address:optional(c.address),authorized:c.authorized};});
}
export const STATE_LABEL:Record<string,string>={received:'Pendiente',approved:'Aprobada',returned:'Devuelta'};
export const DECIDE_ERRORS:Record<string,string>={
 version_conflict:'La solicitud cambió mientras la revisabas. Recarga la lista.',
 invalid_transition:'Esta solicitud ya fue revisada.',
 reason_required:'Escribe el motivo de la decisión.',
 scope_mismatch:'El contacto elegido no pertenece a esta empresa.',
 forbidden:'Tu acceso no permite revisar esta solicitud.',
};
