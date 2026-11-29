'use client';
import {useContext,useEffect,useState} from 'react';
import Link from 'next/link';
import {PortalScopeContext,PortalSessionContext} from '@/auth/PortalGuard';
import type {PortalScope,PortalSession} from '@/auth/portal-api';
import {warehousePath} from '@/ui/navigation';
import {PhysicalWarehouses} from './PhysicalWarehouses';
import {OperationalInventoryContext,type OperationalWarehouse} from './operational';
import {summarizeWarehouseQueue,warehouseQueue} from '../supplyReservations/warehouse-queue';
import type {Summary} from '../supplyReservations/contract';
import styles from './PhysicalWarehouses.module.css';

export function WarehouseHome(){
 const inventory=useContext(OperationalInventoryContext);
 const scope=useContext(PortalScopeContext);
 const session=useContext(PortalSessionContext);
 if(!scope||!session||!inventory?.bodegas||inventory.bodegas.length<2)return <PhysicalWarehouses operational/>;
 return <main className={styles.page}>
  <h1>Supervisión de almacén</h1>
  <div className={styles.grid} aria-label="Estado por bodega">
   {inventory.bodegas.map(bodega=><WarehouseOverview key={bodega.warehouse.id} bodega={bodega} scope={scope} session={session}/>)}
  </div>
 </main>;
}

function WarehouseOverview({bodega,scope,session}:{bodega:OperationalWarehouse;scope:PortalScope;session:PortalSession}){
 const {warehouse,use}=bodega;
 const enabled=process.env.NEXT_PUBLIC_ROUTE_SUPPLY==='1';
 const [summary,setSummary]=useState<Summary|null>(null);
 const [error,setError]=useState(false);
 const [revision,refresh]=useState(0);
 const {expiresAt,csrfToken}=session;
 useEffect(()=>{
  if(!enabled)return;
  const abort=new AbortController();
  void summarizeWarehouseQueue(warehouseQueue(scope,{...session,expiresAt,csrfToken},warehouse),abort.signal,false)
   .then(result=>{if(!abort.signal.aborted)setSummary(result);})
   .catch(()=>{if(!abort.signal.aborted)setError(true);});
  return()=>abort.abort();
  // A sliding expiry does not require another list fetch.
  // eslint-disable-next-line react-hooks/exhaustive-deps
 },[scope,csrfToken,warehouse,revision,enabled]);
 return <article className={`${styles.card} ${styles.operationalCard}`}>
  <h2>{warehouse.name}</h2>
  <p>{use}</p>
  {enabled&&(error?<p role="alert">No se pudieron consultar las solicitudes.</p>
   :summary?<dl className={styles.overviewCounts}><div><dt>Recibidas</dt><dd>{summary.received}</dd></div><div><dt>En preparación</dt><dd>{summary.preparing}</dd></div></dl>
   :<p role="status">Consultando solicitudes.</p>)}
  <div className={styles.overviewLinks}>
   <Link href={warehousePath(warehouse.code,'inventario')}>Ver inventario</Link>
   {enabled&&<Link href={warehousePath(warehouse.code,'solicitudes')}>Ver solicitudes</Link>}
   {enabled&&error&&<button type="button" onClick={()=>{setError(false);setSummary(null);refresh(n=>n+1);}}>Reintentar</button>}
  </div>
 </article>;
}
