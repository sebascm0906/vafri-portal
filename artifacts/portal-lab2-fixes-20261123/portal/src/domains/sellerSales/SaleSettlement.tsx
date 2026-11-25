'use client';
import {useContext,useState} from 'react';
import {PortalScopeContext} from '@/auth/PortalGuard';
import {money,type Sale} from './contract';
import {COLLECTION_LABEL,SETTLEMENT_ERRORS,SettlementError,collectionBody,deliveryBody,sendSettlement,settlementStep,stamp,type CollectionInput} from './settlement';
import {SignaturePad} from './SignaturePad';
import s from './SellerSales.module.css';

const MAX_PROOF=2*1024*1024;

/** Status line + «Cobrar» / «Entregar» for one sale in «Ventas de la carga». */
export function SaleSettlementActions({sale,onChanged}:{sale:Sale;onChanged:(sales:Sale[])=>void}){
 const [open,setOpen]=useState<'collect'|'deliver'|null>(null);
 const step=settlementStep(sale);const st=sale.settlement;
 if(!step||!st)return null;
 const status=st.delivered&&st.collection?`Entregada · cobro ${COLLECTION_LABEL[st.collection.state]}`:
  st.collection?`Cobrada (${st.collection.method==='cash'?'efectivo':'transferencia'}) · pendiente de entregar`:
  st.delivered?'Entregada · Facturación devolvió el cobro; registra uno nuevo':'Pendiente de cobro y entrega';
 return <div className={s.settlement}>
  <p className={step==='done'?s.okText:s.blocked}>{status}</p>
  {!open&&step==='collect'&&<button type="button" onClick={()=>setOpen('collect')}>Cobrar {money(st.totalCents)}</button>}
  {!open&&step==='deliver'&&<button type="button" onClick={()=>setOpen('deliver')}>Entregar mercancía</button>}
  {open&&<SettlementForm sale={sale} kind={open} onCancel={()=>setOpen(null)} onDone={next=>{setOpen(null);if(next)onChanged(next);}}/>}
 </div>;
}

function SettlementForm({sale,kind,onCancel,onDone}:{sale:Sale;kind:'collect'|'deliver';onCancel:()=>void;onDone:(sales:Sale[]|null)=>void}){
 const scope=useContext(PortalScopeContext)!;
 const st=sale.settlement!;
 const [method,setMethod]=useState<CollectionInput['method']>('cash');
 const [reference,setReference]=useState('');
 const [proof,setProof]=useState<CollectionInput['proof']>(null);
 const [signer,setSigner]=useState('');
 const [png,setPng]=useState<string|null>(null);
 const [busy,setBusy]=useState(false),[error,setError]=useState(''),[pending,setPending]=useState<string|null>(null);
 const locked=busy||!!pending;
 const ready=!!png&&!!signer.trim()&&(kind==='deliver'||method==='cash'||(!!reference.trim()&&!!proof));
 async function pickProof(file:File|undefined){
  setError('');setProof(null);if(!file)return;
  if(!['image/png','image/jpeg'].includes(file.type)||file.size>MAX_PROOF){setError('El comprobante debe ser una imagen PNG o JPG de máximo 2 MB.');return;}
  const data=await new Promise<string>((ok,fail)=>{const r=new FileReader();r.onload=()=>ok(String(r.result));r.onerror=()=>fail(r.error);r.readAsDataURL(file);});
  setProof({mimeType:file.type as 'image/png',imageData:data.slice(data.indexOf(',')+1)});
 }
 async function submit(){
  if(busy||(!pending&&!ready))return;setBusy(true);setError('');
  const signature={signerName:signer.trim(),imageData:png!};
  const payload=pending??JSON.stringify(kind==='collect'?collectionBody(sale,signature,{method,reference,proof},crypto.randomUUID(),stamp()):deliveryBody(sale,signature,crypto.randomUUID(),stamp()));
  setPending(payload);
  try{
   const {sales}=await sendSettlement(kind==='collect'?'/portal/seller/collections':'/portal/seller/deliveries',scope,payload);
   setPending(null);onDone(sales);
  }catch(e){
   const err=e instanceof SettlementError?e:new SettlementError('service',true);
   if(!err.retryable)setPending(null);
   setError((SETTLEMENT_ERRORS[err.code]??(kind==='collect'?'No se confirmó el cobro.':'No se confirmó la entrega.'))+(err.retryable?' Puedes reintentar: no se duplicará.':''));
  }finally{setBusy(false);}
 }
 return <div className={s.settleForm} role="group" aria-label={kind==='collect'?`Cobro de ${sale.name}`:`Entrega de ${sale.name}`}>
  {kind==='collect'?<>
   <p><strong>Cobro de contado completo: {money(st.totalCents)}</strong></p>
   <p className={s.hint}>Facturación validará y aplicará el cobro. Este registro no es factura.</p>
   <fieldset className={s.methods} disabled={locked}><legend>Forma de pago</legend>
    <label><input type="radio" name={`method-${sale.id}`} checked={method==='cash'} onChange={()=>setMethod('cash')}/> Efectivo</label>
    <label><input type="radio" name={`method-${sale.id}`} checked={method==='transfer'} onChange={()=>setMethod('transfer')}/> Transferencia</label>
   </fieldset>
   {method==='transfer'&&<>
    <label className={s.field}>Referencia de la transferencia<input value={reference} maxLength={200} disabled={locked} onChange={e=>setReference(e.target.value)} placeholder="Clave de rastreo SPEI"/></label>
    <label className={s.field}>Comprobante (PNG o JPG, máx. 2 MB)<input type="file" accept="image/png,image/jpeg" disabled={locked} onChange={e=>void pickProof(e.target.files?.[0])}/></label>
    {proof&&<small className={s.okText}>Comprobante adjunto.</small>}
   </>}
  </>:<>
   <p><strong>Entrega completa de {sale.name}</strong></p>
   <ul className={s.deliverLines}>{sale.lines.map((l,i)=><li key={i}>{l.quantity} × {l.product}</li>)}</ul>
   <p className={s.hint}>Al confirmar, la mercancía sale de tu carga hacia el cliente.</p>
  </>}
  <label className={s.field}>{kind==='collect'?'Nombre de quien paga':'Nombre de quien recibe'}<input value={signer} maxLength={200} disabled={locked} onChange={e=>setSigner(e.target.value)}/></label>
  <SignaturePad label={kind==='collect'?'Firma de quien paga':'Firma de quien recibe'} disabled={locked} onChange={setPng}/>
  {error&&<p role="alert" className={s.error}>{error}</p>}
  <div className={s.actions}>
   <button type="button" className={s.secondary} onClick={onCancel} disabled={busy||!!pending}>Cancelar</button>
   <button type="button" onClick={()=>void submit()} disabled={busy||(!pending&&!ready)}>{busy?'Enviando…':pending?'Reintentar':kind==='collect'?'Confirmar cobro':'Confirmar entrega'}</button>
  </div>
 </div>;
}
