'use client';
import {useContext,useEffect,useState} from 'react';
import {PortalScopeContext} from '@/auth/PortalGuard';
import {parsePortalSession} from '@/auth/portal-api';
import {PENDING,STATE,money,parseWorkspace,type Batch,type ConfirmResult,type Listed,type Workspace} from './contract';
import styles from '../fiscal/FiscalAssignment.module.css';

/** «Facturación semanal»: what each closed route week becomes (F2). Read only: drafts are confirmed and stamped in a later step. */
export function WeeklyInvoicing(){
 const scope=useContext(PortalScopeContext);
 const [data,setData]=useState<Workspace|null>(null),[error,setError]=useState(''),[revision,setRevision]=useState(0);
 useEffect(()=>{if(!scope)return;let live=true;
  fetch('/settlement/weekly-invoicing',{credentials:'same-origin',cache:'no-store'})
   .then(async r=>{if(!r.ok)throw new Error(r.status===403?'Tu acceso no permite consultar la facturación.':'No fue posible consultar la facturación.');return parseWorkspace(await r.json(),scope);})
   .then(w=>{if(live){setError('');setData(w);}}).catch(e=>{if(live){setData(null);setError(e instanceof Error?e.message:'No fue posible consultar la facturación.');}});
  return()=>{live=false;};},[scope,revision]);
 return <section className={styles.page} aria-label="Facturación semanal"><h2>Facturación semanal</h2>
  <p>La factura de Fricciones a cada cliente que pidió factura se crea en borrador al momento de la venta y aquí se confirma y timbra. Lo que Vafri le factura a Fricciones y a cada RIF ya no se genera solo al cierre: se decide en «Inventario facturación». Las cotizaciones y notas de venta se listan como referencia.</p>
  {error&&<p role="alert">{error} <button type="button" onClick={()=>{setError('');setRevision(v=>v+1);}}>Reintentar</button></p>}
  {!data&&!error&&<p role="status">Consultando…</p>}
  {data&&!data.batches.length&&<p>Todavía no hay semanas cerradas con facturación.</p>}
  {data?.batches.map(b=><BatchCard key={b.id} batch={b} companyId={scope?.companyId??''} canConfirm={data.role==='accounting'} onChanged={()=>setRevision(v=>v+1)}/>)}
 </section>;
}

function Rows({title,rows,pending}:{title:string;rows:Listed[];pending?:boolean}){
 if(!rows.length)return null;
 return <details open={pending}><summary>{title} ({rows.length})</summary><ul>{rows.map(r=><li key={r.order}>{r.order} · {r.customer}{r.issuer?` · ${r.issuer}`:''}{r.total?` · ${money(r.total)}`:''}{pending&&r.code?` — ${PENDING[r.code]??r.code}`:''}</li>)}</ul></details>;
}

function BatchCard({batch,companyId,canConfirm,onChanged}:{batch:Batch;companyId:string;canConfirm:boolean;onChanged:()=>void}){
 const scope=useContext(PortalScopeContext);
 const mine=batch.documents.filter(d=>d.companyId===companyId&&(d.state==='draft'||(d.state==='posted'&&d.cfdi!=='sent')));
 const [busy,setBusy]=useState(false),[result,setResult]=useState<ConfirmResult|null>(null),[error,setError]=useState('');
 async function confirm(){
  if(busy||!scope||!mine.length)return;setBusy(true);setError('');setResult(null);
  try{
   const sr=await fetch('/portal/session',{credentials:'same-origin',cache:'no-store'});if(!sr.ok)throw new Error('Tu sesión venció. Ingresa nuevamente.');
   const session=parsePortalSession(await sr.json());
   if(session.identityId!==scope.identityId||session.activeAccess?.id!==scope.accessId||session.activeAccess.companyId!==scope.companyId)throw new Error('El acceso cambió. Ingresa nuevamente.');
   const r=await fetch(`/settlement/weekly-invoicing/${batch.id}/confirm`,{method:'POST',credentials:'same-origin',cache:'no-store',headers:{'Content-Type':'application/json','X-Vafri-CSRF':session.csrfToken},
    body:JSON.stringify({expectedScope:scope,documentIds:mine.map(d=>d.id)})});
   const body=await r.json().catch(()=>({}));
   if(body?.code==='fiscal_data_missing'){setResult(body as ConfirmResult);return;}
   if(!r.ok)throw new Error(body?.code==='invalid_state'?'La facturación de esta semana no está lista para confirmar.':'No se confirmó. Puedes reintentar: no se duplica.');
   onChanged();
  }catch(e){setError(e instanceof Error?e.message:'No se confirmó.');}finally{setBusy(false);}
 }
 return <article aria-label={`${batch.route} semana ${batch.week}`}><h3>{batch.route} · semana del {batch.week}</h3>
  <p role={batch.state==='draft'?'status':'alert'}>{STATE[batch.state]}{batch.error?`: ${batch.error}`:''}</p>
  {batch.state==='blocked'&&<p>Resuelve estas ventas (configuración comercial) y la facturación se vuelve a preparar.</p>}
  {batch.documents.length>0&&<table><thead><tr><th>Emite</th><th>Para</th><th>Origen</th><th>Total</th><th>Estado</th></tr></thead><tbody>
   {batch.documents.map(d=><tr key={d.id}><td>{d.company}</td><td>{d.partner}</td><td>{d.origin}</td><td>{money(d.total)}</td><td>{d.state==='draft'?'Borrador':d.cfdi==='sent'?`Timbrada${d.uuid?` · ${d.uuid}`:''}`:d.cfdiError?`Confirmada · timbrado con error: ${d.cfdiError}`:d.state==='posted'?'Confirmada, sin timbrar':d.state}{d.paid?' · Pagada':''}</td></tr>)}
  </tbody></table>}
  {batch.state==='draft'&&!batch.documents.length&&<p>Esta semana no genera facturas.</p>}
  {canConfirm&&batch.state==='draft'&&mine.length>0&&<p><button type="button" disabled={busy} onClick={()=>void confirm()}>{busy?'Confirmando…':`Confirmar y timbrar ${mine.length} documento${mine.length===1?'':'s'} de mi empresa`}</button></p>}
  {error&&<p role="alert">{error}</p>}
  {result&&<div role="alert"><p>No se confirmó nada: faltan datos fiscales.</p><ul>{result.documents.map(d=><li key={d.id}>{d.partner}: {(d.errors??[]).join(' · ')}</li>)}</ul></div>}
  <Rows title="Pendientes" rows={batch.pending} pending/>
  <Rows title="Cotizaciones de Fricciones (sin timbrar)" rows={batch.quotes}/>
  <Rows title="Notas de venta de RIF (sin timbrar)" rows={batch.rifNotes}/>
 </article>;
}
