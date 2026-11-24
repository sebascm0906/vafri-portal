'use client';
import {useContext,useEffect,useState} from 'react';
import {PortalScopeContext} from '@/auth/PortalGuard';
import {PortalApi} from '@/auth/portal-api';
import {ROLE_LABEL} from './contract';
import {DECIDE_ERRORS,STATE_LABEL,parseApplications,parseCandidates,type Application,type Candidate} from './applications';
import styles from './CustomerWorkspace.module.css';

const when=(value:string)=>new Date(value).toLocaleString('es-MX');

export function ApplicationReview(){
 const scope=useContext(PortalScopeContext);
 const [revision,setRevision]=useState(0);
 const [result,setResult]=useState<{revision:number;data:{companyName:string;applications:Application[]}|null;error:string}|null>(null);
 const [notice,setNotice]=useState('');
 useEffect(()=>{
  if(!scope)return;let active=true;const abort=new AbortController();const requested=revision;
  fetch('/portal/customer-applications',{credentials:'same-origin',cache:'no-store',signal:abort.signal})
   .then(async r=>{if(!r.ok)throw new Error(String(r.status));return parseApplications(await r.json(),scope);})
   .then(value=>{if(active)setResult({revision:requested,data:value,error:''});})
   .catch(()=>{if(active&&!abort.signal.aborted)setResult({revision:requested,data:null,error:'No fue posible consultar las solicitudes de alta.'});});
  return()=>{active=false;abort.abort();};
 },[scope,revision]);
 if(!scope)return null;
 const data=result?.data??null;const error=result?.error??'';
 const pending=data?.applications.filter(a=>a.state==='received'&&!a.superseded)??[];
 const decided=data?.applications.filter(a=>a.state!=='received')??[];
 return <section className={styles.page} aria-label="Altas de clientes">
  <header className={styles.heading}><div><p className={styles.eyebrow}>SOLICITUDES DE LOS VENDEDORES</p><h2>Altas de clientes{data?` · ${data.companyName}`:''}</h2></div>
   <p className={styles.hint}>Aprueba como cliente nuevo, liga a un contacto existente o devuelve con motivo. Al aprobar, el cliente queda autorizado en esta empresa.</p></header>
  {notice&&<p role="status" className={styles.ok}>{notice}</p>}
  {!result&&<p role="status">Consultando solicitudes…</p>}
  {error&&<p role="alert" className={styles.error}>{error}</p>}
  {data&&<>
   <h3>Pendientes ({pending.length})</h3>
   {!pending.length?<p>No hay solicitudes pendientes.</p>:<ul className={styles.cards}>{pending.map(a=><li key={a.id}>
    <ApplicationCard application={a} onDone={message=>{setNotice(message);setRevision(v=>v+1);}}/></li>)}</ul>}
   {!!decided.length&&<><h3>Revisadas recientemente</h3><ul className={styles.history}>{decided.slice(0,30).map(a=><li key={a.id}>
    <p><strong>{a.payload.businessName}</strong> · {STATE_LABEL[a.state]??a.state}{a.partnerName?` como ${a.partnerName}`:''}</p>
    <p className={styles.reason}>{[a.decidedBy&&`${a.decidedBy}${a.decidedRole?` (${ROLE_LABEL[a.decidedRole]??a.decidedRole})`:''}`,a.reason&&`Motivo: ${a.reason}`].filter(Boolean).join(' · ')}</p></li>)}</ul></>}
  </>}
 </section>;
}

function ApplicationCard({application:a,onDone}:{application:Application;onDone:(message:string)=>void}){
 const scope=useContext(PortalScopeContext)!;
 const [mode,setMode]=useState<'new'|'link'|'return'|null>(null),[reason,setReason]=useState(''),[query,setQuery]=useState('');
 const [candidates,setCandidates]=useState<Candidate[]|null>(null),[chosen,setChosen]=useState<Candidate|null>(null);
 const [busy,setBusy]=useState(false),[error,setError]=useState(''),[pending,setPending]=useState<string|null>(null);
 async function search(){
  if(query.trim().length<2)return;setError('');
  try{const r=await fetch(`/portal/customer-applications/candidates?q=${encodeURIComponent(query.trim())}`,{credentials:'same-origin',cache:'no-store'});
   if(!r.ok)throw new Error();setCandidates(parseCandidates(await r.json(),scope));}
  catch{setError('No fue posible buscar contactos.');}
 }
 async function submit(){
  if(busy||!mode||!reason.trim()||(mode==='link'&&!chosen))return;setBusy(true);setError('');
  try{
   const session=await new PortalApi().restore();
   if(session.identityId!==scope.identityId||session.activeAccess?.id!==scope.accessId||String(session.activeAccess.companyId)!==scope.companyId)throw new Error('forbidden');
   const payload=pending??JSON.stringify({expectedRevision:a.revision,decision:mode==='return'?'return':'approve',reason:reason.trim(),...(mode==='link'&&chosen?{partnerId:chosen.id}:{})});
   setPending(payload);
   const response=await fetch(`/portal/customer-applications/${encodeURIComponent(a.id)}/decide`,{method:'POST',credentials:'same-origin',cache:'no-store',signal:AbortSignal.timeout(15000),
    headers:{'Content-Type':'application/json','X-Vafri-CSRF':session.csrfToken,'X-Vafri-Identity':scope.identityId,'X-Vafri-Access':scope.accessId,'X-Vafri-Company':scope.companyId},body:payload});
   if(!response.ok){const code=(await response.json().catch(()=>({})))?.code as string|undefined;if(response.status<500)setPending(null);throw new Error(code||'service');}
   onDone(mode==='return'?`Solicitud de ${a.payload.businessName} devuelta.`:`${a.payload.businessName} aprobado y autorizado.`);
  }catch(e){const code=e instanceof Error?e.message:'';setError(DECIDE_ERRORS[code]??'No se confirmó la decisión. Puedes reintentar.');}
  finally{setBusy(false);}
 }
 const p=a.payload;
 return <article className={styles.group} aria-label={`Solicitud ${p.businessName}`}>
  <header><h4>{p.businessName}</h4><small>{when(a.receivedAt)}</small></header>
  <dl className={styles.fields}>
   <div><dt>Contacto</dt><dd>{p.contactName||'—'}</dd></div><div><dt>Teléfono</dt><dd>{p.phone||'—'}</dd></div>
   <div><dt>Dirección</dt><dd>{p.address||'—'}</dd></div><div><dt>Notas de ruta</dt><dd>{p.routeNotes||'—'}</dd></div>
   <div><dt>Vendedor</dt><dd>{a.sellerName||'—'}</dd></div>
  </dl>
  {!mode?<div className={styles.actions}>
   <button type="button" onClick={()=>setMode('new')}>Aprobar como cliente nuevo</button>
   <button type="button" onClick={()=>setMode('link')}>Ligar a contacto existente</button>
   <button type="button" className={styles.secondary} onClick={()=>setMode('return')}>Devolver</button></div>:
  <form className={styles.edit} onSubmit={e=>{e.preventDefault();void submit();}}>
   <fieldset disabled={busy||!!pending}>
    {mode==='link'&&<div className={styles.wide}>
     {chosen?<p>Ligar a <strong>{chosen.name}</strong>{chosen.authorized?' (ya autorizado en esta empresa)':''} <button type="button" className={styles.secondary} onClick={()=>setChosen(null)}>Cambiar</button></p>:<>
      <label>Buscar contacto<input value={query} maxLength={100} placeholder="Nombre o teléfono" onChange={e=>setQuery(e.target.value)}/></label>
      <button type="button" onClick={()=>void search()}>Buscar</button>
      {candidates&&(!candidates.length?<p>Sin coincidencias.</p>:<ul className={styles.list}>{candidates.map(c=><li key={c.id}><button type="button" onClick={()=>setChosen(c)}>
       <strong>{c.name}</strong><span>{[c.phone,c.address].filter(Boolean).join(' · ')}</span>{c.authorized&&<small>Ya autorizado en esta empresa</small>}</button></li>)}</ul>)}</>}
    </div>}
    <label className={styles.wide}>{mode==='return'?'Motivo de la devolución':'Motivo de la aprobación'}<textarea required maxLength={2000} value={reason} onChange={e=>setReason(e.target.value)}/></label>
   </fieldset>
   {error&&<p role="alert" className={styles.error}>{error}</p>}
   <div className={styles.actions}><button type="button" className={styles.secondary} disabled={busy} onClick={()=>{setMode(null);setPending(null);setError('');}}>Cancelar</button>
    <button disabled={busy||!reason.trim()||(mode==='link'&&!chosen)}>{busy?'Enviando…':pending?'Reintentar misma decisión':mode==='return'?'Devolver solicitud':'Aprobar'}</button></div>
  </form>}
 </article>;
}
