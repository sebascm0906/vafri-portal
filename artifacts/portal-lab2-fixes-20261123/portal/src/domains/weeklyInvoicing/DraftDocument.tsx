'use client';
import {useEffect,useRef,useState} from 'react';
import type {PortalScope} from '@/auth/portal-api';
import {readDraft,readDraftPdf,type DraftDetail} from './draftRead';
import s from './DraftDocument.module.css';
export function DraftDocument({scope,invoiceId}:{scope:PortalScope;invoiceId:number}){
 return <Document key={JSON.stringify([scope.identityId,scope.accessId,scope.companyId,invoiceId])} scope={scope} invoiceId={invoiceId}/>;
}
function Document({scope,invoiceId}:{scope:PortalScope;invoiceId:number}){
 const [detail,setDetail]=useState<DraftDetail|null>(null),[pdf,setPdf]=useState<string|null>(null),[busy,setBusy]=useState(false),[error,setError]=useState('');
 const active=useRef<AbortController|null>(null),urls=useRef(new Set<string>());
 useEffect(()=>()=>{active.current?.abort();for(const url of urls.current)URL.revokeObjectURL(url);urls.current.clear();},[]);
 function closePdf(){if(pdf){URL.revokeObjectURL(pdf);urls.current.delete(pdf);setPdf(null);}}
 async function run(action:'detail'|'view'|'download'){
  if(active.current)return;const controller=new AbortController();active.current=controller;setBusy(true);setError('');
  try{
   if(action==='detail'){setDetail(null);const d=await readDraft(scope,invoiceId,controller.signal);if(!controller.signal.aborted)setDetail(d);}
   else{const blob=await readDraftPdf(scope,invoiceId,controller.signal);controller.signal.throwIfAborted();const url=URL.createObjectURL(blob);urls.current.add(url);
    if(action==='view'){closePdf();setPdf(url);}else{const a=document.createElement('a');a.href=url;a.download=`borrador-${invoiceId}.pdf`;document.body.appendChild(a);try{a.click();}finally{a.remove();setTimeout(()=>{URL.revokeObjectURL(url);urls.current.delete(url);},10000);}}
   }
  }catch(e){if(!controller.signal.aborted){setDetail(null);closePdf();setError(e instanceof Error&&e.message==='draft_unavailable'?'El borrador ya no está disponible dentro de tu acceso. Actualiza la lista.':'No se pudo consultar el documento. Revisa tu sesión e intenta nuevamente.');}}
  finally{if(active.current===controller){active.current=null;if(!controller.signal.aborted)setBusy(false);}}
 }
 return <div className={s.document}>
  <div className={s.actions}><button disabled={busy} onClick={()=>void run('detail')}>Ver desglose</button><button disabled={busy} onClick={()=>void run('view')}>Ver PDF</button><button disabled={busy} onClick={()=>void run('download')}>Descargar PDF</button></div>
  {busy&&<p role="status">Consultando documento…</p>}{error&&<p role="alert">{error}</p>}
  {detail&&<section className={s.detail} aria-label="Desglose del borrador">
   <div className={s.heading}><h3>{detail.label.trim().toLocaleLowerCase('es-MX')==='borrador'?'Borrador':`${detail.label} · Borrador`}</h3><button onClick={()=>setDetail(null)}>Cerrar desglose</button></div>
   <p>{detail.issuer.name} → {detail.customer.name}</p><p>Borrador sin timbrar. No es un CFDI. Importes actuales de Odoo; consultar no modifica la factura.</p>
   {detail.sellerDiscount.kind==='uniform'?<p>Descuento de la nota: {detail.sellerDiscount.percent}% en todas las partidas.</p>:detail.sellerDiscount.kind==='per_line'?<p>La nota original conserva descuentos por producto.</p>:<p>{detail.sellerDiscountEvidence==='source_changed'?'La evidencia de la nota cambió; no se puede confirmar su descuento original.':'No hay evidencia verificada del descuento de la nota del vendedor para este borrador.'}</p>}
   <div className={s.mobileLines}>{detail.lines.map(l=>l.displayType!=='product'?<p key={l.id}>{l.name}</p>:<article key={l.id} aria-label={`Partida: ${l.name}`}><h4>{l.sku&&`${l.sku} · `}{l.name}</h4><dl><div><dt>Cantidad</dt><dd>{l.quantity} {l.uom}</dd></div><div><dt>Precio unitario</dt><dd>{l.unitPrice}</dd></div><div><dt>Descuento de factura</dt><dd>{l.discountPercent}%</dd></div><div><dt>Subtotal</dt><dd>{l.subtotal}</dd></div><div><dt>Impuestos</dt><dd>{l.taxLabels.join(', ')||'Sin impuestos indicados'}</dd></div><div><dt>Total</dt><dd>{l.total}</dd></div></dl></article>)}</div>
   <div className={s.scroll}><table><caption>Partidas de la factura · {detail.currency.code}</caption><thead><tr><th>Producto</th><th>Cantidad</th><th>Precio unitario</th><th>Descuento de factura</th><th>Subtotal</th><th>Impuestos</th><th>Total</th></tr></thead><tbody>{detail.lines.map(l=>l.displayType!=='product'?<tr key={l.id}><td colSpan={7}>{l.name}</td></tr>:<tr key={l.id}><th scope="row">{l.sku&&`${l.sku} · `}{l.name}</th><td>{l.quantity} {l.uom}</td><td>{l.unitPrice}</td><td>{l.discountPercent}%</td><td>{l.subtotal}</td><td>{l.taxLabels.join(', ')||'Sin impuestos indicados'}</td><td>{l.total}</td></tr>)}</tbody></table></div>
   <dl className={s.totals}><div><dt>Subtotal</dt><dd>{detail.totals.subtotal} {detail.currency.code}</dd></div>{detail.totals.taxGroups.map((g,n)=><div key={n}><dt>{g.name} · base {g.base}</dt><dd>{g.amount} {detail.currency.code}</dd></div>)}<div><dt>Impuestos totales</dt><dd>{detail.totals.tax} {detail.currency.code}</dd></div>{Number(detail.totals.roundingAdjustment)!==0&&<div><dt>Ajuste de redondeo</dt><dd>{detail.totals.roundingAdjustment} {detail.currency.code}</dd></div>}<div><dt>Total</dt><dd>{detail.totals.total} {detail.currency.code}</dd></div></dl>
  </section>}
  {pdf&&<section className={s.preview} aria-label="Vista del PDF"><div className={s.actions}><button onClick={closePdf}>Cerrar PDF</button><a href={pdf} target="_blank" rel="noopener noreferrer">Abrir PDF en otra pestaña</a></div><p>Borrador sin timbrar. El PDF consulta el estado actual del documento.</p><iframe title={`PDF del borrador ${invoiceId}`} src={pdf}/></section>}
 </div>;
}
