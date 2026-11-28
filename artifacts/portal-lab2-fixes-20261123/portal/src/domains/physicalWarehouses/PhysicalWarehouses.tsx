"use client";
import {useContext,useEffect,useState,useRef} from 'react';
import Link from 'next/link';
import {PortalScopeContext} from '@/auth/PortalGuard';
import type {PortalScope} from '@/auth/portal-api';
import {parseWarehouses,type WarehouseResult,type StockRow} from './contract';
import {AdjustmentHistory} from './AdjustmentHistory';
import {AdjustmentForm} from './AdjustmentForm';
import {emptyFilters,stockQuery,type StockFilters} from './adjustment';
import styles from './PhysicalWarehouses.module.css';
import {productName} from '../productName';
import {CompanyTabs,UNIFIED_ACCESS,type ScopeCompany} from '../warehouseScope/CompanyTabs';
import type {ReactNode} from 'react';
export function PhysicalWarehouses({showSupplyRequests=false}:{showSupplyRequests?:boolean}){
 const scope=useContext(PortalScopeContext);
 if(!scope)return <main className={styles.page}><p role="alert">Selecciona un acceso autorizado para consultar bodegas.</p></main>;
 return <ScopedWarehouses scope={scope} showSupplyRequests={showSupplyRequests}/>;
}
function ScopedWarehouses({scope,showSupplyRequests}:{scope:PortalScope;showSupplyRequests:boolean}){
 const companies:readonly ScopeCompany[]|undefined=scope.accessId===UNIFIED_ACCESS?scope.companies:undefined;
 const [selected,setSelected]=useState<string|null>(null);
 if(!companies?.length)return <WarehouseView key={`${scope.identityId}:${scope.accessId}:${scope.companyId}`} scope={scope} showSupplyRequests={showSupplyRequests}/>;
 const current=selected??companies[0].id;
 return <WarehouseView key={`${scope.identityId}:${scope.accessId}:${current}`} scope={{identityId:scope.identityId,accessId:scope.accessId,companyId:current}} showSupplyRequests={showSupplyRequests}
  tabs={<CompanyTabs companies={companies} selected={current} onSelect={setSelected}/>}/>;
}
function WarehouseView({scope,showSupplyRequests,tabs}:{scope:PortalScope;showSupplyRequests:boolean;tabs?:ReactNode}){
 const [filters,setFilters]=useState<StockFilters>(emptyFilters),[draft,setDraft]=useState<StockFilters>(emptyFilters),[adjusting,setAdjusting]=useState<StockRow|null>(null);
 const editing=useRef(false);editing.current=!!adjusting;
 const [data,setData]=useState<WarehouseResult|null>(null);
 const [selected,setSelected]=useState<string|null>(null),[offset,setOffset]=useState(0),[history,setHistory]=useState<number[]>([]);
 const [busy,setBusy]=useState(true),[error,setError]=useState(false),[revision,setRevision]=useState(0);
 const {companyId,identityId,accessId}=scope;
 const background=useRef(false);
 useEffect(()=>{
  let active=true;const controller=new AbortController();
  const timeout=setTimeout(()=>controller.abort(),10000);
  async function load(){try{
   const query=stockQuery(selected,offset,filters);
   const response=await fetch(`/portal/physical-warehouses${query}`,{credentials:'same-origin',cache:'no-store',signal:controller.signal,headers:{'X-Vafri-Company':companyId}});
   if(!response.ok)throw new Error('unavailable');
   const result=parseWarehouses(await response.json(),{companyId,identityId,accessId},selected,offset);
   if(active)setData(result);
  }catch{if(active&&!background.current)setError(true);}finally{clearTimeout(timeout);background.current=false;if(active)setBusy(false);}}
  void load();
  // Background refresh keeps the table, page and scroll in place; a failed background check keeps the last data.
  const refresh=()=>{if(editing.current)return;background.current=true;setRevision(value=>value+1);};
  const visibility=()=>{if(!document.hidden)refresh();};
  document.addEventListener('visibilitychange',visibility);
  window.addEventListener('focus',refresh);
  const poll=setInterval(refresh,60000);
  return()=>{active=false;controller.abort();clearTimeout(timeout);clearInterval(poll);document.removeEventListener('visibilitychange',visibility);window.removeEventListener('focus',refresh);};
 },[companyId,identityId,accessId,selected,offset,revision,filters]);
 const warehouse=data?.warehouses.find(w=>w.id===selected);
 const number=(value:number)=>new Intl.NumberFormat('es-MX',{maximumFractionDigits:6}).format(value);
 return <main className={styles.page}>
  <p className={styles.eyebrow}>Inventario · {data?.canAdjust?'Ajustes con motivo':'Sólo consulta'}</p>
  <h1>Bodegas físicas</h1>
  {tabs}
  {showSupplyRequests&&<nav className={styles.notice} aria-label="Abastecimiento de rutas"><Link href="/bodegas/solicitudes">Solicitudes de mercancía →</Link><p>Revisa las solicitudes dirigidas a tus bodegas. Preparar mercancía requiere un permiso operativo adicional al acceso de consulta.</p></nav>}
  <p className={styles.intro}>{tabs?'Elige la empresa arriba: cada una tiene su propio inventario.':'Consulta las bodegas autorizadas para la empresa de tu acceso. Para consultar otra empresa, utiliza «Cambiar acceso».'}</p>
  <aside className={styles.notice}>Inventario propio por empresa. No incluye mercancía consignada. {data?.canAdjust?'Los ajustes requieren conteo y motivo.':'Este acceso es de consulta.'}</aside>
  <div className={styles.toolbar}><h2>{data?.companyName??'Consulta de inventario'}</h2><button disabled={busy||!!adjusting} onClick={()=>{setData(null);setBusy(true);setError(false);setRevision(value=>value+1);}}>{error?'Reintentar':'Actualizar'}</button></div>
  {busy&&<p role="status">Consultando Odoo…</p>}
  {error&&<p className={styles.notice} role="alert">No fue posible consultar las bodegas. Revisa tu acceso y vuelve a intentar.</p>}
  {data&&<>
   <div className={styles.grid}>{data.warehouses.map(item=><article className={styles.card} key={item.id}>
    <p className={styles.eyebrow}>{item.code}</p><h3>{item.name}</h3><p>Uso principal: {item.primaryUse||'Sin especificar'}</p>
    <p>{data.companyName}</p>{!item.configured&&<p className={styles.state}>Pendiente de configuración</p>}
    {item.configured&&<button disabled={!!adjusting} aria-pressed={selected===item.id} onClick={()=>{setData(null);setBusy(true);setError(false);setSelected(item.id);setAdjusting(null);setOffset(0);setHistory([]);setRevision(value=>value+1);}}>Consultar {item.name}</button>}
   </article>)}</div>
   {!data.warehouses.length&&<p>No hay bodegas autorizadas en este acceso.</p>}
   {warehouse?.configured&&<form className={styles.filters} onSubmit={e=>{e.preventDefault();setData(null);setBusy(true);setError(false);setOffset(0);setHistory([]);setAdjusting(null);setFilters({...draft});}}>
    <label>Buscar producto<input maxLength={100} placeholder="Clave, FMSI, nombre o marca" value={draft.q} onChange={e=>setDraft({...draft,q:e.target.value})}/></label>
    <label>Categoría<select value={draft.categoryId} onChange={e=>setDraft({...draft,categoryId:e.target.value})}><option value="">Todas</option>{data.filters.categories.map(c=><option key={c.id} value={c.id}>{c.name}</option>)}</select></label>
    <label>Marca<select value={draft.brand} onChange={e=>setDraft({...draft,brand:e.target.value})}><option value="">Todas</option>{data.filters.brands.map(b=><option key={b}>{b}</option>)}</select></label>
    <label>Disponibilidad<select value={draft.availability} onChange={e=>setDraft({...draft,availability:e.target.value})}><option value="all">Todas</option><option value="positive">Con disponible</option><option value="zero">Sin disponible</option><option value="negative">Disponible negativo</option></select></label><button disabled={!!adjusting}>Aplicar filtros</button>
   </form>}
   {warehouse&&<section className={styles.detail} aria-label="Detalle de existencias"><h2>{warehouse.name} · {data.companyName}</h2>
    {!warehouse.configured?<p>Pendiente de configuración para esta empresa.</p>:<>
     {!data.rows.length?<p>{Object.values(filters).some(v=>v&&v!=='all')?'No hay existencias que coincidan con estos filtros.':'Sin existencias en esta bodega para la empresa seleccionada.'}</p>:<>
      <p>Página {history.length+1} · Cantidades por producto, unidad y ubicación. No se presentan totales agregados.</p>
      <div className={styles.tableWrap} tabIndex={0} role="region" aria-label="Existencias por producto"><table><thead><tr><th>Producto</th><th>Unidad</th><th>Ubicación</th><th>Física</th><th>Reservada</th><th>Disponible</th>{data.canAdjust&&<th>Acciones</th>}</tr></thead><tbody>{data.rows.map((row,index)=><tr key={`${row.productId}:${row.location}:${index}`}><td><strong>{productName(row.name)}</strong><small>{[row.originalKey,row.fmsi,row.brand,row.categoryName].filter(Boolean).join(" · ")}</small></td><td>{row.uom}</td><td>{row.location}<small>{[row.lotName,row.packageName].filter(Boolean).join(" · ")}</small></td><td>{number(row.quantity)}</td><td>{number(row.reserved)}</td><td>{number(row.available)}</td>{data.canAdjust&&<td><button disabled={!!adjusting} onClick={()=>setAdjusting(row)}>Ajustar</button></td>}</tr>)}</tbody></table></div>
     </>}
     {adjusting&&data.canAdjust&&selected&&<AdjustmentForm key={adjusting.quantId} row={adjusting} warehouseId={selected} scope={scope} onCancel={()=>setAdjusting(null)} onDone={()=>{setAdjusting(null);setData(null);setBusy(true);setError(false);setRevision(v=>v+1);}}/>}
     <nav className={styles.pagination} aria-label="Páginas de existencias"><button disabled={!!adjusting||!history.length} onClick={()=>{setData(null);setBusy(true);setError(false);setOffset(history[history.length-1]);setHistory(history.slice(0,-1));}}>Página anterior</button><button disabled={!!adjusting||data.nextOffset===null} onClick={()=>{if(data.nextOffset!==null){setData(null);setBusy(true);setError(false);setHistory([...history,offset]);setOffset(data.nextOffset);}}}>Siguiente página</button></nav>
    </>}
    {data.canAdjust&&selected&&<AdjustmentHistory key={`${selected}:${revision}`} warehouseId={selected} scope={scope}/>}
   </section>}
  </>}
 </main>;
}
