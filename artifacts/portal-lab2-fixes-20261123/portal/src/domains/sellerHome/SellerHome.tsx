'use client';
import {useContext,useEffect,useState} from 'react';
import Link from 'next/link';
import {PortalScopeContext} from '@/auth/PortalGuard';
import {parseWorkspace,money,routeLabel,type Workspace} from '../sellerSales/contract';
import {parseApplications,type Application} from '../sellerOnboarding/contract';
import {homeSummary,loadChip} from './summary';
import {SellerReturn} from '../sellerReturn/SellerReturn';
import s from './SellerHome.module.css';

/** «Inicio» of the single «Vendedor» access: read only, no automatic refresh (only «Actualizar»). */
export function SellerHome(){
 const scope=useContext(PortalScopeContext);
 const [revision,setRevision]=useState(0);
 const [data,setData]=useState<{revision:number;workspace:Workspace|null;error:string}|null>(null);
 const [apps,setApps]=useState<Application[]|null>(null);
 useEffect(()=>{
  if(!scope)return;let active=true;const abort=new AbortController();const requested=revision;
  fetch('/portal/seller/workspace',{credentials:'same-origin',cache:'no-store',signal:abort.signal})
   .then(async r=>{if(!r.ok)throw new Error(String(r.status));return parseWorkspace(await r.json(),scope);})
   .then(workspace=>{if(active)setData({revision:requested,workspace,error:''});})
   .catch(()=>{if(active&&!abort.signal.aborted)setData({revision:requested,workspace:null,error:'No fue posible consultar tu carga. Revisa tu conexión y toca «Actualizar».'});});
  // Customer sign-up requests are optional on this screen: an older server simply hides them.
  fetch('/portal/seller/customer-applications',{credentials:'same-origin',cache:'no-store',signal:abort.signal})
   .then(async r=>r.ok?parseApplications(await r.json(),scope):null).then(v=>{if(active)setApps(v);}).catch(()=>{if(active)setApps(null);});
  return()=>{active=false;abort.abort();};
 },[scope,revision]);
 if(!scope)return null;
 const w=data?.workspace??null;const sum=w?homeSummary(w):null;const chip=sum?.chip??loadChip(w);
 const returned=(apps??[]).filter(a=>a.state==='returned');const reviewing=(apps??[]).filter(a=>a.state==='received');
 return <section className={s.page} aria-label="Inicio">
  <header className={s.hero}>
   <div><p className={s.eyebrow}>{w?.load?routeLabel(w.load.routeKey,w.load.routeDate):'Tu ruta'}</p>
    <h1>Tu día de venta</h1></div>
   <div className={s.heroActions}><span className={`${s.chip} ${s[chip.tone]}`}>{chip.label}</span>
    <button type="button" className={s.refresh} onClick={()=>setRevision(n=>n+1)} disabled={!!data&&data.revision!==revision}>Actualizar</button></div>
  </header>
  {!data&&<p role="status" className={s.hint}>Consultando tu carga…</p>}
  {data?.error&&<p role="alert" className={s.alert}>{data.error}</p>}
  {(w?.state==='not_departed'||w?.state==='no_load'||returned.length>0)&&<ul className={s.alerts} aria-label="Avisos">
   {w?.state==='not_departed'&&<li>Tu carga todavía no sale del almacén. <Link href="/vendedor/solicitudes">Revisa tu solicitud de mercancía</Link></li>}
   {w?.state==='no_load'&&<li>No tienes carga en esta empresa. <Link href="/vendedor/solicitudes">Pide tu mercancía</Link></li>}
   {returned.length>0&&<li>{returned.length===1?'Atención devolvió 1 alta de cliente':`Atención devolvió ${returned.length} altas de cliente`}. <Link href="/vendedor/clientes">Corrígela</Link></li>}
  </ul>}
  {sum&&<div className={s.kpis}>
   <Link className={s.kpi} href="/vendedor/ventas#ventas"><span>Ventas de hoy</span><strong>{money(sum.today.cents)}</strong><small>{sum.today.count===1?'1 venta':`${sum.today.count} ventas`}</small></Link>
   <Link className={s.kpi} href="/vendedor/ventas#ventas"><span>Por cobrar</span><strong>{money(sum.collect.cents)}</strong><small>{sum.collect.count===1?'1 venta sin cobro':`${sum.collect.count} ventas sin cobro`}</small></Link>
   <Link className={s.kpi} href="/vendedor/ventas#vender"><span>Piezas en tu carga</span><strong>{sum.pieces.available.toLocaleString('es-MX')}</strong><small>disponibles de {sum.pieces.total.toLocaleString('es-MX')}</small></Link>
   <Link className={s.kpi} href="/vendedor/clientes"><span>Altas de cliente</span><strong>{apps?reviewing.length:'—'}</strong><small>{apps?`en revisión${returned.length?` · ${returned.length} ${returned.length===1?'devuelta':'devueltas'}`:''}`:'Consulta tus solicitudes'}</small></Link>
  </div>}
  <nav className={s.shortcuts} aria-label="Accesos directos">
   <Link href="/vendedor/ventas#vender"><b aria-hidden="true">＄</b>Vender</Link>
   <Link href="/vendedor/solicitudes"><b aria-hidden="true">⇪</b>Solicitar mercancía</Link>
   <Link href="/vendedor/clientes"><b aria-hidden="true">＋</b>Alta de cliente</Link>
   <Link href="/vendedor/ventas#ventas"><b aria-hidden="true">≡</b>Ventas de la carga</Link>
  </nav>
  {sum&&<section className={s.today} aria-labelledby="hoy"><div className={s.todayHead}><h2 id="hoy">Hoy</h2><Link href="/vendedor/ventas#vender">Ver agenda</Link></div>
   {!sum.agenda.length?<p className={s.hint}>No tienes clientes agendados para hoy.</p>:
   <ul>{sum.agenda.map(c=><li key={c.id}><div><strong>{c.name}</strong><small>{c.address||'Sin dirección'}</small></div>
    <Link className={s.sell} href={`/vendedor/ventas?cliente=${encodeURIComponent(c.id)}#vender`} aria-label={`Vender a ${c.name}`}>Vender</Link></li>)}</ul>}
   {sum.agendaTotal>sum.agenda.length&&<p className={s.hint}>y {sum.agendaTotal-sum.agenda.length} más en tu agenda.</p>}
  </section>}
  {w?.state==='ready'&&<SellerReturn scope={scope} revision={revision} onDone={()=>setRevision(n=>n+1)}/>}
 </section>;
}
