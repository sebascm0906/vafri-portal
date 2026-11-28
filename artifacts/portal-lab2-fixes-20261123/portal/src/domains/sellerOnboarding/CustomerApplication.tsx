'use client';
import {useContext,useEffect,useRef,useState} from 'react';
import {PortalScopeContext} from '@/auth/PortalGuard';
import {PortalApi} from '@/auth/portal-api';
import {STATE_LABEL,draftErrors,parseApplications,type Application,type ApplicationDraft} from './contract';
import s from './CustomerApplication.module.css';

const EMPTY:ApplicationDraft={businessName:'',contactName:'',phone:'',address:'',routeNotes:''};
const STEPS=['Negocio','Contacto','Para Atención','Revisar'] as const;
const FIELDS:Record<number,(keyof ApplicationDraft)[]>={0:['businessName','address'],1:['contactName','phone'],2:['routeNotes']};
const ERRORS:Record<string,string>={revision_conflict:'Tu acceso cambió. Actualiza la página y vuelve a intentar.',idempotency_conflict:'Esta solicitud ya se envió con otros datos. Actualiza la lista.',invalid_transition:'Esa solicitud ya no se puede corregir. Actualiza la lista.',scope_mismatch:'La solicitud no corresponde a tu ruta. Actualiza la lista.',forbidden:'Tu acceso no permite registrar altas en esta empresa.',assignment_required:'Necesitas una carga vigente en esta empresa para registrar altas.',
 weekly_close_conflict:'La semana de tu carga ya está en cierre; registra el alta la próxima semana.',version_conflict:'La solicitud cambió. Actualiza y vuelve a intentar.',invalid_request:'Odoo no aceptó los datos. Revisa los campos.'};

/** Steps keep the form short on a phone; nothing reloads while typing (refresh only after sending or «Actualizar»). */
export function CustomerApplication(){
 const scope=useContext(PortalScopeContext);
 const [draft,setDraft]=useState<ApplicationDraft>(EMPTY);const [step,setStep]=useState(0);const [touched,setTouched]=useState(false);
 const [correcting,setCorrecting]=useState<Application|null>(null);
 const [apps,setApps]=useState<Application[]|null>(null);const [listError,setListError]=useState('');const [revision,setRevision]=useState(0);
 const [busy,setBusy]=useState(false);const [error,setError]=useState('');const [sent,setSent]=useState('');
 const operation=useRef<string|null>(null);const heading=useRef<HTMLHeadingElement>(null);
 useEffect(()=>{if(!scope)return;let active=true;const abort=new AbortController();
  fetch('/portal/seller/customer-applications',{credentials:'same-origin',cache:'no-store',signal:abort.signal})
   .then(async r=>{if(!r.ok)throw new Error(String(r.status));return parseApplications(await r.json(),scope);})
   .then(v=>{if(active){setApps(v);setListError('');}}).catch(()=>{if(active&&!abort.signal.aborted)setListError('No se pudieron consultar tus solicitudes.');});
  return()=>{active=false;abort.abort();};},[scope,revision]);
 useEffect(()=>{heading.current?.focus();},[step]);
 if(!scope)return null;
 const page=scope;
 const errors=draftErrors(draft);const stepFields=FIELDS[step]??[];const stepOk=stepFields.every(k=>!errors[k]);
 const set=(k:keyof ApplicationDraft)=>(e:{target:{value:string}})=>{setDraft(d=>({...d,[k]:e.target.value}));operation.current=null;};
 const field=(k:keyof ApplicationDraft,label:string,props:Record<string,unknown>={},area=false)=><label className={s.field}>{label}
  {area?<textarea value={draft[k]} onChange={set(k)} aria-invalid={touched&&!!errors[k]} rows={4} {...props}/>:<input value={draft[k]} onChange={set(k)} aria-invalid={touched&&!!errors[k]} {...props}/>}
  {touched&&errors[k]&&<small className={s.fieldError}>{errors[k]}</small>}</label>;
 async function send(){
  if(busy||Object.keys(errors).length)return;setBusy(true);setError('');
  operation.current??=crypto.randomUUID();
  try{const api=new PortalApi();const session=await api.restore();
   const body={operationId:operation.current,...Object.fromEntries(Object.entries(draft).map(([k,v])=>[k,v.trim()])),
    ...(correcting?{previousApplicationId:correcting.id,expectedRevision:correcting.revision}:{})};
   const r=await fetch('/portal/seller/customer-applications',{method:'POST',credentials:'same-origin',cache:'no-store',
    headers:{'Content-Type':'application/json','X-Vafri-CSRF':session.csrfToken,'X-Vafri-Identity':page.identityId,'X-Vafri-Access':page.accessId,'X-Vafri-Company':page.companyId},body:JSON.stringify(body)});
   const v=await r.json().catch(()=>({}));
   if(!r.ok||v.status!=='confirmed'){setError(ERRORS[v.code]??'No se pudo enviar. Revisa tu conexión y vuelve a intentar; no se duplicará.');return;}
   setSent(draft.businessName.trim());setDraft(EMPTY);setStep(0);setTouched(false);setCorrecting(null);operation.current=null;setRevision(n=>n+1);
  }catch{setError('No se pudo enviar. Revisa tu conexión y vuelve a intentar; no se duplicará.');}
  finally{setBusy(false);}
 }
 return <section className={s.page} aria-label="Alta de cliente">
  <header className={s.heading}><p className={s.eyebrow}>CLIENTES</p><h1>Alta de cliente</h1>
   <p className={s.hint}>Envías la solicitud; Atención a Clientes la revisa y la autoriza como hoy.</p></header>
  {sent&&<p role="status" className={s.ok}>Solicitud de «{sent}» enviada a Atención. <button type="button" className={s.link} onClick={()=>setSent('')}>Registrar otra</button></p>}
  <div className={s.layout}>
  <form className={s.card} onSubmit={e=>{e.preventDefault();if(step<3){setTouched(true);if(stepOk){setStep(step+1);setTouched(false);}}else void send();}} noValidate>
   {correcting&&<p className={s.correcting}>Corrigiendo «{correcting.businessName}». Motivo de Atención: {correcting.reason||'sin motivo'}</p>}
   <ol className={s.steps} aria-label="Pasos">{STEPS.map((label,i)=><li key={label} aria-current={i===step?'step':undefined} className={i<step?s.done:undefined}><span>{i+1}</span>{label}</li>)}</ol>
   <h2 ref={heading} tabIndex={-1}>{['¿Cómo se llama el negocio?','¿Con quién hablamos?','Notas para Atención','Revisa y envía'][step]}</h2>
   {step===0&&<>{field('businessName','Nombre del negocio',{autoComplete:'organization',maxLength:200})}{field('address','Dirección (calle, número, colonia, ciudad)',{autoComplete:'street-address',maxLength:1000},true)}</>}
   {step===1&&<>{field('contactName','Nombre del contacto',{autoComplete:'name',maxLength:200})}{field('phone','Teléfono',{type:'tel',inputMode:'tel',autoComplete:'tel',maxLength:64})}</>}
   {step===2&&<>{field('routeNotes','Cómo llegar, día de visita y si necesita factura (RFC)',{maxLength:2000},true)}</>}
   {step===3&&<dl className={s.review}>{([['Negocio','businessName'],['Dirección','address'],['Contacto','contactName'],['Teléfono','phone'],['Notas','routeNotes']] as const).map(([l,k])=><div key={k}><dt>{l}</dt><dd>{draft[k]}</dd></div>)}</dl>}
   {error&&<p role="alert" className={s.error}>{error}</p>}
   <div className={s.actions}>{step>0&&<button type="button" className={s.secondary} disabled={busy} onClick={()=>setStep(step-1)}>Atrás</button>}
    <button type="submit" disabled={busy}>{step<3?'Continuar':busy?'Enviando…':correcting?'Reenviar a Atención':'Enviar a Atención'}</button></div>
  </form>
  <section className={s.card} aria-labelledby="mis"><div className={s.listHead}><h2 id="mis">Mis solicitudes</h2><button type="button" className={s.secondary} onClick={()=>setRevision(n=>n+1)}>Actualizar</button></div>
   {listError&&<p role="alert" className={s.error}>{listError}</p>}
   {!apps&&!listError&&<p role="status" className={s.hint}>Consultando…</p>}
   {apps&&!apps.length&&<p className={s.hint}>Todavía no envías altas en esta empresa.</p>}
   {apps&&<ul className={s.list}>{apps.map(a=><li key={a.id}><div><strong>{a.businessName}</strong><small>{a.contactName} · {a.phone}</small>
    {a.state==='returned'&&a.reason&&<small className={s.reason}>Motivo: {a.reason}</small>}</div>
    <span className={`${s.badge} ${s[a.state]}`}>{STATE_LABEL[a.state]}</span>
    {a.state==='returned'&&<button type="button" className={s.secondary} onClick={()=>{setCorrecting(a);setDraft({businessName:a.businessName,contactName:a.contactName,phone:a.phone,address:a.address,routeNotes:a.routeNotes});setStep(0);operation.current=null;window.scrollTo({top:0});}}>Corregir</button>}</li>)}</ul>}
  </section></div>
 </section>;
}
