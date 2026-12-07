'use client';
import {useContext,useEffect,useRef,useState} from 'react';
import {PortalScopeContext} from '@/auth/PortalGuard';
import {MESSAGES,errorMessage,localDate,params,quantity,money,validMovements,type Movements,type MovementRow,type Query} from './contract';
import type {PortalScope} from '@/auth/portal-api';
import {RecordForm} from './RecordForm';
import s from './WarehouseMovements.module.css';
import {unitLabel} from '@/lib/pieces';

/**
 * «Entradas y salidas de almacén» for Gerencia and Subgerencia: read-only. One company per call
 * (the company tab of the shell; the request carries X-Vafri-Company). No auto-refresh: data is
 * fetched when the page opens, when the company changes and when the person presses «Consultar».
 */
const today=()=>new Date().toLocaleDateString('en-CA',{timeZone:'America/Mexico_City'});
const SENSE={in:'Entrada',out:'Salida',transfer:'Traspaso'} as const;
class ApiError extends Error{constructor(message:string,public status=0){super(message);}}
async function get(path:string,scope:PortalScope,signal:AbortSignal){
 const r=await fetch(path,{credentials:'same-origin',cache:'no-store',signal:AbortSignal.any([signal,AbortSignal.timeout(30000)]),
  headers:{'X-Vafri-Company':scope.companyId,'X-Vafri-Identity':scope.identityId,'X-Vafri-Access':scope.accessId}});
 if(!r.ok){const v:unknown=await r.json().catch(()=>null);const code=v&&typeof v==='object'&&'code' in v?String((v as {code:unknown}).code):'';
  throw new ApiError(errorMessage(code,r.status===401||r.status===403?MESSAGES.forbidden:'No fue posible consultar Odoo. Intenta nuevamente.'),r.status);}
 return r;
}
function Detail({r}:{r:MovementRow}){
 const bits=[r.reference,r.folio,r.route&&`Ruta ${r.route}`,r.seller&&`Vendedor: ${r.seller}`,r.actor&&`Autorizó: ${r.actor}`].filter(Boolean);
 return <>{bits.length>0&&<span>{bits.join(' · ')}</span>}{r.reason&&<span>Motivo: {r.reason}</span>}</>;
}
export function WarehouseMovements(){
 const scope=useContext(PortalScopeContext);
 return scope?<ScopedMovements key={JSON.stringify([scope.identityId,scope.accessId,scope.companyId])} scope={scope}/>:null;
}
function ScopedMovements({scope}:{scope:PortalScope}){
 const [form,setForm]=useState<Query>(()=>({start:today().slice(0,8)+'01',end:today(),place:'',type:'',routeId:'',q:'',folio:''}));
 const [query,setQuery]=useState<{q:Query;n:number}>({q:form,n:0});
 const [data,setData]=useState<Movements|null>(null),[rows,setRows]=useState<MovementRow[]>([]);
 const [error,setError]=useState(''),[busy,setBusy]=useState(true),[more,setMore]=useState(false),[downloading,setDownloading]=useState(false);
 const [confirmation,setConfirmation]=useState('');
 const live=useRef(0);
 const active=useRef<AbortController|null>(null);
 useEffect(()=>{
  const id=++live.current,controller=new AbortController();active.current=controller;
  // eslint-disable-next-line react-hooks/set-state-in-effect
  setData(null);setRows([]);setError('');setBusy(true);setMore(false);setDownloading(false);
  get('/portal/warehouse-movements?'+params(query.q),scope,controller.signal).then(r=>r.json()).then((v:unknown)=>{
   if(id!==live.current||controller.signal.aborted)return;
   if(!validMovements(v,scope))throw new ApiError('No se pudo validar el alcance de la consulta. Regresa al acceso único.');
   setData(v);setRows(v.rows);
  }).catch(e=>{if(id===live.current&&!controller.signal.aborted)setError(e instanceof Error?e.message:String(e));})
    .finally(()=>{if(id===live.current&&!controller.signal.aborted)setBusy(false);});
  return()=>{controller.abort();};
 },[scope,query]);
 async function next(){
  const controller=active.current;
  if(!data||data.nextOffset===null||more||!controller||controller.signal.aborted)return;
  setMore(true);const id=live.current;
  try{const v:unknown=await (await get('/portal/warehouse-movements?'+params(query.q,{offset:String(data.nextOffset)}),scope,controller.signal)).json();
   if(id!==live.current||controller.signal.aborted)return;
   if(!validMovements(v,scope)||v.offset!==data.nextOffset)throw new ApiError('No se pudo validar el alcance de la consulta.');
   setRows(x=>{const seen=new Set(x.map(r=>r.id));return [...x,...v.rows.filter(r=>!seen.has(r.id))];});setData(v);}
  catch(e){if(id===live.current&&!controller.signal.aborted){
   if(e instanceof ApiError&&[401,403].includes(e.status)){setData(null);setRows([]);}
   setError(e instanceof Error?e.message:String(e));
  }}finally{if(id===live.current&&!controller.signal.aborted)setMore(false);}
 }
 async function download(){
  const controller=active.current;
  if(downloading||!controller||controller.signal.aborted)return;
  const id=live.current;setDownloading(true);setError('');
  try{const r=await get('/portal/warehouse-movements?'+params(query.q,{format:'csv'}),scope,controller.signal);
   if(!r.headers.get('Content-Type')?.toLowerCase().startsWith('text/csv'))throw new ApiError('La respuesta no es un archivo CSV válido.');
   const blob=await r.blob();
   if(id!==live.current||controller.signal.aborted)return;
   const url=URL.createObjectURL(blob);try{const a=document.createElement('a');a.href=url;a.download='entradas-salidas.csv';document.body.appendChild(a);a.click();a.remove();}finally{URL.revokeObjectURL(url);}
  }catch(e){if(id===live.current&&!controller.signal.aborted){
   if(e instanceof ApiError&&[401,403].includes(e.status)){setData(null);setRows([]);}
   setError(e instanceof Error?e.message:String(e));
  }}finally{if(id===live.current&&!controller.signal.aborted)setDownloading(false);}
 }
 const set=(k:keyof Query)=>(e:{target:{value:string}})=>setForm(f=>({...f,[k]:e.target.value}));
 const place=data?.places.find(p=>p.id===query.q.place);
 return <main className={s.page}>
  <p className={s.eyebrow}>Almacén{data?` · ${data.companyName}`:''}</p>
  <h1>Entradas y salidas</h1>
  <p className={s.notice}>Consulta compras recibidas, surtido a minialmacenes, devoluciones, ajustes y entregas. Las opciones de registro aparecen sólo para las bodegas autorizadas.</p>
  {confirmation&&<p role="status">{confirmation}</p>}
  <RecordForm scope={scope} currency={data?.currency??'MXN'} canRecord={data?.canRecord??false} warehouses={data?.recordWarehouses??[]} onDone={message=>{setConfirmation(message);setQuery(q=>({...q,n:q.n+1}));}}/>
  <form className={s.filters} onSubmit={e=>{e.preventDefault();setQuery(q=>({q:form,n:q.n+1}));}}>
   <label>Desde<input type="date" required value={form.start} max={form.end} onChange={set('start')}/></label>
   <label>Hasta<input type="date" required value={form.end} min={form.start} onChange={set('end')}/></label>
   <label>Almacén<select value={form.place} onChange={set('place')}><option value="">Todos</option>{data?.places.map(p=><option key={p.id} value={p.id}>{p.label}</option>)}</select></label>
   <label>Tipo<select value={form.type} onChange={set('type')}><option value="">Todos</option>{data?.types.map(t=><option key={t.id} value={t.id}>{t.label}</option>)}</select></label>
   <label>Ruta<select value={form.routeId} onChange={set('routeId')}><option value="">Todas</option>{data?.routes.map(r=><option key={r.id} value={r.id}>{r.code}</option>)}</select></label>
   <label>Producto<input type="search" placeholder="SKU o nombre" value={form.q} maxLength={120} onChange={set('q')}/></label>
   <label>Folio SOL<input type="search" placeholder="SOL-00012" value={form.folio} maxLength={13} onChange={set('folio')}/></label>
   <div className={s.actions}><button disabled={busy}>Consultar</button>
    <button type="button" className={s.secondary} disabled={busy||downloading||!data||!data.totals.count} onClick={()=>void download()}>{downloading?'Preparando…':'Descargar Excel (CSV)'}</button></div>
  </form>
  {busy&&<p role="status">Consultando Odoo…</p>}
  {error&&<p role="alert" className={s.error}>{error}</p>}
  {data&&<>
   <p className={s.meta}>{data.companyName} · {localDate(data.filters.start)} — {localDate(data.filters.end)}{place?` · ${place.label}`:''}</p>
   <dl className={s.summary} aria-label="Totales del periodo">
    <div><dt>Entradas</dt><dd>{quantity(data.totals.in)}</dd><span>{money(data.totals.valueIn,data.currency)}</span></div>
    <div><dt>Salidas</dt><dd>{quantity(data.totals.out)}</dd><span>{money(data.totals.valueOut,data.currency)}</span></div>
    <div><dt>{place?'Entre ubicaciones':'Traspasos entre tus almacenes'}</dt><dd>{quantity(data.totals.transfer)}</dd><span>{money(data.totals.valueTransfer,data.currency)}</span></div>
    <div><dt>Movimientos</dt><dd>{data.totals.count}</dd></div>
   </dl>
   {data.totals.byType.length>0&&<div className={s.tableWrap} tabIndex={0} role="region" aria-label="Totales por tipo"><table><caption>Totales por tipo (unidades)</caption>
    <thead><tr><th scope="col">Tipo</th><th scope="col">Movimientos</th><th scope="col">Entradas</th><th scope="col">Salidas</th><th scope="col">Traspasos</th></tr></thead>
    <tbody>{data.totals.byType.map(t=><tr key={t.type}><th scope="row">{t.label}</th><td>{t.count}</td><td>{quantity(t.in)}</td><td>{quantity(t.out)}</td><td>{quantity(t.transfer)}</td></tr>)}</tbody></table></div>}
   {!rows.length?<p className={s.empty}>Sin movimientos para estos filtros.</p>:<>
    <div className={`${s.tableWrap} ${s.desktop}`} tabIndex={0} role="region" aria-label="Movimientos"><table><caption>Movimientos · {data.companyName}</caption>
     <thead><tr><th scope="col">Fecha</th><th scope="col">Tipo</th><th scope="col">Producto</th><th scope="col">Cantidad</th><th scope="col">Costo unitario</th><th scope="col">Valor</th><th scope="col">Origen → destino</th><th scope="col">Detalle</th></tr></thead>
     <tbody>{rows.map(r=><tr key={r.id}><td>{localDate(r.date)}</td><td><b className={s[r.direction]}>{SENSE[r.direction]}</b><span>{r.typeLabel}</span></td>
      <td>{r.name}</td><td className={s.num}>{quantity(r.quantity)} <span>{unitLabel(r.uom)}</span></td><td className={s.num}>{money(r.unitCost,data.currency)}</td><td className={s.num}>{money(r.value,data.currency)}</td><td>{r.from} → {r.to}</td><td><Detail r={r}/></td></tr>)}</tbody></table></div>
    <ul className={s.cards} aria-label="Movimientos">{rows.map(r=><li key={r.id}>
     <div className={s.cardHead}><b className={s[r.direction]}>{SENSE[r.direction]}</b><span>{r.typeLabel}</span><time>{localDate(r.date)}</time></div>
     <strong>{r.name}</strong><p className={s.qty}>{quantity(r.quantity)} {unitLabel(r.uom)}</p><p>Costo unitario: {money(r.unitCost,data.currency)} · Valor: {money(r.value,data.currency)}</p><p>{r.from} → {r.to}</p><p className={s.small}><Detail r={r}/></p></li>)}</ul>
    {data.nextOffset!==null&&<button type="button" className={s.more} disabled={more} onClick={()=>void next()}>{more?'Cargando…':`Ver más (${rows.length} de ${data.totals.count})`}</button>}
   </>}
  </>}
 </main>;
}
