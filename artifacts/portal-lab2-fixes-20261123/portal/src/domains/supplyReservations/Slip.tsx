'use client';
// The request reads like a warehouse pick slip: clave first, then the name, then the quantity.
import {useState} from 'react';
import type {Reservation,ReservationScope} from './contract';
import {downloadRequestPdf} from './client';
import req from './Requests.module.css';

/** Odoo display names repeat the clave as "[FRT-0057] Balata …": show it once, in its own column. */
export function splitProduct(name:string,code?:string){
 const m=/^\[([^\]]+)\]\s*(.*)$/.exec(name);
 const clave=(code||m?.[1]||'').trim();
 let rest=m&&(!code||m[1]===code)?m[2]:name;
 if(clave&&rest.endsWith(' '+clave))rest=rest.slice(0,-clave.length-1);
 return {clave,name:rest.trim()||name};
}

export function Clave({name,code}:{name:string;code?:string}){
 const p=splitProduct(name,code);
 return <><span className={req.clave}>{p.clave||'Sin clave'}</span><span className={req.pname}>{p.name}</span></>;
}

const STEPS:{key:Reservation['state'];label:string}[]=[{key:'reserved',label:'Reservada'},{key:'preparing',label:'En preparación'},{key:'completed',label:'Surtida'}];

/** Reserved → preparing → completed is a real sequence; cancelled and released end it early. */
export function Track({state}:{state:Reservation['state']}){
 if(state==='cancelled'||state==='released')return <p className={req.ended}>{state==='cancelled'?'Cancelada: la reserva quedó libre.':'Liberada por Almacén sin traslado.'}</p>;
 const at=STEPS.findIndex(s=>s.key===state);
 return <ol className={req.track} aria-label={`Estado: ${STEPS[at]?.label??state}`}>
  {STEPS.map((s,i)=><li key={s.key} data-done={i<at||undefined} data-current={i===at||undefined} aria-current={i===at?'step':undefined}>{s.label}</li>)}
 </ol>;
}

export const when=(iso:string)=>{const d=new Date(iso);return Number.isFinite(d.getTime())?d.toLocaleString('es-MX',{weekday:'short',day:'numeric',month:'short',hour:'2-digit',minute:'2-digit'}):'';};
export const qty=(n:number)=>Number.isInteger(n)?String(n):n.toFixed(3).replace(/0+$/,'').replace(/\.$/,'');

/** Readable folio plus its PDF; the UUID stays available for support. */
export function FolioBar({scope,request}:{scope:ReservationScope;request:Reservation}){
 const [busy,setBusy]=useState(false);const [error,setError]=useState('');
 const folio=request.folio;
 return <div className={req.folioBar}>
  {folio?<strong className={req.folioLabel}>Folio {folio}</strong>:<span className={req.folioLabel}>Folio en proceso</span>}
  {folio&&<button type="button" className={req.secondary} disabled={busy} onClick={()=>{setBusy(true);setError('');void downloadRequestPdf(scope,request.requestId,folio).catch(e=>setError(e instanceof Error?e.message:'No se pudo generar el PDF.')).finally(()=>setBusy(false));}}>{busy?'Generando…':'Descargar PDF'}</button>}
  {error&&<span role="alert" className={req.folioError}>{error}</span>}
  <details className={req.folio}><summary>Código interno</summary><code>{request.requestId}</code></details>
 </div>;
}
