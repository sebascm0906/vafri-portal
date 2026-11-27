"use client";
import {useContext,useEffect,useState,useRef} from 'react';
import {PortalScopeContext} from '@/auth/PortalGuard';
import {parseCatalogConsultation,type CatalogConsultation as Catalog} from './contract';
import {categoryOptions,brandOptions,formulaOptions,filterCatalogProducts} from './filters';
import styles from './Catalog.module.css';
export function CatalogConsultation(){
 const scope=useContext(PortalScopeContext);
 const companyId=scope?.companyId,accessId=scope?.accessId,identityId=scope?.identityId;
 const [data,setData]=useState<Catalog|null>(null),[error,setError]=useState(false),[busy,setBusy]=useState(true);
 const [revision,setRevision]=useState(0),[query,setQuery]=useState('');
 const background=useRef(false),loaded=useRef(false);
 const [category,setCategory]=useState('all'),[brand,setBrand]=useState(''),[formula,setFormula]=useState(''),[limit,setLimit]=useState(24);
 useEffect(()=>{setCategory('all');setBrand('');setFormula('');setQuery('');setLimit(24);},[companyId,accessId,identityId]);
 useEffect(()=>{setLimit(24);},[category,brand,formula,query]);
 useEffect(()=>{
  let active=true;const abort=new AbortController();const quiet=background.current;
  if(!quiet){setData(null);setError(false);setBusy(true);loaded.current=false;}
  // The full catalog takes several seconds (more right after an Odoo restart).
  const timeout=setTimeout(()=>abort.abort(),30000);
  async function load(){try{
   if(!companyId||!accessId||!identityId)throw new Error('scope');
   const response=await fetch('/portal/catalog-consultation',{credentials:'same-origin',cache:'no-store',headers:{'X-Vafri-Catalog-Batches':'1'},signal:abort.signal});
   if(!response.ok)throw new Error('unavailable');
   const result=parseCatalogConsultation(await response.json(),companyId,{accessId,identityId});
   if(active){setData(result);setError(false);loaded.current=true;}
  }catch{if(active&&(!quiet||!loaded.current))setError(true);}finally{clearTimeout(timeout);background.current=false;if(active)setBusy(false);}}
  void load();
  // Background refresh keeps the catalog in place; nothing is hidden when the tab is in the background.
  const refresh=()=>{background.current=true;setRevision(value=>value+1);};
  const visibility=()=>{if(!document.hidden)refresh();};
  document.addEventListener('visibilitychange',visibility);
  const poll=setInterval(refresh,60000);
  return()=>{active=false;abort.abort();clearTimeout(timeout);clearInterval(poll);document.removeEventListener('visibilitychange',visibility);};
 },[companyId,accessId,identityId,revision]);
 const allProducts=data?.products??[];
 const categories=categoryOptions(allProducts);
 const brands=brandOptions(allProducts,category);
 const formulas=formulaOptions(allProducts,category,brand);
 const products=filterCatalogProducts(allProducts,{category,brand,formula,query});
 const chooseCategory=(id:string)=>{setCategory(id);setBrand('');setFormula('');};
 const clearFilters=()=>{chooseCategory('all');setQuery('');};

 return <main className={styles.page}>
  <p className={styles.eyebrow}>Sólo consulta</p><h1>Catálogo de consulta</h1>
  <p>Variantes y listas de precios desde Odoo. Precio bruto de origen: lista A con IVA incluido. No es una cotización ni valida la configuración fiscal o las existencias.</p>
  {busy&&<p role="status">Consultando Odoo…</p>}
  {error&&<p role="alert">No fue posible consultar el catálogo. Revisa tu acceso y vuelve a intentar.</p>}
  <button disabled={busy} onClick={()=>setRevision(value=>value+1)}>{error?'Reintentar':'Actualizar'}</button>
  {data&&<>
   <h2>{data.company.name} · {data.priceList.name}</h2>
   <section className={styles.filters} aria-label="Filtros del catálogo">
    <h2>Explora por línea</h2>
    <div className={styles.categories}>{categories.map(item=><button key={item.id} aria-pressed={category===item.id} onClick={()=>chooseCategory(item.id)}><span>{item.label}</span><small>{item.count} productos</small></button>)}</div>
    {category!=='all'&&<>
     <p className={styles.trail}>Catálogo / {categories.find(item=>item.id===category)?.label}{brand&&` / ${brand}`}{formula&&` / ${formula}`}</p>
     {brands.length>0&&<div className={styles.facet}><h3>Marca</h3><div><button aria-pressed={!brand} onClick={()=>{setBrand('');setFormula('');}}>Todas las marcas</button>{brands.map(value=><button key={value} aria-pressed={brand===value} onClick={()=>{setBrand(value);setFormula('');}}>{value}</button>)}</div></div>}
     {brand&&formulas.length>1&&<div className={styles.facet}><h3>Fórmula</h3><div><button aria-pressed={!formula} onClick={()=>setFormula('')}>Todas las fórmulas</button>{formulas.map(value=><button key={value} aria-pressed={formula===value} onClick={()=>setFormula(value)}>{value}</button>)}</div></div>}
    </>}
    {(category!=='all'||query)&&<button className={styles.clear} onClick={clearFilters}>Limpiar filtros</button>}
   </section>
   <label className={styles.search}>Buscar producto<input value={query} onChange={event=>setQuery(event.target.value)} placeholder="Clave, FMSI, marca o medida"/></label>
   <p role="status">{products.length} variantes · MXN · Mostrando {Math.min(limit,products.length)}</p>
   <div className={styles.grid}>{products.slice(0,limit).map(product=><article key={product.id} className={styles.card}>
    <h3>{product.name}</h3>{product.variant&&product.variant.trim().toLowerCase()!=='única'&&product.variant.trim().toLowerCase()!=='unica'&&<p>{product.variant}</p>}{product.metadata&&<dl className={styles.metadata}>
     <div><dt>Clave original</dt><dd>{product.metadata.originalKey}</dd></div>
     <div><dt>FMSI</dt><dd>{product.metadata.fmsi}</dd></div>
     <div><dt>Marca</dt><dd>{product.metadata.brand}</dd></div>
     <div><dt>Fórmula</dt><dd>{product.metadata.formula}</dd></div>
     <div><dt>Medida</dt><dd>{/^(na|n\/a)$/i.test(product.metadata.measure.trim())?'No especificada':product.metadata.measure}</dd></div>
     <div><dt>Unidad</dt><dd>{product.metadata.unit==='set8'?'Juego de 8 piezas':'Pieza'}</dd></div>
    </dl>}
    {product.listPrices&&<span>Lista A</span>}<strong className={styles.price}>{product.price===null?'Precio no disponible':new Intl.NumberFormat('es-MX',{style:'currency',currency:'MXN',minimumFractionDigits:2,maximumFractionDigits:3}).format(product.price)+' MXN'}</strong>
    {product.listPrices&&<div aria-label="Listas derivadas">{(['B','C'] as const).map(code=><p key={code}>Lista {code} · {product.listPrices![code]===null?'Precio no disponible':new Intl.NumberFormat('es-MX',{style:'currency',currency:'MXN',minimumFractionDigits:2,maximumFractionDigits:3}).format(product.listPrices![code]!)+' MXN'}</p>)}</div>}
   </article>)}</div>
   {products.length>limit&&<button className={styles.more} onClick={()=>setLimit(value=>value+24)}>Mostrar más</button>}
   {!products.length&&<p>No hay productos para esta consulta.</p>}
   <section className={styles.customers}><h2>Clientes dentro de tu alcance</h2><ul>{data.customers.map(customer=><li key={customer.id}>{customer.name}</li>)}</ul>{!data.customers.length&&<p>No hay clientes autorizados dentro de tus rutas.</p>}</section>
  </>}
 </main>;
}
