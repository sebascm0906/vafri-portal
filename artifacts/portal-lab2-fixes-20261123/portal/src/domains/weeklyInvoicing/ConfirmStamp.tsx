'use client';
import {useEffect,useRef,useState} from 'react';
import {parsePortalSession,type PortalScope} from '@/auth/portal-api';
import s from './ConfirmStamp.module.css';

/**
 * «Confirmar y timbrar» (owner 2027-01-01): Facturación confirms the Fricciones drafts of route sales and the
 * internal invoices of Inventario Facturación (Vafri → RIF / Fricciones), then stamps them one request at a time.
 * Confirming is all or nothing; a stamp that fails leaves that invoice in «Confirmadas sin timbrar» to retry.
 */
export type Row={id:number;kind:'customer'|'internal';label:string;receiver:string;origin:string;amount:number;currency:string;date:string;state:string;policy:string|null;cfdi:string|null;uuid:string|null;cfdiError:string|null;problems:string[]};
export type Workspace={companyName:string;issuer:{ready:boolean;testMode:boolean;problems:string[]};maxConfirm:number;drafts:Row[];waiting:Row[];stamped:Row[];totals:{drafts:number;waiting:number;stamped:number}};
const obj=(v:unknown):v is Record<string,unknown>=>!!v&&typeof v==='object'&&!Array.isArray(v);
const count=(v:unknown)=>Number.isSafeInteger(v)&&Number(v)>=0;
const texts=(v:unknown):v is string[]=>Array.isArray(v)&&v.every(x=>typeof x==='string');
const optional=(v:unknown)=>v===null||typeof v==='string';
const row=(v:unknown)=>obj(v)&&count(v.id)&&(v.kind==='customer'||v.kind==='internal')&&['label','receiver','origin','currency','date','state'].every(k=>typeof v[k]==='string')
 &&typeof v.amount==='number'&&Number.isFinite(v.amount)&&['policy','cfdi','uuid','cfdiError'].every(k=>optional(v[k]))&&texts(v.problems);
export function parseConfirmations(v:unknown,scope:PortalScope):Workspace{
 const w=v as Record<string,unknown>;
 if(!obj(v)||v.schemaVersion!==1||!obj(v.scope)||(['identityId','accessId','companyId'] as const).some(k=>(v.scope as Record<string,unknown>)[k]!==scope[k])||typeof v.companyName!=='string'
  ||!obj(v.issuer)||typeof v.issuer.ready!=='boolean'||typeof v.issuer.testMode!=='boolean'||!texts(v.issuer.problems)||!count(v.maxConfirm)||!obj(v.totals)
  ||(['drafts','waiting','stamped'] as const).some(k=>!count((w.totals as Record<string,unknown>)[k])||!Array.isArray(w[k])||!(w[k] as unknown[]).every(row)))throw new Error('Respuesta de facturación no válida.');
 return v as unknown as Workspace;
}
const MESSAGES:Record<string,string>={unauthenticated:'Tu sesión venció. Ingresa nuevamente.',forbidden:'Tu acceso no permite confirmar estas facturas.',scope_mismatch:'El acceso cambió. Actualiza la página.',
 issuer_not_ready:'La empresa todavía no puede timbrar. No se confirmó nada.',documents_not_ready:'No se confirmó nada: hay facturas con datos por corregir.',posting_failed:'No se confirmó nada: Odoo rechazó una factura.',
 invalid_state:'Una factura cambió mientras trabajabas. Revisa la lista actualizada.',stamp_busy:'Otra persona está timbrando esta factura. Actualiza en un momento.'};
class Rejected extends Error{constructor(public code:string,detail?:unknown){const more=obj(detail)?(texts(detail.problems)?detail.problems.join(' '):typeof detail.message==='string'?detail.message:''):'';super([MESSAGES[code]??'No se pudo completar la operación.',more].filter(Boolean).join(' '));}}
async function post(path:string,scope:PortalScope,body:Record<string,unknown>):Promise<Record<string,unknown>>{
 const sr=await fetch('/portal/session',{credentials:'same-origin',cache:'no-store'});if(!sr.ok)throw new Rejected('unauthenticated');
 const session=parsePortalSession(await sr.json());
 if(session.identityId!==scope.identityId||session.activeAccess?.id!==scope.accessId||session.activeAccess.companyId!==scope.companyId)throw new Rejected('scope_mismatch');
 const r=await fetch(path,{method:'POST',credentials:'same-origin',cache:'no-store',headers:{'Content-Type':'application/json','X-Vafri-CSRF':session.csrfToken},body:JSON.stringify({...body,expectedScope:scope})});
 const v:unknown=await r.json().catch(()=>null);
 if(!r.ok&&obj(v)&&typeof v.code==='string')throw new Rejected(v.code,v.detail);
 if(!r.ok||!obj(v))throw new Error('unknown_result');
 return v;
}
const money=(v:number,currency:string)=>new Intl.NumberFormat('es-MX',{style:'currency',currency}).format(v);
const day=(d:string)=>d.split('-').reverse().join('/');
const plural=(n:number)=>`${n} factura${n===1?'':'s'}`;

export function ConfirmStamp({scope,onChanged}:{scope:PortalScope;onChanged?:()=>void}){
 const [data,setData]=useState<Workspace|null>(null),[loadError,setLoadError]=useState(''),[reload,setReload]=useState(0);
 const [picked,setPicked]=useState<number[]>([]),[asking,setAsking]=useState(false),[progress,setProgress]=useState(''),[error,setError]=useState(''),[notice,setNotice]=useState('');
 const [uncertain,setUncertain]=useState<{operationId:string;documentIds:number[]}|null>(null);
 const lock=useRef(false),live=useRef(true);
 useEffect(()=>{live.current=true;return()=>{live.current=false;};},[]);
 useEffect(()=>{let current=true;
  fetch('/billing-inventory/confirmations',{credentials:'same-origin',cache:'no-store'}).then(async r=>{if(!r.ok)throw new Error(r.status===403?MESSAGES.forbidden:'No se pudieron consultar las facturas por timbrar.');return parseConfirmations(await r.json(),scope);})
   .then(w=>{if(current){setData(w);setLoadError('');setPicked(p=>p.filter(id=>w.drafts.some(d=>d.id===id&&!d.problems.length)));}})
   .catch(e=>{if(current){setData(null);setLoadError(e instanceof Error?e.message:'No se pudieron consultar las facturas por timbrar.');}});
  return()=>{current=false;};},[scope,reload]);
 const busy=!!progress;
 async function stampAll(ids:number[]){
  const failed:number[]=[];let done=0;
  for(const [n,id] of ids.entries()){
   setProgress(`Timbrando ${n+1} de ${ids.length}…`);
   try{const v=await post('/billing-inventory/confirmations/stamp',scope,{documentId:id});if(v.code==='ok')done++;else failed.push(id);}
   catch(e){
    if(e instanceof Rejected&&e.code==='stamp_busy'){failed.push(id);continue;}
    // Unknown result or no access: stop. The refreshed list says what is stamped; retrying never stamps twice.
    setError(e instanceof Rejected?e.message:'Se perdió la conexión mientras se timbraba. La lista muestra cuáles faltan; volver a timbrar no las duplica.');break;
   }
   if(!live.current)return;
  }
  if(done)setNotice(`${plural(done)} timbrada${done===1?'':'s'}.`);
  if(failed.length)setError(`${plural(failed.length)} sin timbrar. Revisa el motivo en «Confirmadas sin timbrar» y reintenta.`);
 }
 async function run(action:()=>Promise<void>){
  if(lock.current)return;lock.current=true;setError('');setNotice('');setAsking(false);setProgress('Procesando…');
  try{await action();}finally{lock.current=false;if(live.current){setProgress('');setReload(n=>n+1);onChanged?.();}}
 }
 const confirm=(command:{operationId:string;documentIds:number[]})=>run(async()=>{
  setProgress(`Confirmando ${plural(command.documentIds.length)}…`);
  try{await post('/billing-inventory/confirmations/confirm',scope,command);}
  catch(e){if(e instanceof Rejected){setUncertain(null);setError(e.message);}else{setUncertain(command);setError('No sabemos si las facturas se confirmaron. Reintenta: no se duplican.');}return;}
  setUncertain(null);setPicked([]);await stampAll(command.documentIds);
 });
 if(loadError)return <p role="alert" className={s.error}>{loadError} <button type="button" onClick={()=>setReload(n=>n+1)}>Reintentar</button></p>;
 if(!data)return <p role="status">Consultando facturas…</p>;
 const ready=data.drafts.filter(d=>!d.problems.length),chosen=ready.filter(d=>picked.includes(d.id)),total=chosen.reduce((n,d)=>n+d.amount,0),blocked=busy||!!uncertain||!data.issuer.ready;
 const line=(d:Row)=><><strong>{d.receiver}</strong><span>{d.kind==='customer'?'Factura a cliente':'Factura interna'} · {d.label} · {day(d.date)}{d.origin?` · ${d.origin}`:''}</span></>;
 return <section className={s.panel} aria-label="Confirmar y timbrar">
  {!data.issuer.ready&&<div role="alert" className={s.warning}><strong>{data.companyName} todavía no puede timbrar</strong><ul>{data.issuer.problems.map(p=><li key={p}>{p}</li>)}</ul><p>Las facturas se quedan en borrador hasta completar estos datos.</p></div>}
  {data.issuer.ready&&data.issuer.testMode&&<p className={s.warning}>El timbrado está en modo de prueba: estas facturas no tienen validez fiscal.</p>}
  {progress&&<p role="status" className={s.progress}>{progress} No cierres esta página.</p>}
  {error&&<p role="alert" className={s.error}>{error}</p>}{notice&&<p role="status" className={s.notice}>{notice}</p>}
  {uncertain&&<button type="button" className={s.primary} disabled={busy} onClick={()=>void confirm(uncertain)}>Reintentar la misma confirmación</button>}

  <h2>Por confirmar ({data.totals.drafts})</h2>
  {data.totals.drafts>data.drafts.length&&<p className={s.muted}>Se muestran las {data.drafts.length} más recientes.</p>}
  {!data.drafts.length&&<p className={s.muted}>No hay facturas de clientes ni internas por confirmar en {data.companyName}.</p>}
  {ready.length>0&&data.issuer.ready&&<button type="button" disabled={blocked} onClick={()=>{setAsking(false);setPicked(chosen.length?[]:ready.slice(0,data.maxConfirm).map(d=>d.id));}}>{chosen.length?'Quitar selección':ready.length>data.maxConfirm?`Elegir las primeras ${data.maxConfirm}`:'Elegir todas las listas'}</button>}
  <ul className={s.list}>{data.drafts.map(d=><li key={d.id}>
   <label className={s.pick}><input type="checkbox" aria-label={`Elegir factura de ${d.receiver}, ${d.origin||d.label}`} checked={picked.includes(d.id)} disabled={blocked||!!d.problems.length||(!picked.includes(d.id)&&picked.length>=data.maxConfirm)}
    onChange={e=>{const on=e.target.checked;setAsking(false);setPicked(p=>on?[...p,d.id]:p.filter(x=>x!==d.id));}}/><span className={s.info}>{line(d)}</span></label>
   <strong className={s.amount}>{money(d.amount,d.currency)}</strong>
   {d.problems.length>0&&<ul className={s.problems} aria-label={`Por corregir en ${d.receiver}`}>{d.problems.map(p=><li key={p}>{p}</li>)}</ul>}</li>)}</ul>
  {chosen.length>0&&!asking&&<button type="button" className={s.primary} disabled={blocked} onClick={()=>setAsking(true)}>Confirmar y timbrar {plural(chosen.length)} · {money(total,chosen[0].currency)}</button>}
  {asking&&chosen.length>0&&<div className={s.ask} role="group" aria-label="Revisar antes de timbrar"><strong>{plural(chosen.length)} por {money(total,chosen[0].currency)}</strong>
   <p>Se les asigna folio y se envían al SAT. Para corregir una factura timbrada hay que cancelarla ante el SAT.</p>
   <div><button type="button" className={s.primary} disabled={blocked} onClick={()=>void confirm({operationId:crypto.randomUUID(),documentIds:chosen.map(d=>d.id)})}>Sí, confirmar y timbrar</button><button type="button" disabled={busy} onClick={()=>setAsking(false)}>Volver</button></div></div>}

  {data.waiting.length>0&&<><h2>Confirmadas sin timbrar ({data.totals.waiting})</h2>
   <ul className={s.list}>{data.waiting.map(d=><li key={d.id}><span className={s.info}>{line(d)}</span><strong className={s.amount}>{money(d.amount,d.currency)}</strong>
    <button type="button" disabled={blocked} aria-label={`Timbrar ${d.label} de ${d.receiver}`} onClick={()=>void run(()=>stampAll([d.id]))}>Timbrar</button>
    {d.cfdiError&&<p className={s.reason}>{d.cfdiError}</p>}</li>)}</ul>
   {data.waiting.length>1&&<button type="button" disabled={blocked} onClick={()=>void run(()=>stampAll(data.waiting.map(d=>d.id)))}>Timbrar las {data.waiting.length}</button>}</>}

  {data.stamped.length>0&&<details><summary>Timbradas ({data.totals.stamped})</summary>{data.totals.stamped>data.stamped.length&&<p className={s.muted}>Se muestran las {data.stamped.length} más recientes.</p>}
   <ul className={s.list}>{data.stamped.map(d=><li key={d.id}><span className={s.info}>{line(d)}{d.uuid&&<span>Folio fiscal: {d.uuid}</span>}</span><strong className={s.amount}>{money(d.amount,d.currency)}</strong></li>)}</ul></details>}
 </section>;
}
