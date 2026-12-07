"use client";
import {useContext,useEffect,useState} from 'react';
import {PortalWorkspaceContext} from '@/auth/portal-workspace-context';
import {MiniMovements} from '../miniMovements/MiniMovements';
import {PortalScopeContext} from '@/auth/PortalGuard';
import type {PortalScope} from '@/auth/portal-api';
import {parseMiniWarehouses,type MiniWarehouseResult} from './contract';
import styles from '../physicalWarehouses/PhysicalWarehouses.module.css';
import mini from './MiniWarehouses.module.css';
import {productName} from '../productName';
import {unitLabel} from '@/lib/pieces';
export function MiniWarehouses(){
 const scope=useContext(PortalScopeContext);
 if(!scope)return <main className={styles.page}><h1>Mini almacenes</h1><p role="alert">Selecciona un acceso autorizado desde el portal.</p></main>;
 return <MiniWarehouseView key={`${scope.identityId}:${scope.accessId}:${scope.companyId}`} scope={scope}/>;
}
function MiniWarehouseView({scope}:{scope:PortalScope}){
 const context=useContext(PortalWorkspaceContext);
 const role=context?.session.activeAccess?.role;
 const movementRole=context?.session.identityId===scope.identityId&&context.session.activeAccess?.id===scope.accessId&&(role==='management'||role==='submanagement')?role:null;
 const [history,setHistory]=useState(false);
 const [selected,setSelected]=useState<string|null>(null),[offset,setOffset]=useState(0),[pages,setPages]=useState<number[]>([]);
 const [search,setSearch]=useState(''),[query,setQuery]=useState(''),[revision,setRevision]=useState(0);
 const [data,setData]=useState<MiniWarehouseResult|null>(null),[busy,setBusy]=useState(true),[error,setError]=useState('');
 useEffect(()=>{
  // Discard prior private data before every reload, including same-scope session refreshes.
  // eslint-disable-next-line react-hooks/set-state-in-effect
  setData(null);setBusy(true);setError('');
  let active=true;const abort=new AbortController();const timeout=setTimeout(()=>abort.abort(),10000);
  async function load(){try{
   const params=new URLSearchParams();if(selected){params.set('warehouseId',selected);params.set('offset',String(offset));if(query)params.set('q',query);}
   const response=await fetch('/portal/mini-warehouses'+(params.size?'?'+params:''),{credentials:'same-origin',cache:'no-store',signal:abort.signal});
   if(!response.ok)throw new Error(response.status===401||response.status===403?'Tu acceso cambió o no permite consultar estos mini almacenes. Vuelve al acceso único.':response.status===404?'La consulta de mini almacenes aún no está disponible en Odoo.':'No fue posible consultar Odoo. Intenta nuevamente.');
   const result=parseMiniWarehouses(await response.json(),scope,selected,offset);if(active)setData(result);
  }catch(error){if(active)setError(error instanceof Error&&error.name!=='AbortError'?error.message:'No fue posible consultar Odoo. Intenta nuevamente.');}
  finally{clearTimeout(timeout);if(active)setBusy(false);}}
  void load();return()=>{active=false;abort.abort();clearTimeout(timeout);};
 },[scope,selected,offset,query,revision]);
 function clear(){setData(null);setBusy(true);setError('');}
 function select(id:string){setHistory(false);clear();setSelected(id);setOffset(0);setPages([]);setSearch('');setQuery('');setRevision(x=>x+1);}
 const warehouse=data?.warehouses.find(w=>w.id===selected);
 const number=(value:number)=>new Intl.NumberFormat('es-MX',{maximumFractionDigits:6}).format(value);
 if(history&&selected&&movementRole)return <main className={styles.page}><button type="button" onClick={()=>setHistory(false)}>Volver a existencias</button><MiniMovements scope={{identityId:scope.identityId,accessId:scope.accessId,role:movementRole}} routeId={selected}/></main>;
 return <main className={styles.page}>
  <p className={styles.eyebrow}>Inventario por ruta · Sólo consulta</p><h1>Mini almacenes</h1>
  <p className={styles.intro}>Una vista por ruta con las empresas autorizadas para tu perfil. No necesitas cambiar de empresa para consultar su mercancía.</p>
  <aside className={styles.notice}>Cada renglón conserva su empresa propietaria y unidad. No se suman existencias entre empresas. Esta consulta no acepta cargas ni realiza ajustes.</aside>
  <div className={styles.toolbar}><h2>Tus rutas</h2><button disabled={busy} onClick={()=>{clear();setRevision(x=>x+1);}}>{error?'Reintentar':'Actualizar'}</button></div>
  {busy&&<p role="status">Consultando mini almacenes…</p>}{error&&<p role="alert" className={styles.notice}>{error}</p>}
  {data&&<>
   {!data.warehouses.length&&<p className={styles.notice}>No tienes mini almacenes de ruta asignados.</p>}
   <div className={styles.grid}>{data.warehouses.map(w=><article className={styles.card} key={w.id}>
    <p className={styles.eyebrow}>{w.code}</p><h3>{w.name}</h3><p>Ruta: {w.routeName}</p>
    {w.configurationStatus!=='ready'&&<p className={styles.state}>{w.configurationStatus==='pending'?'Pendiente de configuración':'Configuración parcial'}</p>}
    <p>{w.configuredCompanyCount===w.authorizedCompanyCount?`${w.authorizedCompanyCount} ${w.authorizedCompanyCount===1?'empresa':'empresas'}`:`${w.configuredCompanyCount} de ${w.authorizedCompanyCount} empresas configuradas`}</p>
    {w.accessLimited&&<small>Se muestran únicamente las empresas permitidas para tu acceso.</small>}
    <button disabled={!w.configured} aria-pressed={selected===w.id} onClick={()=>select(w.id)}>Consultar {w.name}</button>
   </article>)}</div>
   {warehouse&&<section className={styles.detail} aria-label="Existencias del mini almacén">
    <h2>{warehouse.name}</h2>
    {movementRole&&/^[1-9]\d*$/.test(warehouse.id)&&<button type="button" onClick={()=>setHistory(true)}>Ver movimientos</button>}
    <p className={styles.state}>Empresas autorizadas: {data.authorizedCompanies.map(c=>c.name).join(' · ')||'Sin empresas autorizadas'}</p>
    {warehouse.configurationStatus==='partial'&&<p className={styles.notice}>Faltan ubicaciones por configurar. La consulta incluye sólo las empresas con un vínculo disponible.</p>}
    <form className={mini.search} onSubmit={event=>{event.preventDefault();clear();setQuery(search.trim());setOffset(0);setPages([]);setRevision(x=>x+1);}}><label>Buscar producto<input value={search} maxLength={120} onChange={event=>setSearch(event.target.value)} placeholder="Clave o nombre del producto"/></label><button>Buscar</button></form>
    {data.inventoryState==='pending'&&<p className={styles.notice}>Este mini almacén está pendiente de configurar; no representa existencias en cero.</p>}
    {data.inventoryState==='empty'&&<p className={styles.notice}>{query?'No hay productos que coincidan con la búsqueda.':'Sin existencias registradas en las ubicaciones configuradas de esta ruta.'}</p>}
    {data.rows.length>0&&<p id="mini-stock-scroll-hint" className={mini.scrollHint}>Desliza la tabla para ver cantidades.</p>}
    {data.rows.length>0&&<div aria-describedby="mini-stock-scroll-hint" className={styles.tableWrap} role="region" aria-label="Existencias por empresa propietaria" tabIndex={0}><table><caption className={mini.caption}>Página {pages.length+1} · Cantidades por empresa, producto y ubicación</caption><thead><tr><th scope="col">Empresa propietaria</th><th scope="col">Producto</th><th scope="col">Unidad</th><th scope="col">Ubicación</th><th scope="col">Física</th><th scope="col">Reservada</th><th scope="col">Disponible</th></tr></thead><tbody>{data.rows.map(row=><tr key={row.quantId}><td><strong>{row.companyName}</strong></td><td><strong>{productName(row.name)}</strong>{row.lotName&&<span>Lote: {row.lotName}</span>}{row.packageName&&<span>Paquete: {row.packageName}</span>}</td><td>{unitLabel(row.uom)}</td><td>{row.location}</td><td>{number(row.quantity)}</td><td>{number(row.reserved)}</td><td><strong>{number(row.available)}</strong></td></tr>)}</tbody></table></div>}
    {(data.rows.length>0||pages.length>0)&&<nav className={styles.pagination} aria-label="Páginas de existencias"><button disabled={!pages.length} onClick={()=>{clear();setOffset(pages[pages.length-1]);setPages(pages.slice(0,-1));}}>Página anterior</button><button disabled={data.nextOffset===null} onClick={()=>{if(data.nextOffset!==null){clear();setPages([...pages,offset]);setOffset(data.nextOffset);}}}>Siguiente página</button></nav>}
   </section>}
  </>}
 </main>;
}
