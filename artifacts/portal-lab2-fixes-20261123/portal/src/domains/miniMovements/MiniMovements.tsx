'use client';
import {useEffect,useState} from 'react';
import {fetchMovements,MovementError,type MovementFilters} from './client';
import {TYPES,type MovementPage,type MovementRow,type MovementScope,type MovementType} from './contract';
import s from './MiniMovements.module.css';
import {unitLabel} from '@/lib/pieces';
const labels:Record<MovementType,string>={entry:'Entrada',exit:'Salida',transfer:'Traslado',return:'Devolución',adjustment:'Ajuste',reservation:'Reserva',release:'Liberación de reserva',supply_event:'Evento de surtido'};
type Props={scope:MovementScope;routeId?:string;locationId?:string};
export function MiniMovements(props:Props){return <Browser key={JSON.stringify([props.scope.identityId,props.scope.accessId,props.scope.role,props.routeId,props.locationId])} {...props}/>;}
function Browser({scope,routeId,locationId}:Props){
 const [route,setRoute]=useState(routeId??''),[type,setType]=useState<MovementType|'all'>('all'),[from,setFrom]=useState(''),[to,setTo]=useState('');
 const [catalog,setCatalog]=useState<MovementPage|null>(null);
 const filters:MovementFilters={routeId:route||undefined,locationId,type,from:from||undefined,to:to||undefined};
 const filterKey=JSON.stringify(filters);
 return <section className={s.page} aria-label="Movimientos de camioneta">
  <h2>Movimientos de camioneta</h2><p>Del más reciente al más antiguo. Fechas y horas de Ciudad de México.</p>
  <div className={s.filters}>
   {!routeId&&<label>Ruta<select value={route} onChange={e=>setRoute(e.target.value)}><option value="">Todas las rutas autorizadas</option>{catalog?.routes.map(r=><option key={r.id} value={r.id}>{r.name}</option>)}</select></label>}
   <label>Tipo<select value={type} onChange={e=>setType(e.target.value as MovementType|'all')}><option value="all">Todos</option>{TYPES.map(t=><option key={t} value={t}>{labels[t]}</option>)}</select></label>
   <label>Desde (hora CDMX)<input type="date" value={from} max={to||undefined} onChange={e=>setFrom(e.target.value)}/></label>
   <label>Hasta (hora CDMX)<input type="date" value={to} min={from||undefined} onChange={e=>setTo(e.target.value)}/></label>
  </div>
  <History key={filterKey} scope={scope} filters={filters} onPage={setCatalog}/>
 </section>;
}
function History({scope,filters,onPage}:{scope:MovementScope;filters:MovementFilters;onPage:(page:MovementPage)=>void}){
 const [cursor,setCursor]=useState<string|undefined>(),[revision,setRevision]=useState(0);
 const [state,setState]=useState<{rows:MovementRow[];page:MovementPage|null;resolved:string;error:number|null}>({rows:[],page:null,resolved:'',error:null});
 const requestKey=JSON.stringify([cursor,revision]);
 const filterKey=JSON.stringify(filters);const scopeKey=JSON.stringify(scope);
 useEffect(()=>{
  const abort=new AbortController();let active=true;
  const requestFilters:MovementFilters=JSON.parse(filterKey);const requestScope:MovementScope=JSON.parse(scopeKey);
  fetchMovements(requestScope,{...requestFilters,cursor},abort.signal).then(page=>{if(!active)return;
   setState(previous=>{if(cursor&&previous.page?.scope.key!==page.scope.key)return {rows:[],page:null,resolved:requestKey,error:409};const rows=cursor?[...previous.rows]:[],seen=new Set(rows.map(r=>r.eventId));for(const row of page.rows){if(!seen.has(row.eventId)){rows.push(row);seen.add(row.eventId);}}
    return {rows,page,resolved:requestKey,error:null};});onPage(page);
  }).catch(error=>{if(!active)return;const status=error instanceof MovementError?error.status:0;
   // A rejected or unvalidated response never leaves old authorized facts visible.
   setState({rows:[],page:null,resolved:requestKey,error:status});
  });
  return()=>{active=false;abort.abort();};
 },[cursor,revision,requestKey,filterKey,scopeKey,onPage]);
 const busy=state.resolved!==requestKey;
 const restart=()=>{setCursor(undefined);setRevision(n=>n+1);};
 return <>
  {state.error!==null&&<div role="alert" className={s.error}>{state.error===409?'El historial cambió durante la consulta. Reinicia para ver los datos actualizados.':[401,403].includes(state.error)?'Tu sesión o acceso ya no permite consultar estos movimientos. Vuelve a ingresar.':'No fue posible consultar los movimientos.'}{![401,403].includes(state.error)&&<button type="button" onClick={restart} disabled={busy}>Reiniciar consulta</button>}</div>}
  {busy&&<p role="status">Consultando movimientos…</p>}
  {state.page&&<>
   <p className={s.coverage}>Historial registrado y autorizado; puede haber acciones no registradas. No incluye consignación ni eventos financieros. Las reservas no modifican existencias físicas. El responsable puede no estar registrado.</p>
   {!state.rows.length&&!busy&&<p>{state.page.nextCursor?'No hay coincidencias en esta página; la consulta puede continuar.':'Sin movimientos para estos filtros.'}</p>}
   <ol className={s.rows}>{state.rows.map(row=><li key={row.eventId}>
    <div className={s.top}><strong>{row.stockEffect==='none'?'Sin movimiento físico':'Movimiento físico'} · {labels[row.type]}</strong><time dateTime={row.occurredAt}>{new Date(row.occurredAt).toLocaleString('es-MX',{timeZone:'America/Mexico_City'})} CDMX</time></div>
    {row.product&&<p data-testid="movement-product">{row.product.name}</p>}
    {row.quantity!==null&&<p>{row.quantity.toLocaleString('es-MX')} {unitLabel(row.uom?.name)}</p>}
    {(row.from||row.to)&&<p>{row.from?.name??'Origen no registrado'} → {row.to?.name??'Destino no registrado'}</p>}
    <p>Responsable: {row.actor?.name??'no registrado'}</p>
    {(row.references.pickingName||row.references.folio)&&<p>Referencia: {row.references.pickingName||row.references.folio}</p>}
   </li>)}</ol>
   {state.page.nextCursor&&<button type="button" disabled={busy} onClick={()=>setCursor(state.page!.nextCursor!)}>{state.rows.length?'Ver más movimientos':'Continuar consulta'}</button>}
  </>}
 </>;
}
