'use client';
import {useContext,useEffect,useRef,useState} from 'react';
import Link from 'next/link';
import {PortalScopeContext,PortalSessionContext} from '@/auth/PortalGuard';
import {warehousePath} from '@/ui/navigation';
import {OperationalInventoryContext} from '../physicalWarehouses/operational';
import {parseInbox,type InboxItem,type InboxScope} from './inbox';
import {WarehouseRequestCard} from './WarehouseRequestCard';
import {ReservationWorkspace} from '../supplyReservations/Workspace';
import {WarehouseReservations} from '../supplyReservations/WarehouseReservations';
import {warehouseQueue,type WarehouseQueue} from '../supplyReservations/warehouse-queue';
import styles from './Supply.module.css';
import req from '../supplyReservations/Requests.module.css';

export function WarehouseInbox({code}:{code?:string}){
 const session=useContext(PortalSessionContext);
 const scope=useContext(PortalScopeContext);
 const inventory=useContext(OperationalInventoryContext);
 if(!session||!scope||!inventory)return <main className={styles.page}><p role="alert">Selecciona tu acceso de bodega.</p><Link href="/">Ir al acceso único</Link></main>;
 if(inventory.error)return <main className={styles.page}><p role="alert">No se pudieron verificar las bodegas autorizadas.</p><button type="button" onClick={inventory.retry}>Reintentar</button></main>;
 const {bodegas}=inventory;
 if(!bodegas)return <main className={styles.page}><p role="status">Consultando bodegas autorizadas.</p></main>;
 const selected=code?bodegas.find(b=>b.warehouse.code===code):bodegas.length===1?bodegas[0]:undefined;
 if(!selected)return <main className={styles.page}><h1>Solicitudes de mercancía</h1>
  {code||!bodegas.length?<p>No hay acceso autorizado a esta bodega.</p>:
   <ul>{bodegas.map(({warehouse})=><li key={warehouse.id}><Link href={warehousePath(warehouse.code,'solicitudes')}>{warehouse.name}</Link></li>)}</ul>}
 </main>;
 const queue=warehouseQueue(scope,session,selected.warehouse);
 return <PhysicalWarehouseInbox key={JSON.stringify([scope.identityId,scope.accessId,session.csrfToken,queue.warehouseId])} queue={queue}/>;
}

function PhysicalWarehouseInbox({queue}:{queue:WarehouseQueue}){
 const [reload,setReload]=useState(0);
 const [denied,setDenied]=useState(false);
 if(denied)return <main className={styles.page}><h1>Solicitudes de mercancía</h1><p role="alert">No se pudo verificar el acceso a esta bandeja.</p><Link href="/">Ir al acceso único</Link></main>;
 return <main className={`${styles.page} ${req.page}`}>
  <div className={req.pageHead}><div><h1>Solicitudes de mercancía</h1><p>{queue.name}</p></div>
   <button type="button" className={req.refresh} onClick={()=>setReload(n=>n+1)}>Actualizar</button>
  </div>
  <WarehouseReservations scope={queue.scopes[0]} queue={queue} reloadKey={reload} onDenied={()=>setDenied(true)}
   renderDetail={(open,onBack,onUpdated)=>{
    const companyId=open.request.fractions.find(f=>f.linkId===open.linkId)?.companyId;
    const scope=queue.scopes.find(s=>s.companyId===companyId);
    if(!scope)return null;
    return <ReservationWorkspace key={`${open.request.requestId}:${open.linkId}`} scope={scope}
     warehouseDetail={{...open,onBack:()=>{onBack();setReload(n=>n+1);},onUpdated}}/>;
   }}/>
 </main>;
}


export function InboxRows({scope,companyName,csrf,readOnly=false}:{scope:InboxScope;companyName:string;csrf?:string;readOnly?:boolean}){
 const [items,setItems]=useState<InboxItem[]>([]),[cursor,setCursor]=useState<number|null>(null),[busy,setBusy]=useState(true),[error,setError]=useState('');
 const active=useRef(true),working=useRef(false);
 async function load(after=0){
  if(working.current)return;working.current=true;setBusy(true);setError('');
  try{const response=await fetch(`/supply/warehouse/requests?after=${after}`,{credentials:'same-origin',cache:'no-store',headers:{'X-Vafri-Company':scope.companyId}});if(!response.ok)throw Error('access');const result=parseInbox(await response.json(),scope);if(!active.current)return;setItems(old=>after?[...old,...result.items.filter(x=>!old.some(y=>y.assignmentId===x.assignmentId&&y.requestId===x.requestId))]:result.items);setCursor(result.nextCursor);}
  catch{if(active.current){setItems([]);setCursor(null);setError('No pudimos verificar la bandeja. Se requiere permiso explícito para tus bodegas; vuelve a consultar o revisa tu acceso.');}}
  finally{working.current=false;if(active.current)setBusy(false);}
 }
 useEffect(()=>{active.current=true;void load();return()=>{active.current=false;};},[]);
 return <main className={styles.page}>

 <div className={styles.heading}><p className={styles.eyebrow}>ABASTECIMIENTO DE RUTA</p><h1>Solicitudes recibidas</h1><p>{companyName} · Tus bodegas autorizadas</p><p>Revisa las solicitudes y prepara las cantidades disponibles en tus bodegas autorizadas.</p></div>
 <button disabled={busy} onClick={()=>void load()}>Actualizar bandeja</button>
 {busy&&<p role="status">Consultando solicitudes…</p>}{error&&<p className={styles.notice} role="alert">{error}</p>}
 {!busy&&!error&&!items.length&&<p>{cursor?'No hay solicitudes de tus bodegas en este tramo. Continúa a la siguiente página.':'No hay solicitudes recibidas para tus bodegas.'}</p>}
 <div className={styles.inbox}>{items.map(item=><WarehouseRequestCard key={`${item.assignmentId}:${item.requestId}`} item={item} scope={scope} csrf={readOnly?undefined:csrf} onDone={()=>void load()}/>)}</div>
 {cursor&&<button disabled={busy} onClick={()=>void load(cursor)}>Ver más solicitudes</button>}
 </main>;
}
