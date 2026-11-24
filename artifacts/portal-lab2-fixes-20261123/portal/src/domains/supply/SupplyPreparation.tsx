'use client';
import {useCallback,useEffect,useRef,useState} from 'react';
import type {PortalSession} from '@/auth/portal-api';
import {request,SupplyAccessError} from './client';
import {parsePreparationStatus,formatSupplyQuantity,sliceKey,type PreparationItem} from './preparation-status';
import styles from './Supply.module.css';
const labels={pending:'Pendiente de preparación',partial:'Preparación parcial',prepared:'Preparación terminada'};
const noop=()=>{};
export function SupplyPreparation({session,onAccessDenied=noop}:{session:PortalSession;onAccessDenied?:()=>void}){
 const current=useRef(session);
 useEffect(()=>{current.current=session;},[session]);
 const access=session.activeAccess;
 const scopeKey=JSON.stringify([session.identityId,access?.id,access?.role,access?.assignmentId,access?.companyIds?.slice().sort(),session.csrfToken]);
 const [items,setItems]=useState<PreparationItem[]>([]);
 const [cursor,setCursor]=useState<number|null>(null);
 const [state,setState]=useState<'loading'|'ready'|'error'|'unavailable'>('loading');
 const [busy,setBusy]=useState(false);
 const flight=useRef<{controller:AbortController;timer:ReturnType<typeof setTimeout>}|null>(null);
 const rows=useRef<PreparationItem[]>([]);
 const read=useCallback(async(after=0)=>{
  if(flight.current)return;
  const controller=new AbortController();
  const active={controller,timer:setTimeout(()=>{
   if(flight.current!==active)return;
   flight.current=null;controller.abort();rows.current=[];setItems([]);setCursor(null);setState('error');setBusy(false);
  },20000)};
  flight.current=active;setBusy(true);
  if(after===0){rows.current=[];setItems([]);setCursor(null);setState('loading');}
  try{
   const session=current.current;
   const value=await request(session,`preparation-status?after=${after}&limit=50`,undefined,controller.signal);
   if(flight.current!==active)return;
   const access=session.activeAccess;
   if(access?.role!=='supply')throw new SupplyAccessError();
   const page=parsePreparationStatus(value,{identityId:Number(session.identityId),assignmentId:access.assignmentId,companyIds:access.companyIds.map(Number)},after);
   const oldIds=new Set(rows.current.map(item=>item.requestId.toLowerCase()));
   if(after&&page.items.some(item=>oldIds.has(item.requestId.toLowerCase())))throw Error('tracking_invalid');
   rows.current=after?[...rows.current,...page.items]:page.items;
   setItems(rows.current);setCursor(page.nextCursor);setState('ready');
  }catch(error){
   if(flight.current!==active)return;
   rows.current=[];setItems([]);setCursor(null);
   setState(error instanceof Error&&error.message==='tracking_unavailable'?'unavailable':'error');
   if(error instanceof SupplyAccessError)onAccessDenied();
  }finally{
   clearTimeout(active.timer);
   if(flight.current===active){flight.current=null;setBusy(false);}
  }
 },[onAccessDenied]);
 useEffect(()=>{
  // A changed access must clear the previous scope before its network read completes.
  // eslint-disable-next-line react-hooks/set-state-in-effect
  void read();
  return()=>{const active=flight.current;flight.current=null;if(active){clearTimeout(active.timer);active.controller.abort();}};
 },[read,scopeKey]);
 return <section className={styles.panel} aria-label="Preparación de Almacén">
  <h2>Preparación de Almacén</h2>
  <p>Consulta cada folio y sus cargas por separado. Preparada no significa aceptada; cada carga requiere aceptación explícita en el flujo de recepción.</p>
  <button disabled={busy} onClick={()=>void read()}>Actualizar preparación</button>
  {state==='loading'&&<p role="status">Consultando preparación…</p>}
  {state==='unavailable'&&<p role="alert">El seguimiento de preparación no está disponible en este servidor.</p>}
  {state==='error'&&<p role="alert">No se pudo verificar la preparación. Actualiza para volver a consultar.</p>}
  {state==='ready'&&!items.length&&<p>Aún no hay preparación registrada.</p>}
  {items.map(item=><article key={item.requestId}>
   <h3>{labels[item.state]}</h3><p className={styles.folio}>{item.requestId}</p>
   {item.slices.map(slice=><section key={sliceKey(slice)}>
    <h4>Empresa #{slice.companyId} · Almacén #{slice.warehouseId} · Bodega #{slice.physicalWarehouseId}</h4>
    <p>{slice.terminal?'Fracción terminada':'Pendiente de preparación'}</p>
    {slice.preparedAt&&<p>Preparada: <time>{slice.preparedAt}</time></p>}
    {slice.loadId?<p>Carga preparada: <strong>{slice.loadId}</strong></p>:slice.terminal?<p>Sin carga generada: preparación en cero.</p>:null}
    <ul className={styles.requestLines}>{slice.lines.map(line=><li key={line.productId}>
     <strong>Producto #{line.productId} · Unidad #{line.uomId}</strong>
     <dl className={styles.quantityGrid}>
      <div><dt>Solicitado</dt><dd>{formatSupplyQuantity(line.requested)}</dd></div>
      <div><dt>Preparado</dt><dd>{line.prepared===null?'Por confirmar':formatSupplyQuantity(line.prepared)}</dd></div>
      <div><dt>Faltante</dt><dd>{line.missing===null?'Por confirmar':formatSupplyQuantity(line.missing)}</dd></div>
     </dl>{line.reason&&<p className={styles.shortageNote}>Motivo: {line.reason}</p>}
    </li>)}</ul>
   </section>)}
  </article>)}
  {state==='ready'&&cursor!==null&&<button disabled={busy} onClick={()=>void read(cursor)}>Ver más preparaciones</button>}
  <p className={styles.help}>Los faltantes no crean pedidos pendientes automáticos: si aún los necesitas, envía otra solicitud. Este historial identifica productos, unidades y bodegas por su ID original.</p>
 </section>;
}
