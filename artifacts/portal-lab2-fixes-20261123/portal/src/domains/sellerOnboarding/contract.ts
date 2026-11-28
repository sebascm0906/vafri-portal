import type {PortalScope} from '@/auth/portal-api';

/** «Alta de cliente» from the «Vendedor» access: the same customer application the app sends
 * (vafri_customer_onboarding), reviewed by Atención exactly as today. */
export type ApplicationState='received'|'returned'|'approved';
export type Application={id:string;state:ApplicationState;revision:number;businessName:string;contactName:string;phone:string;address:string;routeNotes:string;receivedAt:string;reason:string};
export type ApplicationDraft={businessName:string;contactName:string;phone:string;address:string;routeNotes:string};
export const STATE_LABEL:Record<ApplicationState,string>={received:'En revisión por Atención',returned:'Devuelta: corrige y reenvía',approved:'Autorizada'};
export const LIMITS={businessName:[2,200],contactName:[2,200],phone:[7,64],address:[5,1000],routeNotes:[2,2000]} as const;

const bad=()=>new Error('Respuesta de altas no válida.');
const obj=(v:unknown):Record<string,unknown>=>{if(!v||typeof v!=='object'||Array.isArray(v))throw bad();return v as Record<string,unknown>;};
const str=(v:unknown)=>{if(typeof v!=='string')throw bad();return v;};
export function parseApplications(v:unknown,scope:PortalScope):Application[]{
 const b=obj(v);if(b.identityId!==scope.identityId||b.companyId!==scope.companyId||!Array.isArray(b.items))throw bad();
 return b.items.map(x=>{const a=obj(x);const st=str(a.state);if(!['received','returned','approved'].includes(st))throw bad();
  if(typeof a.revision!=='number')throw bad();const p=obj(a.payload);
  return {id:str(a.id),state:st as ApplicationState,revision:a.revision,businessName:str(p.businessName),contactName:str(p.contactName),phone:str(p.phone),
   address:str(p.address),routeNotes:str(p.routeNotes),receivedAt:str(a.receivedAt),reason:typeof a.reason==='string'?a.reason:''};});
}
/** Field problems in Spanish, or an empty object when the draft can be sent (the server checks again). */
export function draftErrors(d:ApplicationDraft):Partial<Record<keyof ApplicationDraft,string>>{
 const e:Partial<Record<keyof ApplicationDraft,string>>={};
 (Object.keys(LIMITS) as (keyof ApplicationDraft)[]).forEach(k=>{const n=d[k].trim().length;const [min,max]=LIMITS[k];if(n<min)e[k]=`Escribe al menos ${min} caracteres.`;else if(n>max)e[k]=`Máximo ${max} caracteres.`;});
 if(!e.phone&&!/^[0-9 +()-]+$/.test(d.phone.trim()))e.phone='Sólo números, espacios, +, ( ) y guiones.';
 return e;
}
