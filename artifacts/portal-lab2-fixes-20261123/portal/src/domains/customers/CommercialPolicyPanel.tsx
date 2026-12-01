'use client';
import {useEffect,useRef,useState} from 'react';
import {PortalApi,type PortalScope} from '@/auth/portal-api';
import {parseCommercialPolicy,type CommercialPolicy} from './commercialPolicy';
import styles from './CustomerWorkspace.module.css';

const TERMINAL_MESSAGES:Record<string,string>={
 revision_conflict:'La política cambió. Revisa los valores actuales antes de guardar otra solicitud.',
 commercial_policy_invalid:'Revisa la lista y el descuento: el cambio no cumple la política comercial.',
 commercial_policy_unconfigured:'La lista seleccionada no está disponible en esta empresa. Solicita revisar su configuración antes de intentar nuevamente.',
 reason_required:'Escribe un motivo válido para el cambio de política comercial.',
};
const decimal=(value:string)=>/^\d{1,2}(?:\.\d{1,4})?$/.test(value)&&Number(value)<=27.1;
const sameScope=(value:PortalScope|undefined,scope:PortalScope)=>value?.identityId===scope.identityId&&value?.accessId===scope.accessId&&value?.companyId===scope.companyId;
function journalKey(scope:PortalScope,customerId:string){return `vafri.customer-policy/1:${JSON.stringify([typeof location==='undefined'?'':location.origin,scope.identityId,scope.accessId,scope.companyId,customerId])}`;}
function readPending(key:string):string|null{
 const raw=localStorage.getItem(key);if(raw===null)return null;
 const body=JSON.parse(raw);
 if(!body||Object.keys(body).sort().join(',')!=='customerMaxDiscount,expectedRevision,operationId,pastePriceListCode,reason'||
 !/^[a-f0-9]{8}-[a-f0-9]{4}-4[a-f0-9]{3}-[89ab][a-f0-9]{3}-[a-f0-9]{12}$/i.test(body.operationId)||
 !/^[a-f0-9]{64}$/.test(body.expectedRevision)||![null,'A','B','C'].includes(body.pastePriceListCode)||
 !(body.customerMaxDiscount===null||typeof body.customerMaxDiscount==='string'&&decimal(body.customerMaxDiscount))||
 typeof body.reason!=='string'||!body.reason.trim()||body.reason.length>1000)throw new Error('journal');
 return raw;
}
export function CommercialPolicyPanel(props:{scope:PortalScope;customerId:string}){
 return <ScopedPanel key={JSON.stringify([props.scope,props.customerId])} {...props}/>;
}
function ScopedPanel({scope,customerId}:{scope:PortalScope;customerId:string}){
 const [policy,setPolicy]=useState<CommercialPolicy|null>(null),[unavailable,setUnavailable]=useState(false);
 const [list,setList]=useState(''),[discount,setDiscount]=useState(''),[reason,setReason]=useState('');
 const [pending,setPending]=useState<string|null>(null),[busy,setBusy]=useState(false),[error,setError]=useState(''),[notice,setNotice]=useState(''),[blocked,setBlocked]=useState(false),[version,setVersion]=useState(0);
 const alive=useRef(true);const key=journalKey(scope,customerId);const url=`/portal/customers/${encodeURIComponent(customerId)}/commercial-policy`;
 useEffect(()=>{alive.current=true;return()=>{alive.current=false;};},[]);
 useEffect(()=>{
  const abort=new AbortController();let active=true;
  void Promise.resolve().then(async()=>{
   if(!active)return;
   let saved:string|null=null;
   try{saved=readPending(key);setPending(saved);if(saved){const original=JSON.parse(saved);setList(original.pastePriceListCode??'');setDiscount(original.customerMaxDiscount??'');setReason(original.reason);}}
   catch{setBlocked(true);setError('No se puede recuperar el cambio guardado. No se enviarán cambios nuevos.');}
   try{
    const response=await fetch(url,{credentials:'same-origin',cache:'no-store',signal:abort.signal});
    if(!response.ok)throw new Error('unavailable');
    const value=parseCommercialPolicy(await response.json(),scope,customerId);
    if(active){setPolicy(value);if(!saved){setList(value.pastePriceListCode??'');setDiscount(value.customerMaxDiscount??'');}}
   }catch{if(active)setUnavailable(true);}
  });
  return()=>{active=false;abort.abort();};
 },[key,url,scope,customerId,version]);
 async function submit(){
  if(busy||blocked)return;setBusy(true);setError('');setNotice('');
  try{
   if(!navigator.locks)throw new Error('lock');
   await navigator.locks.request(key,{mode:'exclusive'},async()=>{
    if(!alive.current)return;
    let exact=readPending(key);
    if(!exact){
     if(!policy?.canEdit||!['A','B','C'].includes(list)||!reason.trim()||reason.length>1000||discount!==''&&!decimal(discount))throw new Error('validation');
     exact=JSON.stringify({operationId:crypto.randomUUID(),expectedRevision:policy.revision,pastePriceListCode:list||null,customerMaxDiscount:discount||null,reason:reason.trim()});
     localStorage.setItem(key,exact);if(localStorage.getItem(key)!==exact)throw new Error('journal');
    }
    setPending(exact);
    const session=await new PortalApi().restore();
    if(!alive.current)return;
    if(session.identityId!==scope.identityId||session.activeAccess?.id!==scope.accessId||String(session.activeAccess.companyId)!==scope.companyId)throw new Error('scope');
    const response=await fetch(url,{method:'POST',credentials:'same-origin',cache:'no-store',signal:AbortSignal.timeout(15000),body:exact,headers:{'Content-Type':'application/json','X-Vafri-CSRF':session.csrfToken,'X-Vafri-Identity':scope.identityId,'X-Vafri-Access':scope.accessId,'X-Vafri-Company':scope.companyId}});
    const result=await response.json();if(!alive.current)return;
    const correlated=result?.contract==='commercial-policy/1'&&result.customerId===customerId&&result.operationId===JSON.parse(exact).operationId&&sameScope(result.scope,scope);
    const confirmed=response.ok&&correlated&&result.status==='confirmed'&&result.code==='ok';
    const rejected=response.status===200&&correlated&&result.status==='rejected'&&Object.hasOwn(TERMINAL_MESSAGES,result.code);
    if(!confirmed&&!rejected)throw new Error('unknown');
    if(confirmed)parseCommercialPolicy({...result.policy,contract:result.contract,scope:result.scope,customerId,canEdit:policy?.canEdit??false},scope,customerId);
    if(localStorage.getItem(key)!==exact)throw new Error('journal');
    localStorage.removeItem(key);setPending(null);setReason('');setVersion(v=>v+1);
    if(rejected)setError(TERMINAL_MESSAGES[result.code]);
    else setNotice('Política comercial guardada.');
   });
  }catch{if(alive.current)setError('No se confirmó el cambio. Conservamos la solicitud para reintentar exactamente el mismo cambio.');}
  finally{if(alive.current)setBusy(false);}
 }
 if(!policy&&!pending&&!blocked)return unavailable?null:<p role="status">Consultando política comercial…</p>;
 return <section className={styles.group} aria-label="Política comercial"><header><h4>Política comercial</h4></header>
  <p>Lista para Pasta y Pasta tacón. Miscelánea conserva lista A. El mínimo de cada producto se valida antes de IVA.</p>
  {policy&&!policy.configured&&<p>Sin configurar: se conservan los permisos y precios anteriores.</p>}
  {policy&&!policy.canEdit&&!pending&&<p>Lista: {policy.pastePriceListCode??'Sin configurar'} · Descuento máximo: {policy.customerMaxDiscount===null?'Sin configurar':`${policy.customerMaxDiscount}%`}</p>}
  {(policy?.canEdit||pending)&&<form className={styles.edit} onSubmit={e=>{e.preventDefault();void submit();}}>
   <fieldset disabled={busy||!!pending||blocked}>
    <label>Lista para ambas pastas<select value={list} onChange={e=>setList(e.target.value)}><option value="" disabled>Sin configurar — elige una lista</option>{['A','B','C'].map(code=><option key={code}>{code}</option>)}</select></label>
    <label>Descuento máximo del cliente (%)<input aria-label="Descuento máximo del cliente (%)" inputMode="decimal" value={discount} maxLength={7} placeholder="Sin configurar" onChange={e=>setDiscount(e.target.value)}/><small>De 0 a 27.1, hasta cuatro decimales. Vacío elimina el máximo configurado y usa el permiso anterior.</small></label>
    <label className={styles.wide}>Motivo de política comercial<textarea maxLength={1000} value={reason} onChange={e=>setReason(e.target.value)}/></label>
   </fieldset>
   {pending&&<p role="status">Hay un cambio pendiente de confirmación. El reintento conserva sus valores originales.</p>}
   <div className={styles.actions}><button disabled={busy||blocked||!pending&&(!['A','B','C'].includes(list)||!reason.trim()||discount!==''&&!decimal(discount))}>{busy?'Guardando política…':pending?'Reintentar mismo cambio comercial':'Guardar política comercial'}</button></div>
  </form>}
  {error&&<p role="alert" className={styles.error}>{error}</p>}{notice&&<p role="status">{notice}</p>}
 </section>;
}
