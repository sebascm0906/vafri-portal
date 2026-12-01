'use client';
import {useContext,useEffect,useRef,useState} from 'react';
import {PortalScopeContext} from '@/auth/PortalGuard';
import type {PortalScope} from '@/auth/portal-api';
import {requestQuotationPage,downloadQuotationPdf,type QuotationDocument,type QuotationPage,type QuotationScope} from './quotations';
import {money} from './contract';
import s from './SellerSales.module.css';

export function QuotationHistory({expectedScope,refreshKey=0}:{expectedScope?:QuotationScope;refreshKey?:string|number}){
 const scope=useContext(PortalScopeContext);const [refresh,setRefresh]=useState(0);
 if(!scope)return null;
 return <History key={JSON.stringify([scope.identityId,scope.accessId,scope.companyId,expectedScope,refreshKey,refresh])} scope={scope} expectedScope={expectedScope} onRefresh={()=>setRefresh(n=>n+1)}/>;
}
function History({scope,expectedScope,onRefresh}:{scope:PortalScope;expectedScope?:QuotationScope;onRefresh:()=>void}){
 const [page,setPage]=useState<QuotationPage|null>(null),[items,setItems]=useState<QuotationDocument[]>([]),[busy,setBusy]=useState(true),[error,setError]=useState('');
 const request=useRef<AbortController|null>(null);
 useEffect(()=>{
  const controller=new AbortController();request.current=controller;
  void requestQuotationPage(scope,null,controller.signal,expectedScope?{scope:expectedScope}:undefined).then(next=>{if(!controller.signal.aborted){setPage(next);setItems(next.items);}}).catch(()=>{if(!controller.signal.aborted)setError('No se pudieron consultar las cotizaciones. Reintenta la consulta.');}).finally(()=>{if(!controller.signal.aborted){setBusy(false);request.current=null;}});
  return()=>{controller.abort();request.current?.abort();};
 },[scope,expectedScope]);
 async function load(){
  if(request.current)return;const controller=new AbortController();request.current=controller;setBusy(true);setError('');
  try{const next=await requestQuotationPage(scope,page?.nextCursor,controller.signal,page?{scope:page.scope,watermark:page.watermark}:expectedScope?{scope:expectedScope}:undefined);
   if(!controller.signal.aborted){setPage(next);setItems(current=>[...current,...next.items.filter(item=>!current.some(old=>old.operationId===item.operationId))]);}
  }catch{if(!controller.signal.aborted)setError('No se pudieron consultar las cotizaciones. Reintenta la consulta.');}
  finally{if(!controller.signal.aborted){setBusy(false);request.current=null;}}
 }
 return <section className={s.page} aria-label="Cotizaciones guardadas"><header className={s.heading}><h2>Cotizaciones guardadas</h2><p>Recorrido actual, de más reciente a más antigua. Una cotización no reserva mercancía ni es un CFDI.</p><button type="button" onClick={onRefresh}>Actualizar cotizaciones</button></header>
  {items.length>0&&<ul className={s.items}>{items.map(item=><li key={item.operationId}><div><strong>{item.reference}</strong><p>{item.customer.name}</p><small>{new Date(item.createdAt).toLocaleString('es-MX',{timeZone:'America/Mexico_City'})}</small><p>Total: {money(item.pricing.totalCents)}</p><QuotationDownload scope={scope} document={item}/></div></li>)}</ul>}
  {busy&&<p role="status">Consultando cotizaciones…</p>}
  {!busy&&!error&&page&&items.length===0&&<p>No hay cotizaciones guardadas en este recorrido.</p>}
  {error&&<p role="alert" className={s.error}>{error}</p>}
  {(error||page?.hasMore)&&<button type="button" disabled={busy} onClick={()=>void load()}>{error?'Reintentar consulta':'Cargar cotizaciones anteriores'}</button>}
 </section>;
}
export function QuotationDownload(props:{scope:PortalScope;document:QuotationDocument}){
 return <ScopedQuotationDownload key={JSON.stringify([props.scope.identityId,props.scope.accessId,props.scope.companyId,props.document.operationId])} {...props}/>;
}
function ScopedQuotationDownload({scope,document}:{scope:PortalScope;document:QuotationDocument}){
 const request=useRef<AbortController|null>(null);const [busy,setBusy]=useState(false),[error,setError]=useState('');
 useEffect(()=>()=>request.current?.abort(),[]);
 async function download(){if(request.current)return;const controller=new AbortController();request.current=controller;setBusy(true);setError('');
  try{await downloadQuotationPdf(scope,document.operationId,controller.signal);}catch{if(!controller.signal.aborted)setError('No se pudo descargar el PDF. Revisa tu acceso e intenta nuevamente.');}
  finally{if(!controller.signal.aborted){setBusy(false);request.current=null;}}
 }
 return <div className={s.actions}><button type="button" className={s.secondary} disabled={busy} onClick={()=>void download()}>{busy?'Descargando…':'Descargar PDF'}</button>{error&&<p role="alert">{error}</p>}</div>;
}
