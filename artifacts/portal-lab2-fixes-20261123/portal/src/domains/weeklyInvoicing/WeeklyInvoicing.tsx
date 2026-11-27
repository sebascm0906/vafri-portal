'use client';
import {useContext,useEffect,useState} from 'react';
import {PortalScopeContext} from '@/auth/PortalGuard';
import {PENDING,STATE,money,parseWorkspace,type Batch,type Listed,type Workspace} from './contract';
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
  <p>Al cerrar la semana de cada ruta se preparan en borrador: la factura de Fricciones a cada cliente que pidió factura, la de Vafri a Fricciones por lo internacional y la de Vafri a cada RIF por la pasta sin factura. Las cotizaciones y notas de venta sólo se listan. Aún no se confirman ni se timbran desde aquí.</p>
  {error&&<p role="alert">{error} <button type="button" onClick={()=>{setError('');setRevision(v=>v+1);}}>Reintentar</button></p>}
  {!data&&!error&&<p role="status">Consultando…</p>}
  {data&&!data.batches.length&&<p>Todavía no hay semanas cerradas con facturación.</p>}
  {data?.batches.map(b=><BatchCard key={b.id} batch={b}/>)}
 </section>;
}

function Rows({title,rows,pending}:{title:string;rows:Listed[];pending?:boolean}){
 if(!rows.length)return null;
 return <details open={pending}><summary>{title} ({rows.length})</summary><ul>{rows.map(r=><li key={r.order}>{r.order} · {r.customer}{r.issuer?` · ${r.issuer}`:''}{r.total?` · ${money(r.total)}`:''}{pending&&r.code?` — ${PENDING[r.code]??r.code}`:''}</li>)}</ul></details>;
}

function BatchCard({batch}:{batch:Batch}){
 return <article aria-label={`${batch.route} semana ${batch.week}`}><h3>{batch.route} · semana del {batch.week}</h3>
  <p role={batch.state==='draft'?'status':'alert'}>{STATE[batch.state]}{batch.error?`: ${batch.error}`:''}</p>
  {batch.state==='blocked'&&<p>Resuelve estas ventas (configuración comercial) y la facturación se vuelve a preparar.</p>}
  {batch.documents.length>0&&<table><thead><tr><th>Emite</th><th>Para</th><th>Origen</th><th>Total</th><th>Estado</th></tr></thead><tbody>
   {batch.documents.map(d=><tr key={d.id}><td>{d.company}</td><td>{d.partner}</td><td>{d.origin}</td><td>{money(d.total)}</td><td>{d.state==='draft'?'Borrador':d.state}</td></tr>)}
  </tbody></table>}
  {batch.state==='draft'&&!batch.documents.length&&<p>Esta semana no genera facturas.</p>}
  <Rows title="Pendientes" rows={batch.pending} pending/>
  <Rows title="Cotizaciones de Fricciones (sin timbrar)" rows={batch.quotes}/>
  <Rows title="Notas de venta de RIF (sin timbrar)" rows={batch.rifNotes}/>
 </article>;
}
