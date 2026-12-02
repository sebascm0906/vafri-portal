"use client";
import {useCallback,useContext,useEffect,useRef,useState} from 'react';
import {PortalScopeContext} from '@/auth/PortalGuard';
import {parsePortalSession,type PortalScope} from '@/auth/portal-api';
import {mxDateTime} from '@/lib/mx-datetime';
import styles from './SettlementWorkspace.module.css';
import presentation from '../accounting/AccountingWorkspace.module.css';
type Role='accounting'|'management'|'submanagement';
type Action='validate'|'apply'|'return';
type Collection={id:string;revision:number;saleOperationId:string;orderName:string;customerName:string;sellerName:string;amountCents:number;method:'cash'|'transfer';reference:string;state:'pending'|'validated'|'applied'|'returned';delivered:boolean;proofAvailable:boolean;validationEvidence:string;reason:string;events:{action:string;actor:string;at:string;reason:string}[]};
type Workspace={scope:PortalScope;role:Role;companyName:string;collections:Collection[];notes:Note[];counts?:Record<string,{total:number;truncated:boolean;limit:number}>};
// A credit sale is a receivable in accounting (Odoo «vafri_credit_sale»): no cash is expected at
// settlement, so its balance is 0 and creditCents carries what goes to the invoice.
type Note={id:string;orderName:string;customerName:string;totalCents:number;appliedCents:number;balanceCents:number;deliveryState:string;paymentMode?:'credit';creditCents?:number};
type Pending={path:string;body:{operationId:string;expectedScope:PortalScope;expectedRevision:number;reason:string;validationEvidence?:string}};
const states={pending:'Registrado · pendiente de validación',validated:'Validado · pendiente de aplicación',applied:'Aplicado',returned:'Devuelto'};
const deliveryStates:Record<string,string>={pending_signed_delivery:'Entrega firmada pendiente',delivered:'Entregado',delivered_on_credit:'Entregado · venta a crédito',delivered_payment_exception:'Entregado · cobro devuelto: requiere corrección'};
const actions:Record<string,string>={validate:'Validación',apply:'Aplicación',return:'Devolución',record:'Registro',registered:'Registro'};
const money=(cents:number)=>new Intl.NumberFormat('es-MX',{style:'currency',currency:'MXN'}).format(cents/100);
const record=(v:unknown):v is Record<string,unknown>=>!!v&&typeof v==='object'&&!Array.isArray(v);
const text=(v:unknown):v is string=>typeof v==='string';
const cents=(v:unknown)=>Number.isSafeInteger(v)&&Number(v)>=0;
function noteAmounts(n:Record<string,unknown>):boolean{
 const open=Number(n.totalCents)-Number(n.appliedCents);
 if(n.paymentMode===undefined&&n.creditCents===undefined)return open===n.balanceCents;
 return n.paymentMode==='credit'&&n.balanceCents===0&&cents(n.creditCents)&&n.creditCents===open;
}
function valid(v:unknown):v is Workspace {
 if(!record(v)||!record(v.scope)||!['identityId','accessId','companyId'].every(k=>text((v.scope as Record<string,unknown>)[k]))||!text(v.companyName)||!['accounting','management','submanagement'].includes(String(v.role)))return false;
 if(v.counts!==undefined&&(!record(v.counts)||!Object.values(v.counts).every(c=>record(c)&&cents(c.total)&&typeof c.truncated==='boolean'&&cents(c.limit))))return false;
 if(!Array.isArray(v.collections)||!v.collections.every(c=>record(c)&&['id','saleOperationId','orderName','customerName','sellerName','reference','validationEvidence','reason'].every(k=>text(c[k]))&&cents(c.revision)&&Number(c.revision)>0&&cents(c.amountCents)&&Number(c.amountCents)>0&&['cash','transfer'].includes(String(c.method))&&Object.hasOwn(states,String(c.state))&&typeof c.delivered==='boolean'&&typeof c.proofAvailable==='boolean'&&Array.isArray(c.events)&&c.events.every(e=>record(e)&&['action','actor','at','reason'].every(k=>text(e[k])))))return false;
 return Array.isArray(v.notes)&&v.notes.every(n=>record(n)&&['id','orderName','customerName','deliveryState'].every(k=>text(n[k]))&&['totalCents','appliedCents','balanceCents'].every(k=>cents(n[k]))&&noteAmounts(n));
}
const same=(a:PortalScope,b:PortalScope|undefined)=>!!b&&a.identityId===b.identityId&&a.accessId===b.accessId&&a.companyId===b.companyId;
const messages:Record<string,string>={scope_mismatch:'Tu acceso cambió. Ingresa nuevamente.',forbidden:'Este acceso no permite la acción.',unauthenticated:'Tu sesión venció. Ingresa nuevamente.',invalid_request:'Revisa el motivo y la evidencia de validación.',not_found:'El cobro ya no está disponible en este acceso.',stale_revision:'El cobro cambió. Actualiza antes de continuar.',invalid_state:'La acción no corresponde al estado actual del cobro.',operation_conflict:'La operación ya se recibió con otros datos.'};
class RequestError extends Error {constructor(message:string,public definitive=false){super(message);}}
async function checked(response:Response){if(!response.ok){let code='';try{code=(await response.json()).code;}catch{}throw new RequestError(messages[code]??'No se pudo confirmar la operación. Reintenta la misma acción o consulta el estado.',response.status>=400&&response.status<500);}return response.json();}
function CollectionRow({c,data,role,disabled,onAction}:{c:Collection;data:Workspace;role:Role;disabled:boolean;onAction:(c:Collection,a:Action,f:HTMLFormElement)=>void}) {
 const [selected,setSelected]=useState<Action|null>(null);
 const [detail,setDetail]=useState(false);
 const labels:Record<Action,string>={validate:'Validar cobro',apply:'Aplicar cobro',return:'Devolver cobro'};
 return <li className={styles.item}>
  <div className={styles.collectionRow}>
   <div className={styles.identity}><strong>{c.customerName}</strong><span>{c.orderName} · {c.sellerName}</span></div>
   <div className={styles.amount}><small>Importe</small><strong>{money(c.amountCents)}</strong><span>{c.method==='cash'?'Efectivo':'Transferencia'}</span></div>
   <div className={styles.state}><span className={styles.badge} data-state={c.state}>{states[c.state]}</span><small>{c.delivered?'Entregado':'Entrega pendiente'}</small></div>
   <div className={styles.actions}>
    {role==='accounting'&&(c.state==='pending'||c.state==='validated')&&(c.state==='pending'?['validate','return'] as Action[]:['apply','return'] as Action[]).map(a=><button type="button" key={a} disabled={disabled} aria-expanded={selected===a} className={a==='return'?styles.secondary:styles.primary} onClick={()=>setSelected(selected===a?null:a)}>{labels[a]}</button>)}
    <button type="button" className={styles.secondary} aria-expanded={detail} onClick={()=>setDetail(!detail)}>{detail?'Ocultar detalle':'Ver detalle'}</button>
   </div>
  </div>
  {selected&&<form className={styles.editor} onSubmit={e=>{e.preventDefault();onAction(c,selected,e.currentTarget);}}><fieldset disabled={disabled}>
   <legend>{labels[selected]} · {c.orderName}</legend>
   <label>Motivo {c.id}<textarea name="reason" required maxLength={2000}/></label>
   {selected==='validate'&&<label>Evidencia de validación {c.id}<textarea aria-label={`Evidencia de validación ${c.id}`} name="validationEvidence" required maxLength={2000}/><small>{c.method==='cash'?'Referencia de recepción de efectivo o corte documentado.':'Referencia de comprobación de la transferencia.'}</small></label>}
   <div className={styles.actions}><button type="button" className={styles.secondary} onClick={()=>setSelected(null)}>Cancelar</button><button type="submit" className={styles.primary}>Confirmar {selected==='validate'?'validación':selected==='apply'?'aplicación':'devolución'}</button></div>
  </fieldset></form>}
  {detail&&<div className={styles.detail}>
   <p>Cobro {c.id} · Revisión {c.revision}</p>
   {c.delivered&&c.state==='returned'&&<p>Excepción: cobro devuelto después de entregar; requiere corrección.</p>}
   {c.reference&&<p>Referencia: {c.reference}</p>}{c.validationEvidence&&<p>Validación: {c.validationEvidence}</p>}{c.reason&&<p>Motivo: {c.reason}</p>}
   {c.proofAvailable&&<a href={`/settlement/collections/${encodeURIComponent(c.id)}/proof?${new URLSearchParams({identityId:data.scope.identityId,accessId:data.scope.accessId,companyId:data.scope.companyId})}`} target="_blank" rel="noopener noreferrer">Ver comprobante protegido</a>}
   <details><summary>Historial ({c.events.length})</summary><ol>{c.events.map((e,i)=><li key={i}>{actions[e.action]??e.action} · {e.actor} · {mxDateTime(e.at)} · {e.reason}</li>)}</ol></details>
  </div>}
 </li>;
}
function NoteRow({note:n}: {note:Note}) {
 const [detail,setDetail]=useState(false);
 return <li className={styles.item}><div className={styles.noteRow}>
  <div className={styles.identity}><strong>{n.customerName}</strong><span>{n.orderName}</span><span>{deliveryStates[n.deliveryState]??n.deliveryState}</span></div>
  <div className={styles.amount}><small>Importe original</small><span>{money(n.totalCents)}</span></div>
  <div className={styles.amount}><small>Aplicado</small><span>{money(n.appliedCents)}</span></div>
  {n.paymentMode==='credit'?<div className={styles.amount}><small>A crédito (factura)</small><strong>{money(n.creditCents??0)}</strong></div>:<div className={styles.amount}><small>Saldo pendiente</small><strong>{money(n.balanceCents)}</strong></div>}
  <div className={styles.actions}><button type="button" aria-expanded={detail} className={styles.secondary} onClick={()=>setDetail(!detail)}>{detail?'Ocultar detalle':'Ver detalle'}</button></div>
 </div>{detail&&<div className={styles.detail}><strong>{n.orderName}</strong><p>{deliveryStates[n.deliveryState]??n.deliveryState}</p></div>}</li>;
}
export function SettlementWorkspace({role,view='all'}:{role:Role;view?:'all'|'collections'|'notes'}) {
 const scope=useContext(PortalScopeContext);
 const identityId=scope?.identityId,accessId=scope?.accessId,companyId=scope?.companyId;
 const [result,setResult]=useState<Workspace|null>(null),[error,setError]=useState(''),[busy,setBusy]=useState(false),[online,setOnline]=useState(true),[pending,setPending]=useState<Pending|null>(null);
 const current=useRef({scope,role}),mounted=useRef(false),locked=useRef(false),generation=useRef(0);
 useEffect(()=>{
  current.current={scope:identityId!==undefined&&accessId!==undefined&&companyId!==undefined?{identityId,accessId,companyId}:undefined,role};
  // Retire private retry data when authority changes.
  // eslint-disable-next-line react-hooks/set-state-in-effect
  setPending(null);
 },[identityId,accessId,companyId,role]);
 const data=result&&result.role===role&&same(result.scope,scope)?result:null;
 const reload=useCallback(async()=>{const authority=identityId!==undefined&&accessId!==undefined&&companyId!==undefined?{identityId,accessId,companyId}:undefined;const n=++generation.current;setResult(null);setError('');try{const value:unknown=await checked(await fetch('/settlement/workspace',{credentials:'same-origin',cache:'no-store'}));if(!valid(value)||value.role!==role||!same(value.scope,authority))throw new Error('No se pudo validar la empresa o los importes de la consulta. Ingresa nuevamente.');if(mounted.current&&n===generation.current)setResult(value);}catch(e){if(mounted.current&&n===generation.current)setError(e instanceof Error?e.message:'No fue posible consultar Odoo.');}},[identityId,accessId,companyId,role]);
 useEffect(()=>{
  mounted.current=true;
  const update=()=>setOnline(navigator.onLine);
  // Synchronize browser connectivity and invalidate private results on scope changes.
  // eslint-disable-next-line react-hooks/set-state-in-effect
  update();void reload();
  window.addEventListener('online',update);window.addEventListener('offline',update);
  return()=>{
   mounted.current=false;
   // Generation counter deliberately invalidates pending requests, not a DOM ref.
   // eslint-disable-next-line react-hooks/exhaustive-deps
   ++generation.current;
   window.removeEventListener('online',update);window.removeEventListener('offline',update);
  };
 },[reload]);
 async function send(operation:Pending){
  if(locked.current||!online||!scope||role!=='accounting'||!same(operation.body.expectedScope,scope))return;
  locked.current=true;setBusy(true);setError('');const authority=scope;const alive=()=>mounted.current&&same(authority,current.current.scope)&&role===current.current.role;
  try{
   const session=parsePortalSession(await checked(await fetch('/portal/session',{credentials:'same-origin',cache:'no-store'})));
   if(!alive())return;
   if(session.identityId!==authority.identityId||session.activeAccess?.id!==authority.accessId||session.activeAccess.companyId!==authority.companyId||session.activeAccess.role!==role)throw new RequestError('Tu acceso cambió. Ingresa nuevamente.',true);
   await checked(await fetch(operation.path,{method:'POST',credentials:'same-origin',cache:'no-store',headers:{'Content-Type':'application/json','X-Vafri-CSRF':session.csrfToken},body:JSON.stringify(operation.body)}));
   if(alive()){setPending(null);await reload();}
  }catch(e){if(alive()){setResult(null);if(e instanceof RequestError&&e.definitive)setPending(null);else setPending(operation);setError(e instanceof Error?e.message:'No se confirmó la operación.');}}
  finally{locked.current=false;if(alive())setBusy(false);}
 }
 function act(c:Collection,action:Action,form:HTMLFormElement){
  if(!scope||pending||!form.reportValidity())return;
  const fields=new FormData(form),reason=String(fields.get('reason')??'').trim(),validationEvidence=String(fields.get('validationEvidence')??'').trim();
  if(!reason||(action==='validate'&&!validationEvidence)){setError('Documenta el motivo y la evidencia de validación antes de validar.');return;}
  void send({path:`/settlement/collections/${encodeURIComponent(c.id)}/${action}`,body:{operationId:crypto.randomUUID(),expectedScope:scope,expectedRevision:c.revision,reason,...(action==='validate'?{validationEvidence}:{})}});
 }
 return <section className={styles.page} aria-label="Cobros y notas comerciales">
  <header className={styles.header}><div><h2>{view==='notes'?'Notas comerciales':view==='collections'?'Cobros registrados':'Cobros y notas comerciales'}</h2><p>Consulta los saldos y revisa cada cobro antes de aplicarlo.</p></div><button type="button" className={styles.secondary} disabled={busy||!online} onClick={()=>void reload()}>{view==='notes'?'Actualizar notas':'Actualizar cobros'}</button></header>
  <details className={styles.guide}><summary>Cómo se aplican los cobros</summary><p>Notas operativas, no facturas ni asientos contables. Registrar permite entregar; Facturación valida y aplica después. Sólo aplicar reduce el saldo de la nota comercial.</p></details>
  {!online&&<p role="status">Sin conexión. Las acciones requieren conexión; no se guardan en una cola local.</p>}{error&&<p role="alert">{error}</p>}
  {pending&&same(pending.body.expectedScope,scope)&&<p role="status">Hay una acción sin confirmación. El reintento conserva los mismos datos y evita duplicados. <button disabled={busy||!online} onClick={()=>void send(pending)}>Reintentar acción pendiente</button></p>}
  {!data&&!error&&<p role="status">Consultando cobros…</p>}
  {data&&<><div className={styles.meta}><span><strong>{data.companyName}</strong> · {role==='accounting'?'Facturación':'Consulta'}</span>
   {data.counts&&Object.entries(data.counts).filter(([name])=>view==='all'||name===(view==='notes'?'notes':'collections')).map(([name,count])=><span key={name}>{count.total} {name==='collections'?'cobros':'notas'}{count.truncated?` · Consulta parcial (límite ${count.limit}); solicita el detalle en Odoo.`:''}</span>)}</div>
   <div hidden={view==='collections'}>{view==='all'&&<h3>Notas comerciales</h3>}{!data.notes.length&&<p className={presentation.empty}>No hay notas comerciales para este acceso. Aquí aparecerán los importes y saldos de las ventas registradas.</p>}
    <ul className={styles.list} aria-label="Notas comerciales">{data.notes.map(n=><NoteRow key={n.id} note={n}/>)}</ul>
   </div><div hidden={view==='notes'}>{view==='all'&&<h3>Cobros registrados</h3>}{!data.collections.length&&<p className={presentation.empty}>No hay cobros para este acceso. Los cobros registrados por los vendedores aparecerán aquí para su revisión.</p>}
    <ul className={styles.list} aria-label="Cobros registrados">{data.collections.map(c=><CollectionRow key={`${c.id}:${c.revision}`} c={c} data={data} role={role} disabled={busy||!online||!!pending} onAction={act}/>)}</ul>
   </div></>}
 </section>;
}
