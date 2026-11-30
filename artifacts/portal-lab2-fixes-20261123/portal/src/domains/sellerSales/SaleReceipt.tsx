'use client';
import {useContext,useEffect,useRef,useState} from 'react';
import type {PortalScope} from '@/auth/portal-api';
import {PortalScopeContext} from '@/auth/PortalGuard';
import {downloadSaleReceipt,validReceiptId} from './receipt';
import s from './SellerSales.module.css';

/** Download is read-only: a paper receipt is neither delivery evidence nor a CFDI. */
export function SaleReceipt({operationId}:{operationId:string}){
 const scope=useContext(PortalScopeContext);
 if(!scope||!validReceiptId(operationId))return null;
 return <ReceiptDownload key={JSON.stringify([scope.identityId,scope.accessId,scope.companyId,operationId])} scope={scope} operationId={operationId}/>;
}
function ReceiptDownload({scope,operationId}:{scope:PortalScope;operationId:string}){
 const [busy,setBusy]=useState(false),[error,setError]=useState('');
 const request=useRef<AbortController|null>(null);
 useEffect(()=>()=>{request.current?.abort();request.current=null;},[]);
 async function download(){
  if(request.current||!scope)return;
  const controller=new AbortController();request.current=controller;setBusy(true);setError('');
  try{await downloadSaleReceipt(scope,operationId,controller.signal);}
  catch{if(!controller.signal.aborted)setError('No se pudo descargar el comprobante. Revisa tu acceso e intenta nuevamente.');}
  finally{if(request.current===controller){request.current=null;setBusy(false);}}
 }
 return <div className={s.actions}>
  <button type="button" className={s.secondary} disabled={busy} onClick={()=>void download()}>{busy?'Descargando…':'Descargar comprobante'}</button>
  <small>Para imprimir y firmar en papel. Descargar no registra la entrega ni genera un CFDI.</small>
  {error&&<p role="alert" className={s.error}>{error}</p>}
 </div>;
}
