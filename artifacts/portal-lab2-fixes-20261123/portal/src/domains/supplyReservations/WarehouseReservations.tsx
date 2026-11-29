'use client';
// Almacén requests (owner 2026-11-28): Recibidas · En preparación · Terminadas with counters, a separate
// Historial with search, and one screen per request. Lists never reload by themselves (only after an action
// or «Actualizar»), so nothing moves while someone is typing.
import {useEffect,useRef,useState,type ReactNode} from 'react';
import {CARRIERS,type Carrier,parseRequests,parseSummary,ReservationAccessError,STAGE_STATES,type Fraction,type Reservation,type ReservationScope,type Stage,type Summary} from './contract';
import {reservationRequest} from './client';
import type {Command} from './Workspace';
import {queueRowKey,readWarehouseQueue,sortQueue,summarizeWarehouseQueue,type QueueCursors,type WarehouseQueue} from './warehouse-queue';
import {WarehouseDetail,kindLabel} from './WarehouseDetail';
import {qty,when} from './Slip';
import req from './Requests.module.css';
import desk from './Desk.module.css';

type Open={request:Reservation;linkId:number};
type Filters={q:string;from:string;to:string};
const VIEWS:{key:Exclude<Stage,'history'>;label:string}[]=[{key:'received',label:'Recibidas'},{key:'preparing',label:'En preparación'},{key:'done',label:'Terminadas'}];
export const fractionLabel:Record<Fraction['state'],string>={reserved:'Recibida',preparing:'En preparación',confirmed:'Terminada',released:'Liberada sin traslado',cancelled:'Cancelada por el vendedor'};
const stageOf=(state:Fraction['state'])=>(['received','preparing','done'] as const).find(k=>STAGE_STATES[k].includes(state));

type DetailRenderer=(open:Open,onBack:()=>void,onUpdated:(request:Reservation)=>void)=>ReactNode;
export function WarehouseReservations({scope,capabilities=[],command,disabled=false,onDenied,reloadKey,queue,renderDetail}:{
 scope:ReservationScope;capabilities?:string[];command?:Command;disabled?:boolean;onDenied:()=>void;reloadKey:number;
 queue?:WarehouseQueue;renderDetail?:DetailRenderer;
}){
 const [view,setView]=useState<Stage>('received');
 const [summary,setSummary]=useState<Summary|null>(null);
 const [rows,setRows]=useState<Reservation[]>([]),[cursor,setCursor]=useState<number|QueueCursors|null>(null),[loading,setLoading]=useState(true),[error,setError]=useState('');
 const [open,setOpen]=useState<Open|null>(null);
 const [shipping,setShipping]=useState<'all'|'truck'|Carrier|'parcel'>('all');
 const [draft,setDraft]=useState<Filters>({q:'',from:'',to:''}),[filters,setFilters]=useState<Filters>({q:'',from:'',to:''});
 const live=useRef(scope);live.current=scope;const scopeKey=JSON.stringify({...scope,expiresAt:0});
 const generation=useRef(0);
 const liveQueue=useRef(queue);liveQueue.current=queue;
 const queueKey=queue?.scopes.map(s=>s.companyId).join(',')??'';

 const query=(stage:Stage,after=0)=>{const p=new URLSearchParams({stage,limit:'30'});if(after)p.set('after',String(after));if(stage==='history'){if(filters.q.trim())p.set('q',filters.q.trim());if(filters.from)p.set('from',filters.from);if(filters.to)p.set('to',filters.to);}return 'warehouse/requests?'+p.toString();};
 useEffect(()=>{
  const g=++generation.current;const abort=new AbortController();setLoading(true);setError('');
  const currentQueue=liveQueue.current;
  if(currentQueue){setRows([]);setCursor(null);setSummary(null);}
  void Promise.all([
   (currentQueue?summarizeWarehouseQueue(currentQueue,abort.signal):
    reservationRequest(live.current,'warehouse/summary',undefined,abort.signal).then(v=>parseSummary(v,live.current))).catch(e=>{if(e instanceof ReservationAccessError)throw e;return null;}),
   currentQueue?readWarehouseQueue(currentQueue,view,query(view),undefined,abort.signal):
    reservationRequest(live.current,query(view),undefined,abort.signal).then(v=>parseRequests(v,live.current)),
  ]).then(([s,page])=>{if(g!==generation.current)return;setSummary(s);setRows(page.items);setCursor(page.nextCursor);
   // Keep the open screen on the server's latest version of that request.
   setOpen(o=>{if(!o)return o;const fresh=page.items.find(r=>r.requestId===o.request.requestId&&r.fractions.some(f=>f.linkId===o.linkId));return fresh&&fresh.revision>o.request.revision?{...o,request:fresh}:o;});
  }).catch(e=>{if(g!==generation.current||abort.signal.aborted)return;if(e instanceof ReservationAccessError)onDenied();else setError(e instanceof Error?e.message:'No se pudieron consultar las solicitudes.');})
   .finally(()=>{if(g===generation.current)setLoading(false);});
  return()=>abort.abort();
  // eslint-disable-next-line react-hooks/exhaustive-deps
 },[view,filters,reloadKey,scopeKey,queueKey]);

 async function more(){if(cursor===null||loading)return;const g=generation.current;setLoading(true);
  try{const page=queue?await readWarehouseQueue(queue,view,query(view),typeof cursor==='number'?undefined:cursor):
   parseRequests(await reservationRequest(live.current,query(view,typeof cursor==='number'?cursor:0)),live.current);
   if(g!==generation.current)return;
   setRows(old=>queue?sortQueue([...new Map([...old,...page.items].map(r=>[queueRowKey(r),r])).values()],view):
    [...old,...page.items.filter(x=>!old.some(y=>y.requestId===x.requestId))]);
   setCursor(page.nextCursor);}
  catch(e){if(e instanceof ReservationAccessError)onDenied();else setError('No se pudo consultar la siguiente página.');}finally{if(g===generation.current)setLoading(false);}}

 // The phone's back button closes the request screen instead of leaving the page.
 useEffect(()=>{const pop=()=>setOpen(null);window.addEventListener('popstate',pop);return()=>window.removeEventListener('popstate',pop);},[]);
 function show(o:Open){setOpen(o);try{window.history.pushState({almacenSolicitud:o.request.requestId},'');window.scrollTo(0,0);}catch{/* ignore */}}
 function back(){try{if(window.history.state?.almacenSolicitud){window.history.back();return;}}catch{/* ignore */}setOpen(null);}

 if(open){
  const updated=(r:Reservation)=>{setOpen({request:r,linkId:open.linkId});const f=r.fractions.find(x=>x.linkId===open.linkId);const next=f&&stageOf(f.state);if(next&&view!=='history')setView(next);};
  if(renderDetail)return renderDetail(open,back,updated);
  const fraction=open.request.fractions.find(f=>f.linkId===open.linkId);
  if(fraction&&command)return <WarehouseDetail key={`${open.request.requestId}:${open.linkId}`} scope={scope} request={open.request} fraction={fraction} capabilities={capabilities} command={command} disabled={disabled} onBack={back} onDenied={onDenied} onUpdated={updated}/>;
 }

 const kind=(r:Reservation)=>r.fulfillment!=='parcel'?'truck':(r.carrier??'parcel');
 const cards=rows.flatMap(r=>r.fractions.filter(f=>STAGE_STATES[view].includes(f.state)).map(f=>({r,f}))).filter(({r})=>shipping==='all'||kind(r)===shipping);
 const counts=(k:string)=>rows.filter(r=>kind(r)===k).length;
 const multiWarehouse=new Set(rows.flatMap(r=>r.fractions.map(f=>f.physicalWarehouseId))).size>1;
 const filtered=!!(filters.q||filters.from||filters.to);

 return <section className={desk.desk} aria-label="Solicitudes de tus bodegas">
  <div className={desk.views} role="tablist" aria-label="Vista de solicitudes">
   {VIEWS.map(v=>{const n=summary?summary[v.key]:null;return <button key={v.key} type="button" role="tab" aria-selected={view===v.key} className={desk.view} onClick={()=>{setView(v.key);setShipping('all');}}>
    <span className={desk.viewCount} data-zero={n===0||undefined}>{n===null?'–':n}</span><span className={desk.viewLabel}>{v.label}</span></button>;})}
  </div>
  <div className={desk.toolbar}>
   <p className={req.note}>{view==='received'?'Toca una solicitud para abrirla y comenzar su preparación.':view==='preparing'?'Abre la solicitud, marca cada producto «Listo» y termina.':view==='done'?`Terminadas en los últimos ${summary?.doneDays??7} días. Las anteriores están en Historial.`:'Busca por folio, vendedor o ruta, y por fecha de la solicitud.'}</p>
   {view==='history'?<button type="button" className={req.quiet} onClick={()=>setView('received')}>← Solicitudes</button>:<button type="button" className={desk.historyLink} onClick={()=>setView('history')}>Historial</button>}
  </div>
  {view==='history'&&<form className={desk.search} role="search" onSubmit={e=>{e.preventDefault();setFilters({...draft});}}>
   <label className={req.field}>Folio, vendedor o ruta<input type="search" value={draft.q} maxLength={100} placeholder="SOL-00012, nombre o ruta" onChange={e=>setDraft(d=>({...d,q:e.target.value}))}/></label>
   <div className={desk.dates}><label className={req.field}>Desde<input type="date" value={draft.from} max={draft.to||undefined} onChange={e=>setDraft(d=>({...d,from:e.target.value}))}/></label>
   <label className={req.field}>Hasta<input type="date" value={draft.to} min={draft.from||undefined} onChange={e=>setDraft(d=>({...d,to:e.target.value}))}/></label></div>
   <div className={desk.searchActions}><button type="submit" className={req.submit}>Buscar</button>{filtered&&<button type="button" className={req.quiet} onClick={()=>{const empty={q:'',from:'',to:''};setDraft(empty);setFilters(empty);}}>Limpiar</button>}</div>
  </form>}
  {rows.some(r=>r.fulfillment==='parcel')&&<label className={`${req.field} ${desk.shipping}`}>Envío<select value={shipping} onChange={e=>setShipping(e.target.value as typeof shipping)}>
   <option value="all">Todas ({rows.length})</option><option value="truck">Camioneta ({counts('truck')})</option>
   {(Object.keys(CARRIERS) as Carrier[]).map(k=><option key={k} value={k}>{CARRIERS[k]} ({counts(k)})</option>)}
   {counts('parcel')>0&&<option value="parcel">Paquetería sin elegir ({counts('parcel')})</option>}</select></label>}
  {error&&<p role="alert" className={req.error}>{error}</p>}
  {loading&&!cards.length?<p role="status" className={req.note}>Consultando solicitudes…</p>:!cards.length?<p className={req.empty}>{emptyText(view,rows.length>0&&shipping!=='all',filtered)}</p>:
  <ul className={desk.cards}>{cards.map(({r,f})=><li key={`${r.requestId}:${f.linkId}`}><RequestCard request={r} fraction={f} showWarehouse={multiWarehouse} onOpen={()=>show({request:r,linkId:f.linkId})}/></li>)}</ul>}
  {cursor!==null&&<button type="button" className={req.quiet} disabled={loading} onClick={()=>void more()}>{loading?'Consultando…':'Ver más'}</button>}
 </section>;
}

function emptyText(view:Stage,byShipping:boolean,filtered:boolean){
 if(byShipping)return 'No hay solicitudes con ese envío.';
 return {received:'No hay solicitudes nuevas. Aparecen aquí en cuanto un vendedor envía una a tus bodegas.',preparing:'No hay solicitudes en preparación.',done:'No hay solicitudes terminadas en los últimos días.',history:filtered?'Ninguna solicitud coincide con la búsqueda.':'Aún no hay solicitudes.'}[view];
}

export function RequestCard({request:r,fraction:f,showWarehouse,onOpen}:{request:Reservation;fraction:Fraction;showWarehouse:boolean;onOpen:()=>void}){
 const lines=f.finalLines??f.draftLines;
 const pieces=lines.reduce((n,l)=>n+l.quantity,0);
 const short=(f.state==='reserved'||f.state==='preparing')&&!!f.availability&&f.originalLines.some(l=>(f.availability?.[String(l.productId)]??Infinity)<l.quantity);
 const ended=f.state==='confirmed'||f.state==='released';
 return <button type="button" className={desk.card} data-state={f.state} onClick={onOpen}>
  <span className={desk.cardTop}><strong className={desk.cardFolio}>{r.folio??'Folio en proceso'}</strong><span className={desk.badge} data-state={f.state}>{fractionLabel[f.state]}</span></span>
  <span className={desk.cardWho}>{r.sellerName||'Vendedor'} · {r.routeName}</span>
  <span className={desk.cardMeta}>{kindLabel(r)}{showWarehouse?` · ${f.physicalWarehouseName}`:''}</span>
  <span className={desk.cardFoot}><span>{lines.length} {lines.length===1?'producto':'productos'} · {qty(pieces)} en total</span>{short&&<span className={desk.short}>Faltante</span>}<span className={desk.cardWhen}>{ended?'Terminada ':''}{when(ended?f.updatedAt??r.createdAt:r.createdAt)}</span></span>
 </button>;
}
