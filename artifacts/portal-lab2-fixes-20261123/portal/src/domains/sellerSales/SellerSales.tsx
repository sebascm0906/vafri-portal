'use client';
import {useContext,useEffect,useMemo,useState,useSyncExternalStore} from 'react';
import {PortalScopeContext} from '@/auth/PortalGuard';
import {PortalWorkspaceContext} from '@/auth/portal-workspace-context';
import {PortalApi} from '@/auth/portal-api';
import {ERRORS,MINI_ERRORS,REASONS,OFFER_REASONS,priceReady,allowedDiscount,lineCents,listLabel,money,routeLabel,parseSales,parseWorkspace,type Customer,type Sale,type Workspace} from './contract';
import {SaleSettlementActions} from './SaleSettlement';
import {readPending,savePending,clearPending,knownRejection,matchesPending,withSaleLock} from './pending';
import s from './SellerSales.module.css';

const DAYS=['Domingo','Lunes','Martes','Miércoles','Jueves','Viernes','Sábado'];
const dayLabel=(date:string|null)=>date?`${DAYS[new Date(date+'T12:00:00').getDay()]} ${date.slice(8,10)}/${date.slice(5,7)}`:'Sin día';
const subscribe=(cb:()=>void)=>{window.addEventListener('hashchange',cb);return()=>window.removeEventListener('hashchange',cb);};
const readView=()=>window.location.hash==='#ventas'?'sales':'sell';
type Cart=Record<string,{quantity:number;discount:number}>;

export function SellerSales(){
 const scope=useContext(PortalScopeContext);
 const view=useSyncExternalStore(subscribe,readView,()=>'sell');
 const [revision,setRevision]=useState(0);
 const [loaded,setLoaded]=useState<{revision:number;scopeKey:string;data:Workspace|null;error:string}|null>(null);
 // «Inicio» opens a sale for one agenda customer with ?cliente=<id>.
 const [customerId,setCustomerId]=useState<string|null>(()=>typeof window==='undefined'?null:new URLSearchParams(window.location.search).get('cliente'));
 const scopeKey=JSON.stringify([scope?.identityId,scope?.accessId,scope?.companyId]);
 // A restored operation does not depend on a newly loaded catalog or customer prices.
 const recovered=useMemo(()=>{try{return scope?readPending(scope):null;}catch{return null;}},[scope]);
 const [resolvedRecovery,setResolvedRecovery]=useState<string|null>(null);
 const [sales,setSales]=useState<Sale[]|null>(null);
 useEffect(()=>{
  if(!scope)return;let active=true;const abort=new AbortController();const requested=revision;
  fetch('/portal/seller/workspace',{credentials:'same-origin',cache:'no-store',signal:abort.signal})
   .then(async r=>{if(!r.ok)throw new Error(String(r.status));return parseWorkspace(await r.json(),scope);})
   .then(data=>{if(active){setLoaded({revision:requested,scopeKey,data,error:''});setSales(null);}})
   .catch(()=>{if(active&&!abort.signal.aborted)setLoaded({revision:requested,scopeKey,data:null,error:'No fue posible consultar tu inventario. Revisa tu conexión e intenta de nuevo.'});});
  return()=>{active=false;abort.abort();};
 },[scope,scopeKey,revision]);
 if(!scope)return null;
 if(recovered&&resolvedRecovery!==recovered)return <RecoverSale key={`${scopeKey}:${recovered}`} scope={scope} payload={recovered} onResolved={()=>{setResolvedRecovery(recovered);setRevision(v=>v+1);}}/>;
 const current=loaded?.revision===revision&&loaded.scopeKey===scopeKey?loaded:null;
 const data=current?.data??null;
 const reload=()=>setRevision(v=>v+1);
 const customer=data?.customers.find(c=>c.id===customerId)??null;
 return <section className={s.page} aria-label="Ventas">
  <header className={s.heading}><p className={s.eyebrow}>VENTA EN RUTA</p>
   <h1>{view==='sales'?'Ventas de la carga':customer?customer.name:'Vender'}</h1>
   {data?.load&&<p className={s.hint}>{routeLabel(data.load.routeKey,data.load.routeDate)}</p>}</header>
  {!current&&<p role="status">Consultando inventario disponible…</p>}
  {current?.error&&<p role="alert" className={s.error}>{current.error} <button type="button" onClick={reload}>Reintentar</button></p>}
  {data&&data.state!=='ready'&&<div className={s.notice} role="status">{
   data.state==='no_load'?'No tienes una carga asignada en esta empresa. Cuando Almacén te asigne una y salga, aquí podrás vender.':
   data.state==='not_departed'?'Tu carga todavía no ha salido del almacén. Podrás vender en cuanto se registre la salida.':
   'Tienes más de una carga vigente en esta empresa. Avisa a Almacén para resolverlo.'}</div>}
  {data?.state==='ready'&&<>
   {customer&&<div hidden={view==='sales'}><SaleForm key={`${scopeKey}:${customer.id}:${data.catalogRevision??revision}`} data={data} customer={customer} onBack={()=>setCustomerId(null)} onSold={next=>{setSales(next);}} onReload={reload}/></div>}
   {view==='sales'?<SalesList sales={sales??data.sales} onChanged={setSales}/>:!customer&&<CustomerPicker mini={data.contract==='seller-mini/2'} customers={data.customers} onPick={setCustomerId}/>}
  </>}
 </section>;
}

function CustomerPicker({customers,onPick,mini=false}:{customers:Customer[];onPick:(id:string)=>void;mini?:boolean}){
 const [query,setQuery]=useState('');
 const groups=useMemo(()=>{const q=query.trim().toLowerCase();const map=new Map<string,Customer[]>();
  for(const c of customers.filter(c=>!q||c.name.toLowerCase().includes(q)||c.address.toLowerCase().includes(q))){const k=dayLabel(c.scheduledDate);map.set(k,[...(map.get(k)??[]),c]);}
  return [...map.entries()];},[customers,query]);
 if(!customers.length)return <p className={s.notice}>Tu ruta de esta semana no tiene clientes publicados. Pide a Gerencia que publique la semana.</p>;
 return <>
  <label className={s.search}>Buscar cliente<input value={query} maxLength={100} placeholder="Nombre o dirección" onChange={e=>setQuery(e.target.value)}/></label>
  {groups.map(([day,list])=><section key={day} className={s.day} aria-label={day}><h2>{day}</h2><ul className={s.customers}>{list.map(c=><li key={c.id}>
   <button type="button" disabled={!c.cashAllowed&&!mini} onClick={()=>onPick(c.id)}>
    <strong>{c.name}</strong><span>{c.address||'Sin dirección'}</span>
    <small className={c.cashAllowed?s.okText:s.blocked}>{c.cashAllowed?`${listLabel(c.priceList)} · ${c.accountState}`:OFFER_REASONS[c.cashReason]??REASONS[c.cashReason]??'No disponible para venta'}</small>
   </button></li>)}</ul></section>)}
 </>;
}

function SaleForm({data,customer,onBack,onSold,onReload}:{data:Workspace;customer:Customer;onBack:()=>void;onSold:(sales:Sale[])=>void;onReload:()=>void}){
 const scope=useContext(PortalScopeContext)!;
 const [cart,setCart]=useState<Cart>({}),[query,setQuery]=useState(''),[confirming,setConfirming]=useState(false),[invoice,setInvoice]=useState(customer.invoiceDefault);
 const [stale,setStale]=useState(false);
 const mini=data.contract==='seller-mini/2';
 const [busy,setBusy]=useState(false),[error,setError]=useState(''),[pending,setPending]=useState<string|null>(null),[receipt,setReceipt]=useState<string|null>(null);
 const markPending=useContext(PortalWorkspaceContext)?.setPending;
 useEffect(()=>{markPending?.(busy||!!pending);return()=>markPending?.(false);},[markPending,busy,pending]);
 const prices=new Map(customer.prices.map(p=>[p.productId,p]));
 const products=data.products.filter(p=>p.available>0&&(mini||prices.has(p.id))&&(!query.trim()||p.name.toLowerCase().includes(query.trim().toLowerCase())||p.sku.toLowerCase().includes(query.trim().toLowerCase())));
 const lines=Object.entries(cart).filter(([,l])=>l.quantity>0).map(([id,l])=>({id,...l,price:prices.get(id)!.unitPrice,name:data.products.find(p=>p.id===id)!.name,cents:lineCents(prices.get(id)!.unitPrice,l.discount,l.quantity)}));
 const total=lines.reduce((a,l)=>a+l.cents,0);
 const set=(id:string,patch:Partial<{quantity:number;discount:number}>)=>{if(busy||pending||receipt||stale)return;setCart(c=>({...c,[id]:{...(c[id]??{quantity:0,discount:0}),...patch}}));setConfirming(false);setError('');};
 async function submit(){
  if(busy||stale||!lines.length)return;setBusy(true);setError('');
  const payload=pending??JSON.stringify({operationId:crypto.randomUUID(),createdAt:new Date().toISOString().replace(/\.\d{3}Z$/,'.000Z'),customerId:customer.id,
   lines:lines.map(l=>({productId:l.id,quantity:l.quantity,discount:l.discount})),expectedTotalCents:total,invoiceRequested:invoice,...(mini?{catalogRevision:data.catalogRevision}:{})});
  try{
   await withSaleLock(scope,async()=>{
   savePending(scope,payload);setPending(payload);
   const session=await new PortalApi().restore();
   if(session.identityId!==scope.identityId||session.activeAccess?.id!==scope.accessId||String(session.activeAccess.companyId)!==scope.companyId)throw new Error('forbidden');
   const r=await fetch('/portal/seller/sales',{method:'POST',credentials:'same-origin',cache:'no-store',signal:AbortSignal.timeout(30000),
    headers:{'Content-Type':'application/json','X-Vafri-CSRF':session.csrfToken,'X-Vafri-Identity':scope.identityId,'X-Vafri-Access':scope.accessId,'X-Vafri-Company':scope.companyId},body:payload});
   const body=await r.json().catch(()=>({}));
   if(!r.ok){if(knownRejection(body?.result??body,payload)){clearPending(scope,payload);setPending(null);if((body?.result??body)?.code==='version_conflict')setStale(true);}throw new Error(body?.code||'service');}
   const result=body?.result;
   if(result?.code!=='ok'){if(knownRejection(result,payload)){clearPending(scope,payload);setPending(null);if(result?.code==='version_conflict')setStale(true);}throw new Error(result?.code||'service');}
   if(!matchesPending(payload,result))throw new Error('service');
   const names=Array.isArray(result.orderNames)?result.orderNames:result.orderName?[result.orderName]:Array.isArray(result.orderIds)?result.orderIds.map((id:unknown)=>`#${String(id)}`):[];
   if(!names.length)throw new Error('service');
   clearPending(scope,payload);setReceipt(names.join(', '));setPending(null);if(body.sales)onSold(parseSales(body.sales));
   });
  }catch(e){const code=e instanceof Error?e.message:'';setError(code==='pending_storage'?'No se puede conservar la venta de forma segura en este navegador. No se envió una operación nueva.':code==='pending_sale'?'Hay una venta pendiente. Recarga para recuperar la misma operación.':(mini?MINI_ERRORS:ERRORS)[code]??'No se confirmó la venta. Puedes reintentar la misma venta sin duplicarla.');}
  finally{setBusy(false);}
 }
 if(receipt)return <div className={s.receipt} role="status"><h2>Venta registrada</h2><p>Pedido(s) <strong>{receipt}</strong> · {money(total)} de contado.</p>
  <p className={s.hint}>La mercancía quedó reservada para esta venta. Cóbrala y entrégala con firma del cliente en <a href="#ventas">Ventas de la carga</a>.</p>
  <div className={s.actions}><button type="button" onClick={()=>{onReload();onBack();}}>Vender a otro cliente</button></div></div>;
 // The real best discount for this customer (owner 2026-11-29: no generic 19 % when no product allows it).
 const bestDiscount=customer.discountsAllowed?Math.max(0,...data.products.filter(p=>p.available>0&&priceReady(prices.get(p.id),mini)&&(!mini||p.sellable)).map(p=>allowedDiscount(prices.get(p.id)!,mini))):0;
 return <div className={s.sale}>
  <div className={s.products}>
   <button type="button" className={s.link} onClick={onBack} disabled={busy||!!pending}>← Cambiar cliente</button>
   <p className={s.hint}>{customer.address} · {listLabel(customer.priceList)} · {!customer.discountsAllowed?'Sin descuento':bestDiscount>0?`Descuento hasta ${bestDiscount}%, sin bajar del precio mínimo de cada producto`:'Sin descuento: los productos ya están en su precio mínimo'}</p>
   {mini&&!customer.cashAllowed&&<p role="status" className={s.blocked}>Sólo consulta: {OFFER_REASONS[customer.cashReason]??REASONS[customer.cashReason]??'Este cliente no tiene venta autorizada.'}</p>}
   <label className={s.search}>Buscar producto<input value={query} maxLength={100} placeholder="Nombre o clave" onChange={e=>setQuery(e.target.value)}/></label>
   <ul className={s.items}>{products.map(p=>{const line=cart[p.id];const price=prices.get(p.id);const ready=customer.cashAllowed&&priceReady(price,mini)&&(!mini||p.sellable);const reason=!customer.cashAllowed?customer.cashReason:!p.sellable&&p.blockedReason?p.blockedReason:!price?'price_unavailable':!priceReady(price,mini)?'minimum_configuration_invalid':null;return <li key={p.id}>
    <div><strong>{p.name}</strong><small>Disponibles: {p.available}{p.uom?` ${p.uom.name}`:''}</small>{mini&&!ready&&<small className={s.blocked}>{OFFER_REASONS[reason??'']??REASONS[reason??'']??'Producto pendiente de autorización comercial.'}</small>}</div>
    <span className={s.price}>{price?money(Math.round(price.unitPrice*100)):'Sin precio'}</span>
    <label className={s.qty}><span className={s.sr}>Cantidad de {p.name}</span>
     <input type="number" inputMode="numeric" min={0} max={p.available} value={line?.quantity??0} disabled={!ready||!p.available||busy||!!pending||stale}
      onChange={e=>set(p.id,{quantity:Math.max(0,Math.min(p.available,Math.floor(Number(e.target.value)||0)))})}/></label>
    {customer.discountsAllowed&&ready&&price&&<label className={s.discount}><span className={s.sr}>Descuento de {p.name}</span>
     <select value={line?.discount??0} disabled={busy||!!pending||stale} onChange={e=>set(p.id,{discount:Number(e.target.value)})}>{Array.from({length:allowedDiscount(price,mini)+1},(_,i)=><option key={i} value={i}>{i}%</option>)}</select></label>}
    {customer.discountsAllowed&&ready&&price&&allowedDiscount(price,mini)<19&&<small>Máx. {allowedDiscount(price,mini)}% por precio mínimo</small>}
   </li>;})}</ul>
   {!products.length&&<p>{query.trim()?'No hay productos disponibles que coincidan con la búsqueda.':'No hay productos con existencias disponibles en tu minialmacén.'}</p>}
  </div>
  <aside className={s.cart} aria-label="Resumen de la venta"><h2>Venta de contado</h2>
   {!lines.length?<p className={s.hint}>Agrega cantidades para armar la venta.</p>:<ul>{lines.map(l=><li key={l.id}><span>{l.quantity} × {l.name}{l.discount?` (−${l.discount}%)`:''}</span><strong>{money(l.cents)}</strong></li>)}</ul>}
   <p className={s.total}><span>Total</span><strong>{money(total)}</strong></p>
   <label className={s.invoice}><input type="checkbox" checked={invoice} disabled={busy||!!pending||stale} onChange={e=>{setInvoice(e.target.checked);setConfirming(false);}}/> Con factura{customer.invoiceDefault?' (el cliente pide factura)':''}</label>
   {error&&<p role="alert" className={s.error}>{error}{error.startsWith('Los precios')&&<button type="button" className={s.link} onClick={onReload}>Actualizar</button>}</p>}
   {!confirming&&!pending?<button type="button" disabled={!lines.length||busy||stale} onClick={()=>setConfirming(true)}>Revisar y confirmar</button>:
    <div className={s.confirm}><p>¿Confirmas la venta de contado a <strong>{customer.name}</strong> por <strong>{money(total)}</strong>, <strong>{invoice?'con factura':'sin factura'}</strong>?</p>
     <div className={s.actions}><button type="button" className={s.secondary} disabled={busy||!!pending} onClick={()=>{setConfirming(false);setPending(null);setError('');}}>Volver</button>
      <button type="button" disabled={busy||stale} onClick={()=>void submit()}>{busy?'Registrando…':pending?'Reintentar misma venta':'Confirmar venta'}</button></div></div>}
  </aside>
 </div>;
}

function SalesList({sales,onChanged}:{sales:Sale[];onChanged:(sales:Sale[])=>void}){
 if(!sales.length)return <p className={s.notice}>Todavía no hay ventas registradas en esta carga.</p>;
 const total=sales.filter(x=>x.state!=='cancel').reduce((a,x)=>a+Math.round(x.total*100),0);
 return <><p className={s.hint}>{sales.length} ventas · {money(total)}</p><ul className={s.salesList}>{sales.map(x=><li key={x.id}>
  <div><strong>{x.name}</strong> · {x.customer}<small>{new Date(x.createdAt.replace(' ','T')+'Z').toLocaleString('es-MX')}</small></div>
  <strong>{money(Math.round(x.total*100))}</strong>
  <ul>{x.lines.map((l,i)=><li key={i}>{l.quantity} × {l.product}</li>)}</ul>
  {x.document&&<p className={x.document.kind==='pending'?s.blocked:s.hint}>{/* The document and its issuer stay in the back (owner 2026-11-28): the seller sees only con/sin factura. */}{x.document.invoiceRequested?'Con factura':'Sin factura'}{x.document.kind==='pending'?' — Facturación lo revisa antes de cerrar la semana.':''}</p>}<SaleSettlementActions sale={x} onChanged={onChanged}/></li>)}</ul></>;
}

function RecoverSale({scope,payload,onResolved}:{scope:NonNullable<React.ContextType<typeof PortalScopeContext>>;payload:string;onResolved:()=>void}){
 const [busy,setBusy]=useState(false),[error,setError]=useState(''),[done,setDone]=useState(false);
 const markPending=useContext(PortalWorkspaceContext)?.setPending;
 useEffect(()=>{markPending?.(!done);return()=>markPending?.(false);},[markPending,done]);
 async function retry(){
  if(busy)return;setBusy(true);setError('');
  try{
   await withSaleLock(scope,async()=>{
   const session=await new PortalApi().restore();
   if(session.identityId!==scope.identityId||session.activeAccess?.id!==scope.accessId||String(session.activeAccess.companyId)!==scope.companyId)throw new Error('forbidden');
   const r=await fetch('/portal/seller/sales',{method:'POST',credentials:'same-origin',cache:'no-store',signal:AbortSignal.timeout(30000),headers:{'Content-Type':'application/json','X-Vafri-CSRF':session.csrfToken,'X-Vafri-Identity':scope.identityId,'X-Vafri-Access':scope.accessId,'X-Vafri-Company':scope.companyId},body:payload});
   const body=await r.json().catch(()=>({}));const result=body?.result??body;
   if(r.ok&&result.code==='ok'&&matchesPending(payload,result)){clearPending(scope,payload);setDone(true);return;}
   if(knownRejection(result,payload)){clearPending(scope,payload);setDone(true);setError(MINI_ERRORS[result.code]??'La venta no se registró. Revisa el inventario antes de volver a vender.');return;}
   throw new Error(result.code??'service');
   });
  }catch{setError('La venta sigue pendiente de confirmación. Si tu sesión venció, vuelve a ingresar con el mismo acceso y reintenta esta misma venta.');}
  finally{setBusy(false);}
 }
 return <section className={s.page}><h1>{done?'Resultado de la venta':'Venta pendiente de confirmar'}</h1>
  <p>Conservamos la operación original para consultar su resultado sin duplicarla.</p>
  {error&&<p role="alert">{error}</p>}
  {done&&!error&&<p role="status">Venta registrada. Consulta sus pedidos en Ventas de la carga.</p>}
  {done?<button type="button" onClick={onResolved}>Continuar</button>:<button type="button" disabled={busy} onClick={()=>void retry()}>{busy?'Consultando…':'Reintentar misma venta'}</button>}
 </section>;
}
