'use client';
import {useContext,useState} from 'react';
import Link from 'next/link';
import {PortalSessionContext} from '@/auth/PortalGuard';
import {usePortalSession,announceAccessChange} from '@/auth/use-portal-session';
import {portalRoles} from '@/auth/portal-api';
import {OperationalInventoryContext,canOpenWarehouseLoads} from '../physicalWarehouses/operational';
import s from './WarehouseLoads.module.css';

export function WarehouseLoadsPage(){
 const inventory=useContext(OperationalInventoryContext);
 const session=useContext(PortalSessionContext);
 if(inventory?.error)return <section className={s.page}><p role="alert">No se pudo verificar el acceso a Cargas y devoluciones.</p><button type="button" onClick={inventory.retry}>Reintentar</button></section>;
 if(inventory&&!inventory.bodegas)return <section className={s.page}><p role="status">Consultando bodegas autorizadas.</p></section>;
 return canOpenWarehouseLoads(inventory?.bodegas,session?.accesses)?<WarehouseLoads/>:
  <section className={s.page}><h1>Cargas y devoluciones</h1><p>Esta vista está disponible para Supervisión.</p><Link href="/bodegas">Ir a Almacén</Link></section>;
}

/** «Cargas y devoluciones» inside the single «Almacén» access (owner 2026-11-28: «unificar en todos los
 * almacenistas»). Each company's loads app keeps its own access in Odoo (device session); opening it
 * selects that access, exactly as the separate card did. Nobody gains a company. */
export function WarehouseLoads({open=(path:string)=>window.location.assign(path)}:{open?:(path:string)=>void}){
 const {api,session,setSession,busyRef}=usePortalSession();
 const [working,setWorking]=useState<string|null>(null);const [error,setError]=useState('');
 const loads=(session?.accesses??[]).filter(a=>a.role==='warehouse');
 async function choose(id:string){
  if(busyRef.current)return;busyRef.current=true;setWorking(id);setError('');
  try{const value=await api.select(id);setSession(value);announceAccessChange();if(value.activeAccess)open(portalRoles[value.activeAccess.role].href);/* straight to the operation */}
  catch{setError('No se pudo abrir la operación. Revisa tu conexión e intenta de nuevo.');}
  finally{busyRef.current=false;setWorking(null);}
 }
 return <section className={s.page} aria-label="Cargas y devoluciones">
  <header><p className={s.eyebrow}>OPERACIÓN</p><h1>Cargas y devoluciones</h1>
   <p className={s.hint}>Elige la empresa para preparar cargas, recibir devoluciones y cerrar la semana. Para volver, entra de nuevo a «Almacén».</p></header>
  {!loads.length?<p className={s.hint}>No tienes operación de cargas autorizada.</p>:
  <ul className={s.list}>{loads.map(a=><li key={a.id}><button type="button" disabled={!!working} onClick={()=>void choose(a.id)}>
   <strong>{a.companyName}</strong><span>{working===a.id?'Abriendo…':'Abrir operación →'}</span></button></li>)}</ul>}
  {error&&<p role="alert" className={s.error}>{error}</p>}
 </section>;
}
