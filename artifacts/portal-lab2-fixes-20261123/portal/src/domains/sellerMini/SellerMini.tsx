"use client";
import {useEffect,useRef,useState} from 'react';
import Link from 'next/link';
import {useInShell} from '@/ui/shell-context';
import {usePortalSession} from '@/auth/use-portal-session';
import {sellerMiniScope,SellerMiniAccessError,type SellerMiniScope} from './session';
import {loadSellerMini} from './client';
import type {SellerMiniResult} from './contract';
import styles from './SellerMini.module.css';
import {MiniMovements} from '../miniMovements/MiniMovements';
import {MiniSummary} from './MiniSummary';
import {productName} from '../productName';
import {SessionExpiryNotice,useSessionKeeper} from '@/auth/session-keeper';
import {unitLabel} from '@/lib/pieces';

export function SellerMini(){
 const {api,session,setSession,loading,error}=usePortalSession();
 const keeper=useSessionKeeper(api,session,setSession);
 if(loading)return <main className={styles.page}><p role="status">Verificando acceso…</p></main>;
 let scope:SellerMiniScope|null=null;
 try{if(session)scope=sellerMiniScope(session);}catch{/* Fail closed on a stale or unavailable assignment. */}
 const expired=!!session&&Date.parse(session.expiresAt)<=Date.now();
 if(!scope||!session)return <main className={styles.page}><h1>Mi minialmacén</h1>{expired?<p role="alert">Tu sesión venció. Vuelve al acceso único.</p>:<p>{error||'Selecciona tu recorrido autorizado desde el acceso único.'}</p>}<Link href="/">Ir al acceso único</Link></main>;
 // Expiry is not part of the identity: a sliding session must not reset the view.
 const key=JSON.stringify([scope.identityId,scope.accessId,scope.assignmentId,scope.companyIds,session.csrfToken]);
 return <><Inventory key={key} initialScope={scope}/><SessionExpiryNotice {...keeper}/></>;
}
function Inventory({initialScope}:{initialScope:SellerMiniScope}){
 const inShell=useInShell();
 // Latest expiry for requests without restarting the view; global session expiry unmounts this view.
 const live=useRef(initialScope);live.current=initialScope;
 const [scope]=useState(initialScope);
 const [history,setHistory]=useState(false);
 const [search,setSearch]=useState('');
 const [query,setQuery]=useState('');
 const [after,setAfter]=useState(0);
 const [pages,setPages]=useState<number[]>([]);
 const [revision,setRevision]=useState(0);
 const [data,setData]=useState<SellerMiniResult|null>(null);
 const [busy,setBusy]=useState(true);
 const [error,setError]=useState('');
 const [denied,setDenied]=useState(false);
 const route=useRef<number|undefined>(undefined);
 useEffect(()=>{
  // Hide stock the moment the latest known expiry passes; a slid expiry just reschedules the check.
  let timer:ReturnType<typeof setTimeout>;
  const check=()=>{const left=live.current.expiresAt-Date.now();if(left<=0){setData(null);setDenied(true);setError('Tu sesión venció. Vuelve al acceso único.');setBusy(false);}else timer=setTimeout(check,Math.min(left,2147483647));};
  check();return()=>clearTimeout(timer);
 },[]);
 useEffect(()=>{
  if(denied)return;
  let active=true;let timedOut=false;
  const abort=new AbortController();
  const timeout=setTimeout(()=>{timedOut=true;abort.abort();if(active){setData(null);setError('La consulta tardó demasiado. Intenta nuevamente.');setBusy(false);}},15000);
  setBusy(true);setData(null);setError('');
  void loadSellerMini(live.current,after,query,abort.signal,route.current).then(value=>{
   if(!active||timedOut||abort.signal.aborted)return;
   route.current=value.route.id;setData(value);
  }).catch(reason=>{
   if(!active||timedOut||abort.signal.aborted)return;
   setData(null);if(reason instanceof SellerMiniAccessError)setDenied(true);
   setError(reason instanceof Error?reason.message:'No fue posible consultar tu minialmacén.');
  }).finally(()=>{clearTimeout(timeout);if(active&&!timedOut)setBusy(false);});
  return()=>{active=false;abort.abort();clearTimeout(timeout);};
 },[scope,after,query,revision,denied]);
 function resetView(){setData(null);setError('');setBusy(true);}
 const number=(n:number)=>new Intl.NumberFormat('es-MX',{maximumFractionDigits:6}).format(n);
 if(history&&data&&!denied)return <main className={styles.page}><button type="button" onClick={()=>setHistory(false)}>Volver a existencias</button><MiniMovements scope={{identityId:scope.identityId,accessId:scope.accessId,role:'supply'}} routeId={String(data.route.id)}/></main>;
 return <main className={styles.page}>
  {!inShell&&<header className={styles.header}><Link href="/vendedor/solicitudes">← Solicitudes de mercancía</Link><Link href="/">Cambiar acceso</Link></header>}
  <div className={styles.heading}><div><p className={styles.eyebrow}>INVENTARIO DE TU RUTA · SÓLO CONSULTA</p><h1>Mi minialmacén</h1>{data&&<p className={styles.route}>{data.route.name} <span>{data.route.code}</span></p>}</div>
   {!denied&&<button disabled={busy} onClick={()=>{resetView();setAfter(0);setPages([]);setRevision(x=>x+1);}}>{error?'Reintentar':'Actualizar'}</button>}
  </div>
  {!denied&&data&&<button type="button" onClick={()=>setHistory(true)}>Ver movimientos</button>}
  <p className={styles.notice}>Existencias registradas en Odoo. Una reserva no suma mercancía al minialmacén. La confirmación final de Almacén registra el traslado al destino configurado. Cada producto conserva su empresa propietaria y unidad.</p>
  {!denied&&<form className={styles.search} onSubmit={event=>{event.preventDefault();resetView();setQuery(search.trim());setAfter(0);setPages([]);setRevision(x=>x+1);}}><label htmlFor="mini-search">Buscar producto<input id="mini-search" value={search} maxLength={100} placeholder="Clave o nombre" onChange={e=>setSearch(e.target.value)}/></label><button disabled={busy}>Buscar</button></form>}
  {busy&&<p role="status">Consultando existencias…</p>}
  {error&&<p role="alert" className={styles.error}>{error}</p>}
  {denied&&<Link href="/">Ir al acceso único</Link>}
  {data&&<>
   <MiniSummary summary={data.summary} configurationStatus={data.configurationStatus}/>
   <div className={styles.companies} aria-label="Empresas de tu recorrido">{data.companies.map(c=><span key={c.id}>{c.name}{!c.configured?' · Ubicación pendiente':''}</span>)}</div>
   {data.configurationStatus==='partial'&&<p className={styles.notice}>La configuración está incompleta. Se muestran existencias sólo de las empresas con ubicación vinculada.</p>}
   {data.inventoryState==='pending'&&<p className={styles.empty}>Las ubicaciones de tu minialmacén aún no están configuradas. Esto no significa que sus existencias sean cero.</p>}
   {data.inventoryState==='empty'&&<p className={styles.empty}>{data.nextCursor!==null?'No hay productos visibles en esta página. Continúa a la siguiente.':query?'No hay productos que coincidan con la búsqueda.':after?'No hay más productos en esta página.':'Sin existencias registradas en las ubicaciones configuradas de tu ruta.'}</p>}
   {!!data.rows.length&&<><p className={styles.hint} id="mini-scroll-hint">Desliza la tabla para consultar todas las cantidades.</p><div className={styles.tableWrap} role="region" aria-label="Contenido de mi minialmacén" aria-describedby="mini-scroll-hint" tabIndex={0}><table><caption>Página {pages.length+1} · Existencias por producto, propietario y ubicación</caption><thead><tr><th scope="col">Producto</th><th scope="col">Marca</th><th scope="col">Unidad</th><th scope="col">Ubicación</th><th scope="col">Física</th><th scope="col">Reservada</th><th scope="col">Disponible</th></tr></thead><tbody>{data.rows.map(row=><tr key={row.quantId}><td><strong>{productName(row.name)}</strong>{row.lotName&&<small>Lote: {row.lotName}</small>}{row.packageName&&<small>Paquete: {row.packageName}</small>}</td><td>{row.brand===undefined?'Marca no disponible':row.brand||'Sin marca registrada'}</td><td>{unitLabel(row.uom)}</td><td>{row.location}</td><td>{number(row.quantity)}</td><td>{number(row.reserved)}</td><td className={row.available<0?styles.negative:styles.available}>{number(row.available)}</td></tr>)}</tbody></table></div></>}
   {(data.rows.length>0||pages.length>0||data.nextCursor!==null)&&<nav className={styles.pagination} aria-label="Páginas de inventario"><button disabled={busy||!pages.length} onClick={()=>{resetView();setAfter(pages[pages.length-1]);setPages(pages.slice(0,-1));}}>Anterior</button><span>Página {pages.length+1}</span><button disabled={busy||data.nextCursor===null} onClick={()=>{if(data.nextCursor!==null){resetView();setPages([...pages,after]);setAfter(data.nextCursor);}}}>Siguiente</button></nav>}
  </>}
 </main>;
}
