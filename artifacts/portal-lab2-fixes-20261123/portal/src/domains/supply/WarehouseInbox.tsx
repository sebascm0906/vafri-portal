'use client';
import {useEffect,useRef,useState} from 'react';
import Link from 'next/link';
import {usePortalSession} from '@/auth/use-portal-session';
import {parseInbox,type InboxItem,type InboxScope} from './inbox';
import {WarehouseRequestCard} from './WarehouseRequestCard';
import {ReservationWorkspace} from '../supplyReservations/Workspace';
import styles from './Supply.module.css';
import {CompanyTabs,UNIFIED_ACCESS,type ScopeCompany} from '../warehouseScope/CompanyTabs';
import {reservationRequest} from '../supplyReservations/client';
import {parseRequests,type ReservationScope} from '../supplyReservations/contract';
export function WarehouseInbox(){
 const {session,loading}=usePortalSession();
 if(loading)return <main className={styles.page}><p role="status">Verificando acceso…</p></main>;
 if(!session||session.activeAccess?.role!=='warehouse_view')return <main className={styles.page}><h1>Solicitudes de mercancía</h1><p>Selecciona tu acceso de bodega.</p><Link href="/">Ir al acceso único</Link></main>;
 const access=session.activeAccess;
 if(access.id===UNIFIED_ACCESS&&access.companies?.length)return <UnifiedInbox identityId={session.identityId} companies={access.companies} expiresAt={Date.parse(session.expiresAt)} csrfToken={session.csrfToken}/>;
 const scope={identityId:session.identityId,companyId:access.companyId,accessId:access.id};
 return <ReservationWorkspace key={`${scope.identityId}:${scope.accessId}:${session.csrfToken}`} scope={{role:"warehouse",identityId:Number(scope.identityId),companyId:Number(scope.companyId),accessId:scope.accessId,expiresAt:Date.parse(session.expiresAt),csrfToken:session.csrfToken}} legacy={<InboxRows scope={scope} companyName={access.companyName} readOnly/>}/>;
}
/** One «Almacén» over every company: a tab per company (with its open requests) and that company's workspace. */
function UnifiedInbox({identityId,companies,expiresAt,csrfToken}:{identityId:string;companies:ScopeCompany[];expiresAt:number;csrfToken:string}){
 const scopeFor=(companyId:string):ReservationScope=>({role:'warehouse',identityId:Number(identityId),companyId:Number(companyId),accessId:UNIFIED_ACCESS,expiresAt,csrfToken});
 const [counts,setCounts]=useState<Record<string,number|undefined>>({});
 // Start on the first company with open requests (Martín should not have to guess where they are).
 const [selected,setSelected]=useState<string|null>(null);
 useEffect(()=>{let active=true;void Promise.all(companies.map(async c=>{try{const page=parseRequests(await reservationRequest(scopeFor(c.id),'warehouse/requests'),scopeFor(c.id));return [c.id,page.items.filter(r=>r.fractions.some(f=>f.state==='reserved'||f.state==='preparing')).length] as const;}catch{return [c.id,undefined] as const;}})).then(rows=>{if(!active)return;const next=Object.fromEntries(rows);setCounts(next);setSelected(old=>old??(companies.find(c=>(next[c.id]??0)>0)?.id??companies[0].id));});return()=>{active=false;};},[companies.map(c=>c.id).join(','),identityId,csrfToken]);
 const current=selected??companies[0].id;
 return <ReservationWorkspace key={`${identityId}:${current}:${csrfToken}`} scope={scopeFor(current)} companyTabs={<CompanyTabs companies={companies} selected={current} counts={counts} onSelect={setSelected}/>}/>;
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
 <header className={styles.header}><Link href="/bodegas" className={styles.brand}>VAFRI <span>Almacén</span></Link><Link href="/">Cambiar acceso</Link></header>
 <div className={styles.heading}><p className={styles.eyebrow}>ABASTECIMIENTO DE RUTA</p><h1>Solicitudes recibidas</h1><p>{companyName} · Tus bodegas autorizadas</p><p>Revisa las solicitudes y prepara las cantidades disponibles en tus bodegas autorizadas.</p></div>
 <button disabled={busy} onClick={()=>void load()}>Actualizar bandeja</button>
 {busy&&<p role="status">Consultando solicitudes…</p>}{error&&<p className={styles.notice} role="alert">{error}</p>}
 {!busy&&!error&&!items.length&&<p>{cursor?'No hay solicitudes de tus bodegas en este tramo. Continúa a la siguiente página.':'No hay solicitudes recibidas para tus bodegas.'}</p>}
 <div className={styles.inbox}>{items.map(item=><WarehouseRequestCard key={`${item.assignmentId}:${item.requestId}`} item={item} scope={scope} csrf={readOnly?undefined:csrf} onDone={()=>void load()}/>)}</div>
 {cursor&&<button disabled={busy} onClick={()=>void load(cursor)}>Ver más solicitudes</button>}
 </main>;
}
