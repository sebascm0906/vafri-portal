'use client';
import {useEffect,useRef,useState} from 'react';
import {PortalApi} from '@/auth/portal-api';
import type {PortalScope} from '@/auth/portal-api';
import {BLOCKER,ERROR,STATE_LABEL,parseReturn,totalPieces,type ReturnStatus} from './contract';
import s from './SellerReturn.module.css';

const NETWORK='No se pudo enviar. Revisa tu conexión y vuelve a intentar; no se duplicará.';

/** «Solicitar regreso» on Inicio: shows what goes back to the warehouse, asks to confirm that the app sent
 * everything, and sends one request (same folio on retry). Only shown while the load departed. */
export function SellerReturn({scope,revision,onDone}:{scope:PortalScope;revision:number;onDone:()=>void}){
 const [status,setStatus]=useState<ReturnStatus|null>(null);const [error,setError]=useState('');
 const [asking,setAsking]=useState(false);const [clear,setClear]=useState(false);const [busy,setBusy]=useState(false);const [sent,setSent]=useState(false);
 const operation=useRef<string|null>(null);
 useEffect(()=>{let active=true;const abort=new AbortController();
  // Optional: an older server (404) or a load outside the route close simply hides the card.
  fetch('/portal/seller/return',{credentials:'same-origin',cache:'no-store',signal:abort.signal})
   .then(async r=>r.ok?parseReturn(await r.json()):null).then(v=>{if(active)setStatus(v);}).catch(()=>{if(active)setStatus(null);});
  return()=>{active=false;abort.abort();};},[revision]);
 if(!status)return null;
 async function send(){
  if(busy||!clear)return;setBusy(true);setError('');operation.current??=crypto.randomUUID();
  try{const session=await new PortalApi().restore();
   const r=await fetch('/portal/seller/return',{method:'POST',credentials:'same-origin',cache:'no-store',
    headers:{'Content-Type':'application/json','X-Vafri-CSRF':session.csrfToken,'X-Vafri-Identity':scope.identityId,'X-Vafri-Access':scope.accessId,'X-Vafri-Company':scope.companyId},
    body:JSON.stringify({operationId:operation.current,appQueueClear:true})});
   const v=await r.json().catch(()=>({}));
   if(!r.ok){setError(ERROR[v.code]??NETWORK);if(v.code&&v.code!=='service_unavailable')operation.current=null;return;}
   setStatus(parseReturn(v));setSent(true);setAsking(false);operation.current=null;onDone();
  }catch{setError(NETWORK);}finally{setBusy(false);}
 }
 const pieces=totalPieces(status);
 return <section className={s.card} aria-labelledby="regreso">
  <div className={s.head}><h2 id="regreso">Regreso a almacén</h2><span className={s.badge}>{STATE_LABEL[status.state]}</span></div>
  {status.state==='active'?<>
   <p className={s.hint}>Cuando termines tu ruta, solicita el regreso. Almacén contará lo que traes; después ya no podrás vender con esta carga.</p>
   {status.blocker?<p role="status" className={s.blocker}>{BLOCKER[status.blocker]??'Todavía no puedes solicitar el regreso.'}</p>:
    !asking?<div className={s.actions}><button type="button" className={s.primary} onClick={()=>{setAsking(true);setClear(false);setError('');}}>Solicitar regreso</button></div>:<>
    <p><strong>Regresas {pieces.toLocaleString('es-MX')} {pieces===1?'pieza':'piezas'}:</strong></p>
    <ul className={s.lines}>{status.lines.filter(l=>l.quantity>0).map(l=><li key={l.productId}><span>{l.name}</span><b>{l.quantity.toLocaleString('es-MX')}</b></li>)}</ul>
    <label className={s.check}><input type="checkbox" checked={clear} onChange={e=>setClear(e.target.checked)}/>
     <span>Mi app ya envió todas mis ventas y cobros (no tiene operaciones pendientes).</span></label>
    {error&&<p role="alert" className={s.error}>{error}</p>}
    <div className={s.actions}><button type="button" className={s.secondary} disabled={busy} onClick={()=>setAsking(false)}>Cancelar</button>
     <button type="button" className={s.primary} disabled={busy||!clear} onClick={()=>void send()}>{busy?'Enviando…':'Confirmar regreso'}</button></div>
   </>}
  </>:<>
   {sent&&<p role="status" className={s.ok}>Regreso solicitado. Lleva tu carga al almacén.</p>}
   <p className={s.hint}>{status.state==='return_requested'?`Almacén espera ${pieces.toLocaleString('es-MX')} ${pieces===1?'pieza':'piezas'} para contarlas.`:status.state==='difference'?'Almacén encontró una diferencia; Gerencia la revisa.':status.state==='received'?'Almacén ya recibió tu carga.':'La semana de esta carga ya está cerrada.'}</p>
  </>}
 </section>;
}
