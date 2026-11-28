"use client";
import {useCallback,useContext,useEffect,useRef,useState,type FormEvent} from 'react';
import {mxDateTime} from '@/lib/mx-datetime';
import {PortalScopeContext} from '@/auth/PortalGuard';
import {parsePortalSession,type PortalScope} from '@/auth/portal-api';
import styles from './FiscalAssignment.module.css';
type Role='accounting'|'management';
type Kind='company'|'resico';
type RequestItem={id:string;customerId:string;customerName:string;kind:Kind;oldDestinationName:string;newDestinationName:string;state:'requested'|'approved'|'rejected'|'applied';revision:number;reason:string;evidence:string;events:{action:string;actor:string;at:string;reason:string}[]};
type Workspace={scope:PortalScope;role:Role;companyName:string;customers:{id:string;name:string}[];destinations:{id:string;name:string;kind:Kind}[];assignments:{customerId:string;kind:Kind;destinationId:string;revision:number}[];requests:RequestItem[];counts?:Record<string,{total:number;truncated:boolean}>};
const record=(x:unknown):x is Record<string,unknown>=>!!x&&typeof x==='object'&&!Array.isArray(x);
const text=(x:unknown):x is string=>typeof x==='string';
const kinds=['company','resico'];
const states:Record<string,string>={requested:'Pendiente de Gerencia',approved:'Aprobada · pendiente de aplicación',rejected:'Rechazada',applied:'Aplicada'};
const actions:Record<string,string>={request:'Solicitud',requested:'Solicitud',approve:'Aprobación',approved:'Aprobación',reject:'Rechazo',rejected:'Rechazo',apply:'Aplicación',applied:'Aplicación'};
function valid(x:unknown):x is Workspace {
 if(!record(x)||!record(x.scope)||!['identityId','accessId','companyId'].every(k=>text((x.scope as Record<string,unknown>)[k]))||!text(x.companyName)||!['accounting','management'].includes(String(x.role)))return false;
 if(!Array.isArray(x.customers)||!x.customers.every(c=>record(c)&&text(c.id)&&text(c.name)))return false;
 if(!Array.isArray(x.destinations)||!x.destinations.every(d=>record(d)&&text(d.id)&&text(d.name)&&kinds.includes(String(d.kind))))return false;
 if(!Array.isArray(x.assignments)||!x.assignments.every(a=>record(a)&&text(a.customerId)&&text(a.destinationId)&&kinds.includes(String(a.kind))&&Number.isInteger(a.revision)))return false;
 if(x.counts!==undefined&&(!record(x.counts)||!Object.values(x.counts).every(c=>record(c)&&Number.isInteger(c.total)&&typeof c.truncated==='boolean')))return false;
 return Array.isArray(x.requests)&&x.requests.every(r=>record(r)&&['id','customerId','customerName','oldDestinationName','newDestinationName','reason','evidence'].every(k=>text(r[k]))&&Object.hasOwn(states,String(r.state))&&kinds.includes(String(r.kind))&&Number.isInteger(r.revision)&&Array.isArray(r.events)&&r.events.every(e=>record(e)&&['action','actor','at','reason'].every(k=>text(e[k]))));
}
function same(a:PortalScope,b:PortalScope|undefined){return !!b&&a.identityId===b.identityId&&a.accessId===b.accessId&&a.companyId===b.companyId;}
const messages:Record<string,string>={scope_mismatch:'Tu acceso cambió. Ingresa nuevamente.',forbidden:'Este acceso no permite la acción.',unauthenticated:'Tu sesión venció. Ingresa nuevamente.',invalid_request:'Revisa los datos de la solicitud.',not_found:'La solicitud ya no está disponible en este acceso.',stale_revision:'La solicitud cambió. Actualiza antes de continuar.',assignment_changed:'La asignación original cambió. Presenta una solicitud nueva.',configuration_changed:'Cambió la autorización del cliente o del destino. Revisa la configuración.',invalid_state:'La acción ya no corresponde al estado actual.',operation_conflict:'Esta operación ya se recibió con otros datos.'};
async function checked(response:Response){if(!response.ok){let code='';try{code=(await response.json()).code;}catch{}throw new Error(messages[code]??'No fue posible confirmar la operación. Actualiza y revisa su estado antes de reintentar.');}return response.json();}
export function FiscalAssignment({role}:{role:Role}){
 const scope=useContext(PortalScopeContext);
 const [result,setResult]=useState<Workspace|null>(null),[error,setError]=useState(''),[busy,setBusy]=useState(false),[online,setOnline]=useState(true),[kind,setKind]=useState<Kind>('company');
 const current=useRef({scope,role});const mounted=useRef(false),locked=useRef(false),generation=useRef(0),operations=useRef(new Map<string,string>());
 // Keep callbacks tied to the currently rendered authority; the guard also remounts on scope change.
 useEffect(()=>{current.current={scope,role};},[scope,role]);
 const data=result&&result.role===role&&same(result.scope,scope)?result:null;
 const reload=useCallback(async()=>{
  const n=++generation.current;setResult(null);setError('');
  try{const value:unknown=await checked(await fetch('/fiscal/workspace',{credentials:'same-origin',cache:'no-store'}));if(!valid(value)||value.role!==role||!same(value.scope,scope))throw new Error('No se pudo validar la empresa de la consulta. Ingresa nuevamente.');if(mounted.current&&n===generation.current)setResult(value);}
  catch(e){if(mounted.current&&n===generation.current)setError(e instanceof Error?e.message:'No fue posible consultar Odoo.');}
 },[scope,role]);
 useEffect(()=>{
  mounted.current=true;
  const update=()=>setOnline(navigator.onLine);
  window.addEventListener('online',update);window.addEventListener('offline',update);
  // Immediately clear private results when authority changes and synchronize network status.
  // eslint-disable-next-line react-hooks/set-state-in-effect
  update();void reload();
  return()=>{
   mounted.current=false;
   // This is a request generation counter, not a DOM ref. Invalidate every pending response.
   // eslint-disable-next-line react-hooks/exhaustive-deps
   ++generation.current;
   window.removeEventListener('online',update);window.removeEventListener('offline',update);
  };
 },[reload]);
 async function mutate(path:string,body:Record<string,unknown>){
  if(locked.current||!online||!data||!scope)return false;
  locked.current=true;setBusy(true);setError('');const authority=scope;
  const alive=()=>mounted.current&&same(authority,current.current.scope)&&role===current.current.role;
  try{
   const session=parsePortalSession(await checked(await fetch('/portal/session',{credentials:'same-origin',cache:'no-store'})));
   if(!alive())return false;
   if(session.identityId!==authority.identityId||session.activeAccess?.id!==authority.accessId||session.activeAccess.companyId!==authority.companyId||session.activeAccess.role!==role)throw new Error('Tu acceso cambió. Ingresa nuevamente.');
   const key=JSON.stringify([path,body,authority]);let operationId=operations.current.get(key);if(!operationId){operationId=crypto.randomUUID();operations.current.set(key,operationId);}
   await checked(await fetch(path,{method:'POST',credentials:'same-origin',cache:'no-store',headers:{'Content-Type':'application/json','X-Vafri-CSRF':session.csrfToken},body:JSON.stringify({...body,operationId,expectedScope:authority})}));
   operations.current.delete(key);
   if(alive()){await reload();return true;}
  }catch(e){if(alive()){setResult(null);setError(e instanceof Error?e.message:'No se confirmó la operación.');}}
  finally{locked.current=false;if(alive())setBusy(false);}return false;
 }
 async function submit(event:FormEvent<HTMLFormElement>){event.preventDefault();const form=event.currentTarget,f=new FormData(form);if(await mutate('/fiscal/requests',{customerId:f.get('customerId'),kind:f.get('kind'),destinationId:f.get('destinationId'),reason:f.get('reason'),evidence:f.get('evidence')}))form.reset();}
 return <section className={styles.page} aria-label="Asignación fiscal futura">
  <h2>Correcciones de asignación fiscal</h2><p>Facturación solicita → Gerencia decide → Facturación aplica. Sólo operaciones futuras; no modifica nombre, RFC ni documentos emitidos.</p>
  <button type="button" disabled={busy||!online} onClick={()=>void reload()}>Actualizar solicitudes</button>
  {!online&&<p role="status">Sin conexión. La captura está bloqueada; no se guarda una cola local.</p>}{error&&<p role="alert">{error}</p>}
  {!data&&!error&&<p role="status">Consultando asignaciones…</p>}
  {data&&<><p><strong>{data.companyName}</strong> · {role==='accounting'?'Facturación':'Gerencia'}</p>
   {data.counts&&Object.entries(data.counts).some(([,c])=>c.truncated)&&<p role="status">La consulta alcanzó el límite de registros. Solicita una consulta más específica en Odoo antes de operar.</p>}
   {role==='accounting'&&<form onSubmit={e=>void submit(e)}><fieldset disabled={busy||!online}><legend>Nueva solicitud</legend>
    <label>Cliente<select name="customerId" required defaultValue=""><option value="" disabled>Selecciona cliente autorizado</option>{data.customers.map(c=><option key={c.id} value={c.id}>{c.name}</option>)}</select></label>
    <label>Asignación<select name="kind" value={kind} onChange={e=>setKind(e.target.value as Kind)}><option value="company">S.A. de C.V.</option><option value="resico">RESICO</option></select></label>
    <label>Nuevo destino<select name="destinationId" required defaultValue="" key={kind}><option value="" disabled>Selecciona destino autorizado</option>{data.destinations.filter(d=>d.kind===kind).map(d=><option key={d.id} value={d.id}>{d.name}</option>)}</select></label>
    <label>Motivo<textarea name="reason" required maxLength={2000}/></label><label>Referencia de evidencia<textarea name="evidence" required maxLength={2000}/></label>
    <button type="submit" disabled={!data.customers.length||!data.destinations.some(d=>d.kind===kind)}>Solicitar aprobación</button>
   </fieldset></form>}
   <p>Solicitudes: {data.counts?.requests?.total??data.requests.length}</p>{!data.requests.length&&<p>No hay solicitudes para esta empresa.</p>}
   {data.requests.map(r=><article className={styles.card} key={r.id}><h3>{r.customerName}</h3><p>{r.kind==='company'?'S.A. de C.V.':'RESICO'} · <strong>{states[r.state]}</strong> · Solicitud {r.id} · Revisión {r.revision}</p><p>{r.oldDestinationName} → {r.newDestinationName}</p><p>Motivo: {r.reason}</p><p>Evidencia: {r.evidence}</p>
    {((role==='management'&&r.state==='requested')||(role==='accounting'&&r.state==='approved'))&&<form onSubmit={e=>e.preventDefault()}><fieldset disabled={busy||!online}><label>Motivo de la acción {r.id}<textarea name="actionReason" required maxLength={2000}/></label>
     {(role==='management'?['approve','reject']:['apply']).map(action=><button type="button" key={action} onClick={e=>{const form=e.currentTarget.form;if(form?.reportValidity())void mutate(`/fiscal/requests/${r.id}/${action}`,{expectedRevision:r.revision,reason:new FormData(form).get('actionReason')});}}>{action==='approve'?'Aprobar':action==='reject'?'Rechazar':'Aplicar aprobación'}</button>)}</fieldset></form>}
    <details><summary>Historial ({r.events.length})</summary><ol>{r.events.map((e,i)=><li key={i}>{actions[e.action]??e.action} · {e.actor} · {mxDateTime(e.at)} · {e.reason}</li>)}</ol></details>
   </article>)}
  </>}
 </section>;
}
