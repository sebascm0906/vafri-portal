"use client";
import {useContext,useEffect,useState} from 'react';
import Link from 'next/link';
import {PortalScopeContext} from '@/auth/PortalGuard';
import s from './Business.module.css';
import layout from './ExecutiveReal.module.css';
import {validWorkspace,type Workspace} from './workspace';
import {FeatureMap} from './FeatureMap';
export function ExecutiveReal({role}:{role:'management'|'submanagement'}) {
 const scope=useContext(PortalScopeContext);
 const [end,setEnd]=useState(()=>new Date().toISOString().slice(0,10));
 const [start,setStart]=useState(()=>new Date().toISOString().slice(0,8)+'01');
 const [query,setQuery]=useState({start,end,revision:0});
 const [result,setData]=useState<Workspace|null>(null);
 const data=result && result.role===role && result.scope.companyId===scope?.companyId && result.scope.identityId===scope?.identityId && result.scope.accessId===scope?.accessId ? result : null;
 const [error,setError]=useState('');const [busy,setBusy]=useState(true);const [tab,setTab]=useState('');
 const [module,setModule]=useState('overview');
 useEffect(()=>{const sync=()=>{const hash=window.location.hash.slice(1);setModule(hash==='warehouse/inventory'?'warehouse':hash||'overview');setTab(hash==='warehouse/inventory'?'inventory':'');};sync();window.addEventListener('hashchange',sync);return()=>window.removeEventListener('hashchange',sync);},[]);
 useEffect(()=>{
  let active=true;const abort=new AbortController();
  // Clear private data immediately when the query/access changes.
  // eslint-disable-next-line react-hooks/set-state-in-effect
  setData(null);setError('');setBusy(true);
  async function load(){
   try {
    if(!scope)throw new Error('Ingresa desde el acceso único.');
    const params=new URLSearchParams({start:query.start,end:query.end});
    const response=await fetch('/executive/workspace?'+params,{credentials:'same-origin',cache:'no-store',signal:abort.signal});
    if(!response.ok)throw new Error(response.status===401||response.status===403?'Tu acceso cambió o venció. Regresa al acceso único.':response.status===422?'Revisa las fechas: el periodo máximo es de 366 días.':'No fue posible consultar Odoo. Intenta nuevamente.');
    const result:unknown=await response.json();
    if(!validWorkspace(result)||result.role!==role||result.scope.companyId!==scope.companyId||result.scope.identityId!==scope.identityId||result.scope.accessId!==scope.accessId)throw new Error('No se pudo validar el alcance de la consulta. Regresa al acceso único.');
    if(active)setData(result);
   }catch(e){if(active)setError(e instanceof Error?e.message:'No fue posible consultar Odoo.');}
   finally{if(active)setBusy(false);}
  }void load();return()=>{active=false;abort.abort();};
 },[scope,role,query]);
 const capability=data?.capabilities.find(x=>x.id===module)??data?.capabilities.find(x=>x.id==='overview')??data?.capabilities[0];
 const sections=data?.sections.filter(x=>capability?.sectionIds.includes(x.id))??[];
 const section=sections.find(x=>x.id===tab)??sections[0];
 const physicalInventory=capability?.id==='warehouse'&&section?.id==='inventory';
 const physicalCount=data?.sections.find(x=>x.id==='physical_routes')?.total;
 return <main className={`${s.root} ${layout.page} ${layout.refreshed}`}>
  <header className={layout.heading}><p>CONSULTA EJECUTIVA</p><h1>{role==='management'?'Gerencia':'Subgerencia'}</h1>{data&&<p className={layout.routeContext}>{data.routeScope.baseRouteIds.length} {data.routeScope.baseRouteIds.length===1?'ruta operativa asignada':'rutas operativas asignadas'} a tu acceso</p>}{physicalCount!==undefined&&<p className={layout.routeContext}>Catálogo físico: {physicalCount} {physicalCount===1?'ruta en preparación':'rutas en preparación'}</p>}</header>
  <p className={`${s.notice} ${layout.readOnly}`}>{physicalInventory?'Consulta existencias y registra ajustes con motivo desde Bodegas físicas. Las demás consultas del panel no modifican cargas ni cobros.':'Modo consulta. Este bloque no aprueba solicitudes ni modifica cargas, inventario o cobros.'}</p>
  <form className={layout.filters} onSubmit={e=>{e.preventDefault();setQuery({start,end,revision:query.revision+1});}}>
   <label>Desde<input type="date" required value={start} onChange={e=>setStart(e.target.value)}/></label>
   <label>Hasta<input type="date" required min={start} value={end} onChange={e=>setEnd(e.target.value)}/></label>
   <button disabled={busy}>Consultar</button>
  </form>
  <p className={layout.hint}>Periodo en UTC para pedidos, cargas y recorridos. Inventario y cartera pendientes de atribución por ruta.</p>
  {busy&&<p role="status">Consultando Odoo…</p>}
  {error&&<p role="alert">{error}</p>}
  {data&&<>
   <p className={layout.metadata}>{data.companyName} · Consulta: {new Date(data.serverNow).toLocaleString('es-MX')} · Periodo aplicado: {data.filters.start} — {data.filters.end}</p>
   <header className={layout.moduleHeading}><h2>{capability?.label}</h2><span>{capability?.id==='customers'?'Consulta y edición':capability?.status==='pending'?'Pendiente de conexión':'Consulta'}</span></header>
   {capability?.id==='overview'&&<section className={s.panel}><h2>Tu operación asignada</h2><p>Conteos de consultas dentro de tus rutas y del periodo aplicado. No representan importes ni operaciones completadas.</p><dl className={layout.overview}>{data.sections.filter(x=>x.status==='consultation'&&!['assignments','physical_assignments','physical_routes'].includes(x.id)).map(x=><div key={x.id}><dt>{x.title}</dt><dd>{x.total}</dd></div>)}</dl><p>Inventario y cartera: pendientes de conexión con alcance por ruta.</p></section>}
   {capability?.id==='assignments'&&<p className={layout.readOnly}>{data.routeScope.assignmentOverview?'Vista general de responsables de la empresa. Esta información no amplía tus rutas operativas.':'Responsables de tus rutas asignadas. No permite modificar asignaciones.'}</p>}
   {capability?.id==='routes'&&<section className={s.panel} aria-label="Armar rutas"><h3>Armar rutas</h3><p>Asigna clientes, día y orden a cada ruta (una sola vez para todas las empresas) y publica la semana que ve el vendedor en la app.</p><Link className={layout.warehouseLink} href={role==='management'?'/gerencia/rutas':'/subgerencia/rutas'}>Abrir rutas <span aria-hidden="true">→</span></Link></section>}
   {capability?.id==='customers'&&<section className={s.panel} aria-label="Clientes"><h3>Clientes</h3><p>Consulta los clientes de tu empresa, edita sus datos operativos y fiscales, y revisa las altas que suben los vendedores. Cada cambio queda en el historial.</p><Link className={layout.warehouseLink} href={role==='management'?'/gerencia/clientes':'/subgerencia/clientes'}>Abrir clientes</Link></section>}
   {capability?.id!=='customers'&&capability?.status==='pending'&&!sections.length&&<section className={s.panel}><h2>Este módulo está pendiente de conexión.</h2><p>No hay operaciones disponibles en este módulo. Su incorporación requiere una conexión y permisos verificados.</p></section>}
   {sections.length>1&&<nav className={layout.navigation} aria-label="Consultas del módulo">{sections.map(x=><button key={x.id} aria-pressed={section?.id===x.id} onClick={()=>{if(capability?.id==='warehouse'&&x.id==='inventory'){window.location.hash='warehouse/inventory';setTab(x.id);}else setTab(x.id);}}>{x.title}{x.status==='pending'&&!(capability?.id==='warehouse'&&x.id==='inventory')?' · Pendiente':''}</button>)}</nav>}
   {physicalInventory&&<section className={s.panel} aria-label="Bodegas físicas"><h3>Bodegas físicas</h3><p>Consulta existencias por bodega y empresa, filtra productos y registra ajustes con conteo y motivo.</p><Link className={layout.warehouseLink} href={role==='management'?'/gerencia/bodegas':'/subgerencia/bodegas'}>Abrir bodegas físicas <span aria-hidden="true">→</span></Link></section>}
   {physicalInventory&&<section className={s.panel} aria-label="Mini almacenes"><h3>Mini almacenes</h3><p>Consulta el inventario móvil de tus rutas, separado por empresa propietaria y disponible desde cualquiera de tus accesos autorizados.</p><Link className={layout.warehouseLink} href={role==='management'?'/gerencia/mini-almacenes':'/subgerencia/mini-almacenes'}>Abrir mini almacenes <span aria-hidden="true">→</span></Link></section>}
   {section&&<section className={s.panel}><h2>{physicalInventory?'Inventario por ruta':section.title}</h2>
    {section.status==='pending'?<><p className={layout.readOnly}>Pendiente de conexión</p><p>{section.reason}</p></>:<><p>{section.description}</p><p className={layout.total}>Registros: <strong>{section.total}</strong></p>
    {section.truncated&&<p role="status">Se muestran los primeros 200 registros. El total incluye los restantes.</p>}
    {!section.rows.length?<p>Sin registros para este alcance.</p>:<div className={layout.table} tabIndex={0} role="region" aria-label={`Tabla de ${section.title}`}><table><caption>{section.title} · {data.companyName}</caption><thead><tr>{section.columns.map(c=><th key={c} scope="col">{c}</th>)}</tr></thead><tbody>{section.rows.map((row,i)=><tr key={i}>{row.map((cell,j)=><td key={j}>{cell}</td>)}</tr>)}</tbody></table></div>}</>}
   </section>}
   {capability&&<FeatureMap key={capability.id} capability={capability} sections={sections}/>}
   <details className={layout.pending}><summary>Alcance y pendientes de esta consulta</summary><p>Estos pendientes corresponden al panel ejecutivo, no al estado de los otros portales.</p><ul>{data.pending.map(x=><li key={x}>{x}</li>)}</ul></details>
  </>}
 </main>;
}
