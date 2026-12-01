'use client';
import {useCallback,useContext,useEffect,useState} from 'react';
import {PortalScopeContext} from '@/auth/PortalGuard';
import {PortalApi} from '@/auth/portal-api';
import {ERRORS,ROLE_LABEL,parseDetail,parseList,type CustomerDetail,type CustomerList,type FieldGroup} from './contract';
import styles from './CustomerWorkspace.module.css';
import {CommercialPolicyPanel} from './CommercialPolicyPanel';
import {CreditPanel} from './CreditPanel';

/** Hidden until the owner activates the commercial policy (Vercel env NEXT_PUBLIC_COMMERCIAL_POLICY_PANEL=1 + redeploy). */
const commercialPolicyPanel=()=>process.env.NEXT_PUBLIC_COMMERCIAL_POLICY_PANEL==='1';

const GROUP_LABEL={operational:'Datos operativos',fiscal:'Datos fiscales'} as const;
type Group=keyof typeof GROUP_LABEL;
const HISTORY_LABEL:Record<string,string>={...GROUP_LABEL,credit:'Crédito'};

export function CustomerWorkspace(){
 const scope=useContext(PortalScopeContext);
 const [draft,setDraft]=useState(''),[query,setQuery]=useState(''),[offset,setOffset]=useState(0),[pages,setPages]=useState<number[]>([]);
 const key=`${query}|${offset}`;
 const [result,setResult]=useState<{key:string;data:CustomerList|null;error:string}|null>(null);
 const [selected,setSelected]=useState<string|null>(null),[revision,setRevision]=useState(0);
 useEffect(()=>{
  if(!scope)return;let active=true;const abort=new AbortController();const requested=`${query}|${offset}`;
  const params=new URLSearchParams();if(query)params.set('q',query);if(offset)params.set('offset',String(offset));
  fetch(`/portal/customers${params.size?`?${params}`:''}`,{credentials:'same-origin',cache:'no-store',signal:abort.signal})
   .then(async r=>{if(!r.ok)throw new Error(String(r.status));return parseList(await r.json(),scope);})
   .then(value=>{if(active)setResult({key:requested,data:value,error:''});})
   .catch(()=>{if(active&&!abort.signal.aborted)setResult({key:requested,data:null,error:'No fue posible consultar los clientes. Revisa tu acceso e intenta nuevamente.'});});
  return()=>{active=false;abort.abort();};
 },[scope,query,offset,revision]);
 if(!scope)return null;
 const busy=result?.key!==key;const data=busy?null:result?.data??null;const error=busy?'':result?.error??'';
 return <section className={styles.page} aria-label="Clientes">
  <header className={styles.heading}><div><p className={styles.eyebrow}>CLIENTES AUTORIZADOS</p><h2>Clientes{data?` · ${data.companyName}`:''}</h2></div>
   {data&&<p className={styles.hint}>{data.canEditFiscal?'Puedes editar datos operativos y fiscales.':'Puedes editar datos operativos. Los fiscales los edita Facturación, Gerencia o Subgerencia.'} Cada cambio queda en el historial.</p>}</header>
  {selected?<CustomerFile key={JSON.stringify([scope,selected])} id={selected} onBack={()=>{setSelected(null);setRevision(v=>v+1);}}/>:<>
   <form className={styles.search} onSubmit={e=>{e.preventDefault();setOffset(0);setPages([]);setQuery(draft.trim());}}>
    <label>Buscar cliente<input value={draft} maxLength={100} placeholder="Nombre, razón social, RFC o teléfono" onChange={e=>setDraft(e.target.value)}/></label><button>Buscar</button>
   </form>
   {busy&&<p role="status">Consultando clientes…</p>}
   {error&&<p role="alert" className={styles.error}>{error}</p>}
   {data&&!busy&&(!data.customers.length?<p>{query?'No hay clientes que coincidan con la búsqueda.':'No hay clientes autorizados en tu alcance.'}</p>:<>
    <p className={styles.hint}>{data.total} clientes</p>
    <ul className={styles.list}>{data.customers.map(c=><li key={c.id}><button type="button" onClick={()=>setSelected(c.id)}>
     <strong>{c.name}</strong><span>{[c.fiscalName,c.rfc].filter(Boolean).join(' · ')||'Sin datos fiscales'}</span><small>{[c.phone||c.mobile,c.city].filter(Boolean).join(' · ')}</small></button></li>)}</ul>
    <nav className={styles.pagination} aria-label="Páginas de clientes"><button disabled={!pages.length} onClick={()=>{setOffset(pages[pages.length-1]);setPages(pages.slice(0,-1));}}>Página anterior</button>
     <button disabled={data.nextOffset===null} onClick={()=>{if(data.nextOffset!==null){setPages([...pages,offset]);setOffset(data.nextOffset);}}}>Siguiente página</button></nav>
   </>)}
  </>}
 </section>;
}

function CustomerFile({id,onBack}:{id:string;onBack:()=>void}){
 const scope=useContext(PortalScopeContext)!;
 const [loaded,setLoaded]=useState<{revision:number;detail:CustomerDetail|null;error:string}|null>(null),[editing,setEditing]=useState<Group|null>(null),[revision,setRevision]=useState(0),[notice,setNotice]=useState('');
 useEffect(()=>{
  let active=true;const abort=new AbortController();const requested=revision;
  fetch(`/portal/customers/${encodeURIComponent(id)}`,{credentials:'same-origin',cache:'no-store',signal:abort.signal})
   .then(async r=>{if(!r.ok)throw new Error(String(r.status));return parseDetail(await r.json(),scope);})
   .then(value=>{if(active)setLoaded({revision:requested,detail:value,error:''});})
   .catch(()=>{if(active&&!abort.signal.aborted)setLoaded({revision:requested,detail:null,error:'No fue posible abrir la ficha del cliente.'});});
  return()=>{active=false;abort.abort();};
 },[id,scope,revision]);
 // Keep the previous file visible while a refreshed one loads after a save.
 const detail=loaded?.detail??null;const error=loaded?.error??'';
 const done=useCallback((message:string)=>{setEditing(null);setNotice(message);setRevision(v=>v+1);},[]);
 return <article className={styles.file}>
  <button type="button" className={styles.back} onClick={onBack}>← Volver a clientes</button>
  {error&&<p role="alert" className={styles.error}>{error}</p>}
  {!detail&&!error&&<p role="status">Abriendo ficha…</p>}
  {detail&&<>
   <h3>{detail.name}</h3>
   {commercialPolicyPanel()&&<CommercialPolicyPanel scope={scope} customerId={id}/>}
   <CreditPanel scope={scope} customerId={id} onSaved={done}/>
   {detail.authorizedCompanies.length>1&&<p className={styles.shared} role="note">Este cliente está autorizado en {detail.authorizedCompanies.map(c=>c.name).join(', ')}. Es un solo registro: los cambios de datos operativos y fiscales aplican en todas esas empresas. El crédito es de cada empresa.</p>}
   {notice&&<p role="status" className={styles.ok}>{notice}</p>}
   {(['operational','fiscal'] as Group[]).map(g=><section key={g} className={styles.group} aria-label={GROUP_LABEL[g]}>
    <header><h4>{GROUP_LABEL[g]}</h4>{detail.groups[g].editable&&editing!==g&&<button type="button" disabled={editing!==null} onClick={()=>{setNotice('');setEditing(g);}}>Editar</button>}</header>
    {editing===g?<EditForm id={id} group={g} data={detail.groups[g]} onCancel={()=>setEditing(null)} onDone={done}/>:
     <dl className={styles.fields}>{detail.groups[g].fields.map(f=><div key={f.key}><dt>{f.label}</dt><dd>{f.value||'—'}</dd></div>)}</dl>}
   </section>)}
   <section className={styles.group} aria-label="Historial de cambios"><header><h4>Historial de cambios</h4></header>
    {!detail.history.length?<p>Sin cambios registrados desde el portal.</p>:<ol className={styles.history}>{detail.history.map(h=><li key={h.id}>
     <p><strong>{new Date(h.createdAt.replace(' ','T')+'Z').toLocaleString('es-MX')}</strong> · {h.actorName} ({ROLE_LABEL[h.role]??h.role}{h.companyName?` · ${h.companyName}`:''}) · {HISTORY_LABEL[h.group]}</p>
     <ul>{h.changes.map(c=><li key={c.field}>{c.label}: <s>{c.before||'—'}</s> → {c.after||'—'}</li>)}</ul><p className={styles.reason}>Motivo: {h.reason}</p></li>)}</ol>}
   </section>
  </>}
 </article>;
}

function EditForm({id,group,data,onCancel,onDone}:{id:string;group:Group;data:FieldGroup;onCancel:()=>void;onDone:(message:string)=>void}){
 const scope=useContext(PortalScopeContext)!;
 const [values,setValues]=useState(()=>Object.fromEntries(data.fields.map(f=>[f.key,f.value]))),[reason,setReason]=useState('');
 const [busy,setBusy]=useState(false),[error,setError]=useState(''),[conflict,setConflict]=useState(false);
 const [pending,setPending]=useState<string|null>(null);
 async function submit(){
  if(busy||conflict||!reason.trim())return;setBusy(true);setError('');
  try{
   const session=await new PortalApi().restore();
   if(session.identityId!==scope.identityId||session.activeAccess?.id!==scope.accessId||String(session.activeAccess.companyId)!==scope.companyId)throw new Error('forbidden');
   const payload=pending??JSON.stringify({operationId:crypto.randomUUID(),group,expectedRevision:data.revision,values,reason:reason.trim()});setPending(payload);
   const response=await fetch(`/portal/customers/${encodeURIComponent(id)}/update`,{method:'POST',credentials:'same-origin',cache:'no-store',signal:AbortSignal.timeout(15000),
    headers:{'Content-Type':'application/json','X-Vafri-CSRF':session.csrfToken,'X-Vafri-Identity':scope.identityId,'X-Vafri-Access':scope.accessId,'X-Vafri-Company':scope.companyId},body:payload});
   if(!response.ok){const code=(await response.json().catch(()=>({})))?.code as string|undefined;
    if(response.status===409){setConflict(code!=='no_changes');setPending(null);}
    if(response.status===422)setPending(null);
    throw new Error(code||'service');}
   const result=await response.json();const companies:string[]=result?.change?.appliesToCompanies??[];
   onDone(companies.length>1?`Cambio guardado. Aplica en ${companies.join(', ')}.`:'Cambio guardado.');
  }catch(e){const code=e instanceof Error?e.message:'';setError(ERRORS[code]??'No se confirmó el cambio. Puedes reintentar la misma solicitud.');}
  finally{setBusy(false);}
 }
 return <form className={styles.edit} onSubmit={e=>{e.preventDefault();void submit();}}>
  <fieldset disabled={busy||!!pending||conflict}>
   {data.fields.map(f=><label key={f.key}>{f.label}{f.key==='vafri_route_notes'?
    <textarea maxLength={f.maxLength} value={values[f.key]} onChange={e=>setValues({...values,[f.key]:e.target.value})}/>:
    <input maxLength={f.maxLength} value={values[f.key]} onChange={e=>setValues({...values,[f.key]:e.target.value})}/>}</label>)}
   <label className={styles.wide}>Motivo del cambio<textarea required maxLength={1000} value={reason} onChange={e=>setReason(e.target.value)}/></label>
  </fieldset>
  {error&&<p role="alert" className={styles.error}>{error}</p>}
  <div className={styles.actions}><button type="button" disabled={busy} onClick={onCancel}>{conflict?'Cerrar':'Cancelar'}</button>
   <button disabled={busy||conflict||!reason.trim()}>{busy?'Guardando…':pending?'Reintentar mismo cambio':'Guardar cambios'}</button></div>
 </form>;
}
