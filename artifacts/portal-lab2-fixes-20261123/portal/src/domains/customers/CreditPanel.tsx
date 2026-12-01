'use client';
import {useEffect,useState} from 'react';
import {PortalApi,type PortalScope} from '@/auth/portal-api';
import {CREDIT_ERRORS,LIGHT_LABEL,REASON_LABEL,parseCredit,pesos,validLimit,type CustomerCredit} from './customerCredit';
import styles from './CustomerWorkspace.module.css';


/** Management/Submanagement: credit and aging of the customer in the active company, and audited authorize/change/revoke. */
export function CreditPanel({scope,customerId,onSaved}:{scope:PortalScope;customerId:string;onSaved:(message:string)=>void}){
 const [credit,setCredit]=useState<CustomerCredit|null>(null),[state,setState]=useState<'loading'|'ready'|'hidden'|'error'>('loading');
 const [editing,setEditing]=useState(false),[version,setVersion]=useState(0);
 const url=`/portal/customers/${encodeURIComponent(customerId)}/credit`;
 useEffect(()=>{
  const abort=new AbortController();let active=true;
  fetch(url,{credentials:'same-origin',cache:'no-store',signal:abort.signal})
   .then(async r=>{if(r.status===403)return null;if(!r.ok)throw new Error(String(r.status));return parseCredit(await r.json(),scope,customerId);})
   .then(value=>{if(active){setCredit(value);setState(value?'ready':'hidden');}})
   .catch(()=>{if(active&&!abort.signal.aborted)setState('error');});
  return()=>{active=false;abort.abort();};
 },[url,scope,customerId,version]);
 if(state==='hidden')return null;
 if(state==='loading'&&!credit)return <p role="status">Consultando crédito…</p>;
 if(state==='error'&&!credit)return <p className={styles.error}>No fue posible consultar el crédito del cliente.</p>;
 const c=credit!;
 const blocked=!c.sales.cashAllowed;
 return <section className={styles.group} aria-label="Crédito y cobranza">
  <header><h4>Crédito y cobranza <small>· {c.company.name}</small></h4>
   {c.canEdit&&!editing&&<button type="button" onClick={()=>setEditing(true)}>{c.mode==='credit'?'Cambiar crédito':'Autorizar crédito'}</button>}</header>
  <p className={blocked?styles.creditBlocked:styles.creditOk} role="note">
   {blocked?<><strong>Venta bloqueada.</strong> {REASON_LABEL[c.sales.cashReason]??c.sales.cashReason}.</>:
    <><strong>{c.mode==='credit'?(c.sales.creditAllowed?'Crédito autorizado':'Crédito sin saldo disponible'):'Contado autorizado'}.</strong>{' '}
     {c.mode==='credit'&&!c.sales.creditAllowed?`${REASON_LABEL[c.sales.creditReason]??c.sales.creditReason}; puede comprar de contado.`:''}
     {!c.sales.discountsAllowed?' Sin descuentos (más de 60 días).':''}</>}
  </p>
  {c.pendingCreditOrders===null?<p className={styles.hint}>Aviso: la app del vendedor todavía vende solo de contado. El crédito que autorices aquí queda registrado y se aplicará cuando salga la actualización de la app.</p>:
   <p className={styles.hint}>El vendedor ya puede vender a crédito desde el portal (siempre con factura). La app lo tendrá en su próxima versión.</p>}
  {c.salesCompany&&c.salesCompany.id!==c.company.id&&<p className={styles.creditBlocked} role="note"><strong>Este crédito no se usa en ruta.</strong> La venta a crédito se factura por {c.salesCompany.name}: autoriza el crédito con esa empresa (cámbiala arriba).</p>}
  <dl className={styles.fields}>
   <div><dt>Condición de venta</dt><dd>{c.mode==='credit'?'Crédito':'Solo contado'}</dd></div>
   <div><dt>Límite de crédito</dt><dd>{c.creditLimit?pesos(c.creditLimit):'—'}</dd></div>
   <div><dt>Disponible</dt><dd>{c.available?pesos(c.available):'—'}</dd></div>
   <div><dt>Saldo actual</dt><dd>{pesos(c.balance)}</dd></div>
   {c.pendingCreditOrders!==null&&<div><dt>Ventas a crédito sin facturar</dt><dd>{pesos(c.pendingCreditOrders)}</dd></div>}
   <div><dt>Plazo</dt><dd>{c.term.label}</dd></div>
   <div><dt>Semáforo</dt><dd><span className={styles[`light_${c.aging.state}`]} aria-hidden="true"/> {LIGHT_LABEL[c.aging.state]} · Cuenta: {c.aging.accountState}</dd></div>
  </dl>
  <table className={styles.aging}><caption>Saldo por antigüedad desde emisión</caption>
   <thead><tr><th scope="col">Antigüedad</th><th scope="col">Facturas</th><th scope="col">Saldo</th></tr></thead>
   <tbody>{c.aging.buckets.map(b=><tr key={b.key} className={b.key==='90_plus'&&b.count?styles.agingBlocked:undefined}><th scope="row">{b.label}</th><td>{b.count}</td><td>{pesos(b.amount)}</td></tr>)}</tbody>
  </table>
  {c.aging.missingIssueDate&&<p className={styles.error}>Hay facturas abiertas sin fecha de emisión: no se pueden clasificar y la venta queda bloqueada hasta corregirlas.</p>}
  {editing&&<CreditForm scope={scope} url={url} credit={c} onCancel={()=>setEditing(false)}
   onDone={message=>{setEditing(false);setVersion(v=>v+1);onSaved(message);}}/>}
 </section>;
}

function CreditForm({scope,url,credit,onCancel,onDone}:{scope:PortalScope;url:string;credit:CustomerCredit;onCancel:()=>void;onDone:(message:string)=>void}){
 const [enabled,setEnabled]=useState(credit.mode==='credit'),[limit,setLimit]=useState(credit.creditLimit??''),[reason,setReason]=useState('');
 const [busy,setBusy]=useState(false),[error,setError]=useState(''),[conflict,setConflict]=useState(false),[pending,setPending]=useState<string|null>(null);
 const ready=!!reason.trim()&&(!enabled||validLimit(limit));
 async function submit(){
  if(busy||conflict||!ready&&!pending)return;setBusy(true);setError('');
  try{
   const session=await new PortalApi().restore();
   if(session.identityId!==scope.identityId||session.activeAccess?.id!==scope.accessId||String(session.activeAccess.companyId)!==scope.companyId)throw new Error('forbidden');
   const payload=pending??JSON.stringify({operationId:crypto.randomUUID(),expectedRevision:credit.revision,creditEnabled:enabled,creditLimit:enabled?limit:null,reason:reason.trim()});setPending(payload);
   const response=await fetch(url,{method:'POST',credentials:'same-origin',cache:'no-store',signal:AbortSignal.timeout(15000),
    headers:{'Content-Type':'application/json','X-Vafri-CSRF':session.csrfToken,'X-Vafri-Identity':scope.identityId,'X-Vafri-Access':scope.accessId,'X-Vafri-Company':scope.companyId},body:payload});
   if(!response.ok){const code=(await response.json().catch(()=>({})))?.code as string|undefined;
    if(response.status===409){setConflict(code!=='no_changes');setPending(null);}
    if(response.status===422)setPending(null);
    throw new Error(code||'service');}
   const result=await response.json();parseCredit(result?.credit,scope,credit.customerId,credit.canEdit);
   onDone(enabled?(credit.mode==='credit'?'Crédito actualizado.':'Crédito autorizado.'):'Crédito revocado: el cliente queda en solo contado.');
  }catch(e){const code=e instanceof Error?e.message:'';setError(CREDIT_ERRORS[code]??'No se confirmó el cambio. Puedes reintentar la misma solicitud.');}
  finally{setBusy(false);}
 }
 return <form className={styles.edit} onSubmit={e=>{e.preventDefault();void submit();}}>
  <fieldset disabled={busy||!!pending||conflict}>
   <label>Condición de venta<select value={enabled?'credit':'cash'} onChange={e=>setEnabled(e.target.value==='credit')}>
    <option value="cash">Solo contado</option><option value="credit">Crédito</option></select></label>
   {enabled&&<label>Límite de crédito (MXN)<input aria-label="Límite de crédito (MXN)" inputMode="decimal" value={limit} maxLength={15} placeholder="Ej. 15000" onChange={e=>setLimit(e.target.value.trim())}/>
    <small>Sin máximo. Plazo: semáforo (90 días o más bloquea).</small></label>}
   <label className={styles.wide}>Motivo del cambio<textarea required maxLength={1000} value={reason} onChange={e=>setReason(e.target.value)}/></label>
  </fieldset>
  {enabled&&limit!==''&&!validLimit(limit)&&<p className={styles.error}>{CREDIT_ERRORS.invalid_credit_limit}</p>}
  {error&&<p role="alert" className={styles.error}>{error}</p>}
  <div className={styles.actions}><button type="button" disabled={busy} onClick={onCancel}>{conflict?'Cerrar':'Cancelar'}</button>
   <button disabled={busy||conflict||!ready&&!pending}>{busy?'Guardando…':pending?'Reintentar mismo cambio':credit.mode==='credit'&&!enabled?'Revocar crédito':'Guardar crédito'}</button></div>
 </form>;
}
