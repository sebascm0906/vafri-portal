'use client';
import {useContext,useState} from 'react';
import {PortalScopeContext} from '@/auth/PortalGuard';
import {PortalApi} from '@/auth/portal-api';
import {money,type CreditInvoice} from './contract';
import s from './SellerSales.module.css';

const MAX_PROOF=2*1024*1024;
const ERRORS:Record<string,string>={
 version_conflict:'El saldo de la factura cambió. Actualiza la pantalla antes de cobrar.',
 credit_collection_pending:'Esta factura ya tiene un cobro pendiente de depositar.',
 credit_invoice_not_open:'La factura ya no tiene saldo pendiente.',
 forbidden:'Este cliente no está en tu ruta.',idempotency_conflict:'Este cobro ya se envió con otros datos. Actualiza la pantalla.',
 invalid_request:'Revisa la referencia y el comprobante de la transferencia.',
};

/** Credit invoices of the customer (owner 2026-12-01): the seller collects the full balance; Facturación reconciles it in Depósitos. */
export function CreditInvoices({invoices,onCollected}:{invoices:CreditInvoice[];onCollected:()=>void}){
 const [open,setOpen]=useState<number|null>(null);const [done,setDone]=useState<number[]>([]);
 if(!invoices.length)return null;
 return <section className={s.creditInvoices} aria-label="Facturas a crédito"><h3>Facturas a crédito pendientes</h3>
  <ul>{invoices.map(i=>{const pending=i.collectionPending||done.includes(i.invoiceId);return <li key={i.invoiceId}>
   <div><strong>{i.name}</strong><small>{i.ageDays!==null?`${i.ageDays} días desde emisión`:'Sin fecha de emisión'} · saldo {money(i.residualCents)}</small></div>
   {pending?<small className={s.okText}>Cobro registrado · Facturación lo concilia al depositar</small>:
    open===i.invoiceId?<CollectForm invoice={i} onCancel={()=>setOpen(null)} onDone={()=>{setOpen(null);setDone(d=>[...d,i.invoiceId]);onCollected();}}/>:
    <button type="button" onClick={()=>setOpen(i.invoiceId)}>Cobrar {money(i.residualCents)}</button>}
  </li>;})}</ul></section>;
}

function CollectForm({invoice,onCancel,onDone}:{invoice:CreditInvoice;onCancel:()=>void;onDone:()=>void}){
 const scope=useContext(PortalScopeContext)!;
 const [method,setMethod]=useState<'cash'|'transfer'>('cash'),[reference,setReference]=useState(''),[proof,setProof]=useState<{mimeType:string;imageData:string}|null>(null);
 const [busy,setBusy]=useState(false),[error,setError]=useState(''),[pending,setPending]=useState<string|null>(null);
 const ready=method==='cash'||(!!reference.trim()&&!!proof);
 async function pick(file:File|undefined){setError('');setProof(null);if(!file)return;
  if(!['image/png','image/jpeg'].includes(file.type)||file.size>MAX_PROOF){setError('El comprobante debe ser una imagen PNG o JPG de máximo 2 MB.');return;}
  const data=await new Promise<string>((ok,fail)=>{const r=new FileReader();r.onload=()=>ok(String(r.result));r.onerror=()=>fail(r.error);r.readAsDataURL(file);});
  setProof({mimeType:file.type,imageData:data.slice(data.indexOf(',')+1)});}
 async function submit(){
  if(busy||(!pending&&!ready))return;setBusy(true);setError('');
  const payload=pending??JSON.stringify({operationId:crypto.randomUUID(),createdAt:new Date().toISOString().replace(/\.\d{3}Z$/,'.000Z'),invoiceId:invoice.invoiceId,
   expectedResidualCents:invoice.residualCents,method,...(method==='transfer'?{reference:reference.trim(),proof}:{})});
  setPending(payload);
  try{
   const session=await new PortalApi().restore();
   if(session.identityId!==scope.identityId||session.activeAccess?.id!==scope.accessId||String(session.activeAccess.companyId)!==scope.companyId)throw new Error('forbidden');
   const r=await fetch('/portal/seller/credit-collections',{method:'POST',credentials:'same-origin',cache:'no-store',signal:AbortSignal.timeout(30000),
    headers:{'Content-Type':'application/json','X-Vafri-CSRF':session.csrfToken,'X-Vafri-Identity':scope.identityId,'X-Vafri-Access':scope.accessId,'X-Vafri-Company':scope.companyId},body:payload});
   const body=await r.json().catch(()=>({}));
   if(!r.ok){if(r.status<500)setPending(null);throw new Error(body?.code||'service');}
   if(body?.result?.code!=='ok')throw new Error('service');
   setPending(null);onDone();
  }catch(e){const code=e instanceof Error?e.message:'';setError(ERRORS[code]??'No se confirmó el cobro. Puedes reintentar: no se duplicará.');}
  finally{setBusy(false);}
 }
 return <div className={s.settleForm} role="group" aria-label={`Cobro de ${invoice.name}`}>
  <p><strong>Cobro del saldo completo: {money(invoice.residualCents)}</strong></p>
  <p className={s.hint}>No requiere firma: sólo se da de recibido. Facturación lo concilia cuando el dinero llegue al banco.</p>
  <fieldset className={s.methods} disabled={busy||!!pending}><legend>Forma de pago</legend>
   <label><input type="radio" name={`credit-method-${invoice.invoiceId}`} checked={method==='cash'} onChange={()=>setMethod('cash')}/> Efectivo</label>
   <label><input type="radio" name={`credit-method-${invoice.invoiceId}`} checked={method==='transfer'} onChange={()=>setMethod('transfer')}/> Transferencia</label>
  </fieldset>
  {method==='transfer'&&<>
   <label className={s.field}>Referencia de la transferencia<input value={reference} maxLength={200} disabled={busy||!!pending} onChange={e=>setReference(e.target.value)}/></label>
   <label className={s.field}>Comprobante (PNG o JPG, máx. 2 MB)<input type="file" accept="image/png,image/jpeg" disabled={busy||!!pending} onChange={e=>void pick(e.target.files?.[0])}/></label>
  </>}
  {error&&<p role="alert" className={s.error}>{error}</p>}
  <div className={s.actions}><button type="button" className={s.secondary} disabled={busy||!!pending} onClick={onCancel}>Cancelar</button>
   <button type="button" disabled={busy||(!pending&&!ready)} onClick={()=>void submit()}>{busy?'Enviando…':pending?'Reintentar':'Dar de recibido el cobro'}</button></div>
 </div>;
}
