'use client';
import {useEffect,useRef,useState} from 'react';
import type {InboxItem,InboxScope} from './inbox';
import {prepare,readPreparation,PreparationRejected,type PreparationDraft,type PreparationResult} from './preparation';
import styles from './Supply.module.css';
import {unitLabel} from '@/lib/pieces';
export function PreparationForm({item,linkId,scope,csrf,onDone}:{item:InboxItem;linkId:number;scope:InboxScope;csrf:string;onDone:()=>void}){
 const source=item.lines.filter(l=>l.linkId===linkId);
 const initial:PreparationDraft={assignmentId:item.assignmentId,requestId:item.requestId,linkId,lines:source.map(l=>({productId:l.productId,quantity:l.quantity,reason:''}))};
 const [draft,setDraft]=useState(initial),[pending,setPending]=useState(false),[busy,setBusy]=useState(false),[ready,setReady]=useState(false),[error,setError]=useState(''),[result,setResult]=useState<PreparationResult|null>(null);
 const working=useRef(false),active=useRef(true);
 useEffect(()=>{active.current=true;try{const saved=readPreparation(localStorage,scope,initial);if(saved){setDraft(saved.body);setPending(true);if(saved.result)setResult(saved.result);}setReady(true);}catch{setError('No pudimos recuperar el folio guardado. Revisa esta preparación antes de continuar.');}return()=>{active.current=false;};},[]);
 async function submit(){
  if(working.current||!ready)return;
  if(draft.lines.some(l=>!Number.isInteger(l.quantity)||l.quantity<0||l.quantity>source.find(s=>s.productId===l.productId)!.quantity||(l.quantity<source.find(s=>s.productId===l.productId)!.quantity&&!l.reason.trim()))){setError('Usa cantidades enteras entre cero y lo solicitado e indica el motivo de cada faltante.');return;}
  working.current=true;setBusy(true);setError('');setPending(true);
  try{
   const run=()=>prepare(localStorage,scope,draft,async body=>{
    const response=await fetch('/supply/warehouse/prepare',{method:'POST',credentials:'same-origin',headers:{'Content-Type':'application/json','X-Vafri-CSRF':csrf,'X-Vafri-Identity':scope.identityId,'X-Vafri-Company':scope.companyId,'X-Vafri-Access':scope.accessId},body:JSON.stringify(body)});
    if(!response.ok){
     const failure=await response.json().catch(()=>({}));
     if((response.status===422&&failure.code==='invalid_request')||(response.status===409&&['stock_insufficient','uom_conflict','draft_configuration_required'].includes(failure.code)))throw new PreparationRejected('Odoo rechazó la preparación sin reservar. Revisa las cantidades o configuración y vuelve a intentar.');
     throw Error(response.status===403?'El acceso ya no permite preparar. Revisa tu sesión y permisos.':'No se confirmó la preparación. Actualiza la bandeja o reintenta con el mismo folio.');}return response.json();
   });
   const receipt=navigator.locks?await navigator.locks.request(`vafri-preparation:${scope.identityId}:${scope.accessId}:${item.assignmentId}:${item.requestId}:${linkId}`,run):await run();
   if(active.current){setResult(receipt);onDone();}
  }catch(e){if(active.current){
    try{const saved=readPreparation(localStorage,scope,initial);if(saved){setDraft(saved.body);setPending(true);if(saved.result)setResult(saved.result);}else setPending(false);}catch{setReady(false);}
    setError(e instanceof Error?e.message:'No se pudo confirmar. Reintenta con el mismo folio.');
   }}
  finally{working.current=false;if(active.current)setBusy(false);}
 }
 if(result)return <p role="status">Preparación registrada. {result.loadId?'Carga pendiente de aceptación del vendedor.':'Sin mercancía preparada.'}</p>;
 return <section aria-label={`Preparar ${source[0]?.physicalWarehouseName}`}>
 <h3>{source[0]?.physicalWarehouseName} · Preparación</h3>
 {draft.lines.map((line,index)=><div className={styles.preparationRow} key={line.productId}><label>{source[index].productName}<small>Solicitado: {source[index].quantity} {unitLabel(source[index].uomName)}</small><span>Cantidad preparada</span><input type="number" min="0" max={source[index].quantity} step="1" disabled={pending||busy||!ready} value={line.quantity} onChange={e=>setDraft({...draft,lines:draft.lines.map((l,i)=>i===index?{...l,quantity:Number(e.target.value)}:l)})}/></label>{line.quantity<source[index].quantity&&<label>Motivo del faltante ({source[index].quantity-line.quantity})<input maxLength={500} disabled={pending||busy||!ready} value={line.reason} onChange={e=>setDraft({...draft,lines:draft.lines.map((l,i)=>i===index?{...l,reason:e.target.value}:l)})}/></label>}</div>)}
 <p>Reserva la cantidad preparada. La carga seguirá pendiente de aceptación; no autoriza su salida.</p>
 {error&&<p role="alert">{error}</p>}
 <button disabled={busy||!ready} onClick={()=>void submit()}>{busy?'Confirmando…':pending?'Reintentar el mismo folio':draft.lines.some(l=>l.quantity>0)?'Preparar y reservar':'Finalizar sin mercancía'}</button>
 </section>;
}
