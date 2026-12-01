'use client';
import {useCallback,useContext,useEffect,useRef,useState} from 'react';
import {PortalScopeContext} from '@/auth/PortalGuard';
import {parsePortalSession,type PortalScope} from '@/auth/portal-api';
import s from './BankDeposits.module.css';
import {MESSAGES,day,money,parseGlobal,parseWorkspace,pesos,previousMonth,toCents,type GlobalPreview,type Workspace} from './contract';

/**
 * «Depósitos» (owner 2026-11-28). Facturación records what reached the bank:
 * - deposits of applied collections (whole collections; partial deposits leave the rest pending;
 *   a difference needs a reason);
 * - payments of PPD invoices (internal RIF / Fricciones invoices): Odoo issues the payment complement;
 * - the monthly CFDI global invoice to «Público en general» for «sin factura» sales collected.
 * Gerencia and Subgerencia only read. Every command is idempotent: a retry resends the same operation.
 */
type Slip={mime:'image/png'|'image/jpeg';encoding:'base64';data:string};
const MAX=2*1024*1024;
class ApiError extends Error{constructor(public code:string){super(MESSAGES[code]??'No se pudo completar la operación. Reintenta la misma operación.');}}
const obj=(x:unknown):x is Record<string,unknown>=>!!x&&typeof x==='object'&&!Array.isArray(x);
async function call(path:string,scope:PortalScope,body?:Record<string,unknown>){
 let csrf:string|undefined;
 if(body){const r=await fetch('/portal/session',{credentials:'same-origin',cache:'no-store'});if(!r.ok)throw new ApiError('unauthenticated');csrf=parsePortalSession(await r.json()).csrfToken;}
 const r=await fetch(path,{credentials:'same-origin',cache:'no-store',method:body?'POST':'GET',headers:body?{'Content-Type':'application/json','X-Vafri-CSRF':csrf!}:undefined,body:body?JSON.stringify({...body,expectedScope:scope}):undefined});
 const v:unknown=await r.json().catch(()=>null);
 if(!r.ok)throw new ApiError(obj(v)&&typeof v.code==='string'?v.code:'service_unavailable');
 return v;
}
const readData=(blob:Blob)=>new Promise<string>((ok,fail)=>{const r=new FileReader();r.onload=()=>ok(String(r.result));r.onerror=()=>fail(r.error);r.readAsDataURL(blob);});
/** Photo of the deposit slip: PNG/JPG up to 2 MB as is; a bigger phone photo is shrunk to JPEG in the browser. */
async function slipFrom(file:File):Promise<Slip>{
 if(!['image/png','image/jpeg'].includes(file.type))throw new Error('La ficha debe ser una foto PNG o JPG.');
 let blob:Blob=file,mime=file.type as Slip['mime'];
 if(file.size>MAX){
  if(typeof createImageBitmap!=='function')throw new Error('La foto pesa más de 2 MB. Tómala con menor resolución.');
  const bitmap=await createImageBitmap(file);const scale=Math.min(1,1600/Math.max(bitmap.width,bitmap.height));
  const canvas=document.createElement('canvas');canvas.width=Math.round(bitmap.width*scale);canvas.height=Math.round(bitmap.height*scale);
  canvas.getContext('2d')!.drawImage(bitmap,0,0,canvas.width,canvas.height);
  blob=await new Promise<Blob>((ok,fail)=>canvas.toBlob(b=>b?ok(b):fail(new Error('No se pudo reducir la foto.')),'image/jpeg',0.85));mime='image/jpeg';
  if(blob.size>MAX)throw new Error('La foto sigue pesando más de 2 MB. Tómala con menor resolución.');
 }
 const data=await readData(blob);
 return {mime,encoding:'base64',data:data.slice(data.indexOf(',')+1)};
}
const today=()=>{const d=new Date();return `${d.getFullYear()}-${String(d.getMonth()+1).padStart(2,'0')}-${String(d.getDate()).padStart(2,'0')}`;};
type Tab='collections'|'invoices'|'global'|'history';

export function BankDeposits(){
 const scope=useContext(PortalScopeContext);
 const [data,setData]=useState<Workspace|null>(null),[tab,setTab]=useState<Tab>('collections');
 const [error,setError]=useState(''),[notice,setNotice]=useState(''),[busy,setBusy]=useState(false),[pending,setPending]=useState<Record<string,unknown>|null>(null);
 const lock=useRef(false);
 // Deposit form (collections or invoice payment).
 const [chosen,setChosen]=useState<string[]>([]),[invoices,setInvoices]=useState<number[]>([]);
 const [journal,setJournal]=useState(''),[date,setDate]=useState(today),[amount,setAmount]=useState(''),[reference,setReference]=useState(''),[reason,setReason]=useState(''),[slip,setSlip]=useState<Slip|null>(null);
 const [cancel,setCancel]=useState<number|null>(null),[cancelReason,setCancelReason]=useState('');
 const [returning,setReturning]=useState<string|null>(null),[returnReason,setReturnReason]=useState('');
 const [period,setPeriod]=useState(previousMonth),[preview,setPreview]=useState<GlobalPreview|null>(null);
 const load=useCallback(async()=>{if(!scope)return;setData(parseWorkspace(await call('/settlement/bank-deposits/workspace',scope),scope));},[scope]);
 useEffect(()=>{if(!scope)return;let live=true;setData(null);setError('');
  call('/settlement/bank-deposits/workspace',scope).then(v=>{if(live)setData(parseWorkspace(v,scope));}).catch(e=>{if(live)setError(e instanceof Error?e.message:String(e));});
  return()=>{live=false;};},[scope]);
 async function run(action:()=>Promise<void>){if(lock.current)return;lock.current=true;setBusy(true);setError('');try{await action();}catch(e){setError(e instanceof Error?e.message:String(e));}finally{lock.current=false;setBusy(false);}}
 function reset(){setChosen([]);setInvoices([]);setAmount('');setReference('');setReason('');setSlip(null);}
 async function send(body:Record<string,unknown>,done:(v:Record<string,unknown>)=>string){
  setPending(body);
  let v:unknown;
  try{v=await call('/settlement/bank-deposits/commands',scope!,body);}
  catch(e){if(e instanceof ApiError&&e.code!=='service_unavailable')setPending(null);throw e;}
  setPending(null);
  if(!obj(v)||v.code!=='ok')throw new ApiError('invalid_response');
  setNotice(done(v));reset();await load();
 }
 if(!scope)return null;
 const writer=data?.role==='accounting';
 const selected=data?.pending.filter(c=>chosen.includes(c.id))??[];
 const selectedCents=selected.reduce((sum,c)=>sum+c.amountCents,0);
 const typed=toCents(amount);
 const difference=typed!==null&&selected.length?typed-selectedCents:0;
 const picked=data?.openInvoices.filter(i=>invoices.includes(i.id))??[];
 const residualCents=Math.round(picked.reduce((sum,i)=>sum+i.residual,0)*100);
 const base=()=>({operationId:crypto.randomUUID(),journalId:Number(journal),date,amountCents:typed,reference:reference.trim(),proof:slip});
 const formReady=!!journal&&!!date&&typed!==null&&!!reference.trim()&&!!slip;
 const depositReady=formReady&&selected.length>0&&(difference===0||!!reason.trim());
 const paymentReady=formReady&&picked.length>0&&typed!==null&&typed<=residualCents;
 const bankFields=<div className={s.filters}>
  <label>Cuenta bancaria<select value={journal} onChange={e=>setJournal(e.target.value)}><option value="">Elige la cuenta</option>{data?.journals.map(j=><option key={j.id} value={j.id}>{j.name}{j.bank?` · ${j.bank}`:''}{j.last4?` ·•••${j.last4}`:''}</option>)}</select></label>
  <label>Fecha del depósito<input type="date" value={date} max={today()} onChange={e=>setDate(e.target.value)}/></label>
  <label>Monto depositado<input inputMode="decimal" placeholder="0.00" value={amount} onChange={e=>setAmount(e.target.value)}/></label>
  <label>Referencia o folio<input value={reference} maxLength={120} onChange={e=>setReference(e.target.value)}/></label>
  <label>Foto de la ficha<input type="file" accept="image/png,image/jpeg" capture="environment" onChange={e=>{const f=e.target.files?.[0];setSlip(null);if(f)void slipFrom(f).then(setSlip).catch(err=>setError(err instanceof Error?err.message:String(err)));}}/></label>
 </div>;
 return <section className={s.page} aria-label="Depósitos">
  <header className={s.header}><h2>Depósitos</h2>
  <p>Registra lo que llegó al banco.</p>
  <details className={s.help}><summary>Cómo se registran los depósitos</summary><p>Un depósito cubre cobros ya aplicados (cada uno completo); lo que no deposites queda pendiente. Los pagos de facturas a crédito (PPD) generan su complemento de pago, y al terminar el mes se emite la factura global a «Público en general» de las ventas sin factura cobradas.</p></details></header>
  {error&&<p role="alert" className={s.error}>{error}</p>}{notice&&<p role="status" className={s.notice}>{notice}</p>}
  {pending&&!busy&&<p role="status">La operación no se confirmó. <button type="button" onClick={()=>void run(()=>send(pending,()=> 'Operación confirmada.'))}>Reintentar la misma operación</button></p>}
  {!data&&!error&&<p role="status">Consultando Odoo…</p>}
  {data&&<>
   {!writer&&<p className={s.readOnly}>Solo consulta: Facturación registra los depósitos.</p>}
   {writer&&(!data.ready.clearingJournal||!data.journals.length)&&<p role="alert" className={s.error}>{!data.ready.clearingJournal?'Falta configurar el diario «Cobros por depositar» de esta empresa. ':''}{!data.journals.length?'La empresa no tiene cuentas bancarias en Odoo.':''}</p>}
   <div className={s.tabs} role="tablist" aria-label="Tipo de operación" onKeyDown={event=>{
    if(!['ArrowLeft','ArrowRight','Home','End'].includes(event.key))return;
    const tabs=Array.from(event.currentTarget.querySelectorAll<HTMLButtonElement>('[role="tab"]'));
    const index=tabs.indexOf(event.target as HTMLButtonElement);
    const next=event.key==='Home'?0:event.key==='End'?tabs.length-1:(index+(event.key==='ArrowRight'?1:-1)+tabs.length)%tabs.length;
    event.preventDefault();tabs[next]?.focus();tabs[next]?.click();
   }}>{([['collections',`Cobros por depositar (${data.pending.length})`],['invoices',`Pagos de facturas PPD (${data.openInvoices.length})`],['global','Factura global mensual'],['history',`Depósitos registrados (${data.deposits.length})`]] as [Tab,string][]).map(([id,label])=>
    <button key={id} type="button" role="tab" id={`deposit-tab-${id}`} aria-controls="deposit-panel" tabIndex={tab===id?0:-1} aria-selected={tab===id} onClick={()=>{setTab(id);reset();setNotice('');}}>{label}</button>)}</div>

   <div className={s.panel} id="deposit-panel" role="tabpanel" aria-labelledby={`deposit-tab-${tab}`} tabIndex={0}>
   {tab==='collections'&&<>
    {!data.pending.length?<div className={s.empty}><h3>Sin cobros pendientes</h3><p>No hay cobros aplicados pendientes de depositar.</p></div>:
    <ul className={s.lines}>{data.pending.map(c=><li key={c.id}><div><strong>{c.orderName} · {c.customerName}</strong><span>{c.sellerName}{c.load?` · ${c.load}`:''} · {c.method==='cash'?'Efectivo':`Transferencia${c.reference?` ${c.reference}`:''}`} · cobrado {day(c.date)}</span></div>
     <strong>{money(c.amountCents)}</strong>
     {writer&&<label>Depositar<input type="checkbox" aria-label={`Depositar ${c.orderName}`} checked={chosen.includes(c.id)} onChange={e=>setChosen(x=>e.target.checked?[...x,c.id]:x.filter(y=>y!==c.id))}/></label>}</li>)}</ul>}
    {writer&&data.pending.length>0&&<>
     {bankFields}
     {selected.length>0&&difference!==0&&<label className={s.filters}>Motivo de la diferencia ({difference>0?'sobrante':'faltante'} de {money(Math.abs(difference))})<input value={reason} maxLength={500} onChange={e=>setReason(e.target.value)}/></label>}
     <div className={s.summary}><strong>Cobros elegidos: {selected.length} · {money(selectedCents)}</strong><span>{typed!==null&&selected.length?(difference===0?'El monto coincide con los cobros.':`Diferencia: ${money(difference)}`):'Elige los cobros y captura el monto que llegó al banco.'}</span>
      <button type="button" disabled={!depositReady||busy||!!pending} onClick={()=>void run(()=>send({...base(),action:'create',collectionIds:chosen,...(difference?{differenceReason:reason.trim()}:{})},
       v=>`Depósito registrado: ${money(Number((v.deposit as Record<string,unknown>).amountCents))}.`))}>Registrar depósito</button></div>
    </>}
   </>}

   {tab==='invoices'&&<>
    <p>Facturas a crédito (PPD), por ejemplo las internas a un RIF o a Fricciones. Elige las de un mismo cliente que cubre el pago; Odoo concilia el pago con ellas y timbra el complemento de pago.</p>
    {data.creditCollections.length>0&&<section aria-label="Cobros de crédito en ruta"><h3>Cobros de crédito en ruta ({data.creditCollections.length})</h3>
     <p>El vendedor cobró estas facturas a crédito. Cuando el dinero llegue al banco, registra el pago de la factura aquí abajo: el cobro queda conciliado solo. Si el dinero no llegó, devuélvelo con motivo.</p>
     <ul className={s.lines}>{data.creditCollections.map(c=><li key={c.id}><div><strong>{c.invoiceName} · {c.customerName}</strong><span>{c.sellerName} · {c.method==='cash'?'Efectivo':`Transferencia${c.reference?` ${c.reference}`:''}`} · cobrado {day(c.date.slice(0,10))}</span></div>
      <strong>{money(c.amountCents)}</strong>
      {writer&&(returning===c.id?<div><label>Motivo de la devolución<input value={returnReason} maxLength={1000} onChange={e=>setReturnReason(e.target.value)}/></label>
       <button type="button" className={s.cancel} disabled={!returnReason.trim()||busy||!!pending} onClick={()=>void run(async()=>{await send({operationId:crypto.randomUUID(),action:'return_credit_collection',collectionId:c.id,reason:returnReason.trim()},()=> 'Cobro de crédito devuelto al vendedor.');setReturning(null);setReturnReason('');})}>Confirmar devolución</button>
       <button type="button" onClick={()=>setReturning(null)}>Conservar</button></div>:<button type="button" className={s.cancel} onClick={()=>{setReturning(c.id);setReturnReason('');}}>Devolver</button>)}</li>)}</ul></section>}
    {!data.openInvoices.length?<div className={s.empty}><h3>Sin pagos pendientes</h3><p>No hay facturas PPD con saldo.</p></div>:
    <ul className={s.lines}>{data.openInvoices.map(i=>{const route=data.creditCollections.find(c=>c.invoiceId===i.id);return <li key={i.id}><div><strong>{i.name} · {i.partner}</strong><span>{day(i.date)} · total {pesos(i.total)}{route?` · cobrada en ruta por ${route.sellerName}`:''}</span></div><strong>Saldo {pesos(i.residual)}</strong>
     {writer&&<label>Pagar<input type="checkbox" aria-label={`Pagar ${i.name}`} checked={invoices.includes(i.id)} disabled={picked.length>0&&picked[0].partnerId!==i.partnerId&&!invoices.includes(i.id)} onChange={e=>setInvoices(x=>e.target.checked?[...x,i.id]:x.filter(y=>y!==i.id))}/></label>}</li>;})}</ul>}
    {writer&&data.openInvoices.length>0&&<>
     {bankFields}
     <div className={s.summary}><strong>Saldo elegido: {money(residualCents)}</strong><span>{typed!==null&&typed>residualCents?'El monto supera el saldo de las facturas elegidas.':'Puede ser un pago parcial.'}</span>
      <button type="button" disabled={!paymentReady||busy||!!pending} onClick={()=>void run(()=>send({...base(),action:'receive_payment',invoiceIds:invoices},
       v=>{const d=v.deposit as Record<string,unknown>;return d.cfdiError?`Pago registrado, pero el complemento de pago no se timbró: ${d.cfdiError}`:'Pago registrado y complemento de pago enviado.';}))}>Registrar pago</button></div>
    </>}
   </>}

   {tab==='global'&&<>
    <p>Una factura global por mes (periodicidad mensual) a «Público en general» con las ventas sin factura cobradas. Se emite al terminar el mes; el SAT da 72 horas.</p>
    <div className={s.filters}><label>Mes<input type="month" value={period} onChange={e=>{setPeriod(e.target.value);setPreview(null);}}/></label>
     <button type="button" disabled={!period||busy} onClick={()=>void run(async()=>setPreview(parseGlobal(await call('/settlement/bank-deposits/global?'+new URLSearchParams({period}),scope),scope)))}>Consultar el mes</button></div>
    {preview&&<>
     {preview.record&&<p role="status" className={preview.record.state==='error'?s.error:s.notice}>{preview.record.state==='sent'?`Timbrada${preview.record.uuid?` · UUID ${preview.record.uuid}`:''}`:preview.record.state==='posted'?'Facturas publicadas; falta timbrar.':`Error al timbrar: ${preview.record.error}`} · {preview.record.invoices} venta(s) · {pesos(preview.record.total)} · {preview.record.actor}</p>}
     {!preview.candidates.length?(!preview.record&&<div className={s.empty}><h3>Sin ventas para este mes</h3><p>No hay ventas sin factura cobradas en ese mes.</p></div>):
     <ul className={s.lines}>{preview.candidates.map(c=><li key={c.order}><div><strong>{c.order} · {c.customer}</strong><span>{c.method==='cash'?'Efectivo':'Transferencia'} · cobrado {day(c.collectedOn)}</span></div><strong>{pesos(c.total)}</strong></li>)}</ul>}
     {writer&&(!preview.record||preview.record.state==='error')&&preview.candidates.length>0&&<div className={s.summary}>
      <strong>Total: {pesos(preview.candidates.reduce((sum,c)=>sum+c.total,0))}</strong><span>{preview.closed?'Se timbra una sola vez por mes.':'El mes aún no termina.'}</span>
      <button type="button" disabled={!preview.closed||busy||!!pending} onClick={()=>void run(async()=>{await send({operationId:crypto.randomUUID(),action:'global_invoice',period},v=>{const g=v.global as Record<string,unknown>;return g.state==='sent'?'Factura global timbrada.':g.state==='posted'?'Facturas publicadas (timbrado no disponible en este ambiente).':`La factura global no se timbró: ${g.error}`;});
       setPreview(parseGlobal(await call('/settlement/bank-deposits/global?'+new URLSearchParams({period}),scope),scope));})}>{preview.record?.state==='error'?'Reintentar timbrado':'Emitir factura global'}</button></div>}
    </>}
   </>}

   {tab==='history'&&<>
    {!data.deposits.length?<div className={s.empty}><h3>Sin depósitos registrados</h3><p>Todavía no hay depósitos registrados.</p></div>:
    <ul className={s.lines}>{data.deposits.map(d=><li key={d.id}><div><strong>{d.kind==='collections'?'Depósito de cobros':`Pago de ${d.partner}`} · {d.reference}</strong>
     <span>{day(d.date)} · {d.journal.name}{d.journal.last4?` ·•••${d.journal.last4}`:''} · {d.actor}{d.state==='cancelled'?` · Cancelado: ${d.cancelReason}`:''}</span>
     {d.kind==='collections'&&<span>{d.collections.length} cobro(s) · {money(d.collectedCents)}{d.differenceCents?` · diferencia ${money(d.differenceCents)} (${d.differenceReason})`:''}</span>}
     {d.kind==='invoice_payment'&&<span>{d.invoices.map(i=>i.name).join(', ')}{d.cfdiError?` · Complemento sin timbrar: ${d.cfdiError}`:''}</span>}
     {d.proofAvailable&&<a href={`/settlement/bank-deposits/${d.id}/proof`} target="_blank" rel="noreferrer">Ver ficha</a>}</div>
     <strong>{money(d.amountCents)}</strong>
     {writer&&d.kind==='collections'&&d.state==='confirmed'&&(cancel===d.id?<div><label>Motivo de la cancelación<input value={cancelReason} maxLength={500} onChange={e=>setCancelReason(e.target.value)}/></label>
      <button type="button" className={s.cancel} disabled={!cancelReason.trim()||busy||!!pending} onClick={()=>void run(async()=>{await send({operationId:crypto.randomUUID(),action:'cancel',depositId:d.id,reason:cancelReason.trim()},()=> 'Depósito cancelado; sus cobros vuelven a pendientes.');setCancel(null);setCancelReason('');})}>Confirmar cancelación</button>
      <button type="button" onClick={()=>setCancel(null)}>Conservar</button></div>:<button type="button" className={s.cancel} onClick={()=>{setCancel(d.id);setCancelReason('');}}>Cancelar depósito</button>)}</li>)}</ul>}
   </>}
   </div>
  </>}
 </section>;
}
