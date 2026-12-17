'use client';
import {unitLabel} from '@/lib/pieces';
import {productDisplayName} from '@/lib/product-display';
import {useContext,useEffect,useMemo,useRef,useState,useSyncExternalStore} from 'react';
import {PortalScopeContext} from '@/auth/PortalGuard';
import {PortalWorkspaceContext} from '@/auth/portal-workspace-context';
import {PortalApi,PortalError} from '@/auth/portal-api';
import {ERRORS,MINI_ERRORS,REASONS,OFFER_REASONS,DOCUMENT_LABELS,documentReason,priceReady,allowedDiscount,lineCents,listLabel,money,routeLabel,parseSales,parseWorkspace,parseCommercialWorkspace,type Customer,type Sale,type Workspace} from './contract';
import {requestInvoiceQuote,type InvoiceQuote} from './pricing';
import {parseCommercialDiscount} from './commercial-discount';
import {requestCommercialQuote,type CommercialQuote} from './commercial-pricing';
import {InvoiceQuoteSummary} from './InvoiceQuoteSummary';
import {recoverSaleResponse} from './recovery';
import {QuotationHistory} from './QuotationHistory';
import {SaleReceipt} from './SaleReceipt';
import {SaleSettlementActions} from './SaleSettlement';
import {CreditInvoices} from './CreditInvoices';
import {readPending,savePending,clearPending,knownRejection,matchesPending,withSaleLock,saleEndpoint,pendingBody,commercialPending} from './pending';
import s from './SellerSales.module.css';

const DAYS=['Domingo','Lunes','Martes','Miércoles','Jueves','Viernes','Sábado'];
const dayLabel=(date:string|null)=>date?`${DAYS[new Date(date+'T12:00:00').getDay()]} ${date.slice(8,10)}/${date.slice(5,7)}`:'Sin día';
const subscribe=(cb:()=>void)=>{window.addEventListener('hashchange',cb);return()=>window.removeEventListener('hashchange',cb);};
const readView=()=>window.location.hash==='#ventas'?'sales':window.location.hash==='#cotizaciones'?'quotations':'sell';
type Cart=Record<string,{quantity:number}>;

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
   .then(async r=>{
    if(!r.ok)throw new Error(String(r.status));const raw=await r.json();const legacy=parseWorkspace(raw,scope);
    if(raw.commercialPolicyContract===undefined&&raw.commercialPolicyRequired===undefined)return legacy;
    if(raw.commercialPolicyContract!=='commercial-policy/1'||raw.commercialPolicyRequired!==true)throw new Error('unsupported_commercial_policy');
    const response=await fetch('/portal/seller/commercial/v1/workspace',{credentials:'same-origin',cache:'no-store',signal:abort.signal});
    if(!response.ok)throw new Error(String(response.status));return parseCommercialWorkspace(await response.json(),scope);
   })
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
   <h1>{view==='sales'?'Ventas de la carga':view==='quotations'?'Cotizaciones':customer?customer.name:'Vender'}</h1>
   {data?.load&&<p className={s.hint}>{routeLabel(data.load.routeKey,data.load.routeDate)}</p>}</header>
  {!current&&<p role="status">Consultando inventario disponible…</p>}
  {current?.error&&<p role="alert" className={s.error}>{current.error} <button type="button" onClick={reload}>Reintentar</button></p>}
  {data&&data.state!=='ready'&&<div className={s.notice} role="status">{
   data.state==='no_load'?'No tienes una carga asignada en esta empresa. Cuando Almacén te asigne una y salga, aquí podrás vender.':
   data.state==='not_departed'?'Tu carga todavía no ha salido del almacén. Podrás vender en cuanto se registre la salida.':
   'Tienes más de una carga vigente en esta empresa. Avisa a Almacén para resolverlo.'}</div>}
  {data?.commercialQuotations==='commercial-quotation/1'&&<nav className={s.documentNav} aria-label="Documentos comerciales"><a href="#vender">Vender</a><a href="#ventas">Ventas</a><a href="#cotizaciones">Cotizaciones</a></nav>}
  {data?.state==='ready'&&<>
   {customer&&<div hidden={view!=='sell'}><SaleForm key={`${scopeKey}:${customer.id}:${data.catalogRevision??revision}`} data={data} customer={customer} onBack={()=>setCustomerId(null)} onSold={next=>{setSales(next);}} onReload={reload}/></div>}
   {view==='sales'?<SalesList sales={sales??data.sales} onChanged={setSales} commercial={data.commercialPolicyContract==='commercial-policy/1'}/>:view==='quotations'?data.commercialQuotations==='commercial-quotation/1'?<QuotationHistory expectedScope={data.quotationScope}/>:<p>La consulta de cotizaciones no está habilitada en este acceso.</p>:!customer&&<CustomerPicker mini={data.contract==='seller-mini/2'} customers={data.customers} onPick={setCustomerId}/>}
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
   <button type="button" disabled={!c.cashAllowed&&!mini&&!c.credit?.openInvoices.length} onClick={()=>onPick(c.id)}>
    <strong>{c.name}</strong><span>{c.address||'Sin dirección'}</span>
    <small className={c.cashAllowed?s.okText:s.blocked}>{c.cashAllowed?`${listLabel(c.priceList)} · ${c.accountState}`:OFFER_REASONS[c.cashReason]??REASONS[c.cashReason]??'No disponible para venta'}</small>
   </button></li>)}</ul></section>)}
 </>;
}

function SaleForm({data,customer,onBack,onSold,onReload}:{data:Workspace;customer:Customer;onBack:()=>void;onSold:(sales:Sale[])=>void;onReload:()=>void}){
 const scope=useContext(PortalScopeContext)!;
 const active=useRef(true);useEffect(()=>{active.current=true;return()=>{active.current=false;};},[]);
 const [legacyDiscount,setDiscount]=useState(0),[discountText,setDiscountText]=useState('0');
 const commercial=data.commercialPolicyContract==='commercial-policy/1';
 const enteredDiscount=commercial?parseCommercialDiscount(discountText):legacyDiscount;
 const discount=enteredDiscount??0;
 const [cart,setCart]=useState<Cart>({}),[query,setQuery]=useState(''),[confirming,setConfirming]=useState(false),[invoice,setInvoice]=useState(customer.invoiceDefault);
 const creditInfo=customer.credit;const canCredit=!!creditInfo?.allowed&&customer.cashAllowed;
 const [credit,setCredit]=useState(false);
 const [stale,setStale]=useState(false);
 const mini=data.contract==='seller-mini/2';
 const priced=data.pricingContract==='seller-invoice-price/2'||commercial;
 const [quote,setQuote]=useState<InvoiceQuote|CommercialQuote|null>(null),[quoting,setQuoting]=useState(false),[expiredQuote,setExpiredQuote]=useState<string|null>(null);
 const quoteRequest=useRef<AbortController|null>(null);
 useEffect(()=>()=>quoteRequest.current?.abort(),[]);
 useEffect(()=>{if(!quote)return;const timer=setTimeout(()=>setExpiredQuote(quote.quoteId),Math.max(0,Date.parse(quote.expiresAt)-Date.now()));return()=>clearTimeout(timer);},[quote]);
 const [busy,setBusy]=useState(false),[error,setError]=useState(''),[pending,setPending]=useState<string|null>(null),[receipt,setReceipt]=useState<string|null>(null);
 const [receiptOperation,setReceiptOperation]=useState<string|null>(null);
 const markPending=useContext(PortalWorkspaceContext)?.setPending;
 useEffect(()=>{markPending?.(busy||!!pending);return()=>markPending?.(false);},[markPending,busy,pending]);
 const prices=new Map(customer.prices.map(p=>[p.productId,p]));
 const products=data.products.filter(p=>p.available>0&&(mini||prices.has(p.id))&&(!query.trim()||p.name.toLowerCase().includes(query.trim().toLowerCase())||p.sku.toLowerCase().includes(query.trim().toLowerCase())));
 const lines=Object.entries(cart).filter(([,l])=>l.quantity>0).map(([id,l])=>({id,...l,discount,price:prices.get(id)!.unitPrice,name:productDisplayName(data.products.find(p=>p.id===id)!.name,data.products.find(p=>p.id===id)!.sku),cents:lineCents(prices.get(id)!.unitPrice,discount,l.quantity)}));
 const discountMaximum=customer.discountsAllowed&&lines.length?Math.min(...lines.map(l=>commercial?prices.get(l.id)!.maxDiscount??0:allowedDiscount(prices.get(l.id)!,mini))):0;
 const discountInvalid=enteredDiscount===null||discount>discountMaximum||(!commercial&&!Number.isInteger(discount))||discount<0;
 // Document preview comes from the server option for THIS customer/offer and invoice choice; the quote is final authority.
 const optionKey=invoice?'withCustomerInvoice':'withoutCustomerInvoice';
 const lineOptions=commercial?lines.map(l=>({name:l.name,option:prices.get(l.id)?.documentOptions?.[optionKey]})):[];
 const blockedLines=lineOptions.filter(x=>!x.option?.allowed);
 const previewKinds=new Set(lineOptions.flatMap(x=>x.option?.allowed?[x.option.kind]:[]));
 const documentBlocked=blockedLines.length>0;
 const mixedDocuments=commercial&&!documentBlocked&&previewKinds.size>1;
 const commercialQuote=quote?.contract==='seller-commercial-price/1'?quote:null;
 const documentClass=commercialQuote?.documentClass??(commercial&&!documentBlocked&&previewKinds.size===1?[...previewKinds][0]:null);
 const quotation=commercial&&documentClass==='quotation';
 const mandatoryInvoice=commercial&&!invoice&&documentClass==='invoice';
 const discountLimiters=commercial&&enteredDiscount!==null&&discount>discountMaximum?lines.filter(l=>!customer.discountsAllowed||(prices.get(l.id)!.maxDiscount??0)<discount).map(l=>l.name):[];
 const total=priced?(quote?.totalCents??0):lines.reduce((a,l)=>a+l.cents,0);
 const overCredit=credit&&creditInfo?.availableCents!=null&&total>creditInfo.availableCents;
 const quoteExpired=!!quote&&expiredQuote===quote.quoteId;
 const set=(id:string,patch:Partial<{quantity:number}>)=>{if(busy||quoting||pending||receipt||stale)return;setQuote(null);setCart(c=>({...c,[id]:{...(c[id]??{quantity:0}),...patch}}));setConfirming(false);setError('');};
 async function review(){
  if(busy||quoting||pending||stale||!lines.length||discountInvalid||mixedDocuments||documentBlocked)return;
  if(!priced){setConfirming(true);return;}
  const controller=new AbortController();quoteRequest.current=controller;setQuoting(true);setError('');setQuote(null);setConfirming(false);
  try{const next=await (commercial?requestCommercialQuote:requestInvoiceQuote)(scope,{customerId:customer.id,catalogRevision:data.catalogRevision!,invoiceRequested:invoice,lines:lines.map(l=>({productId:l.id,quantity:l.quantity,discount:l.discount})),...(credit?{paymentMode:'credit' as const}:{})},controller.signal);
   if(!controller.signal.aborted){setQuote(next);setExpiredQuote(null);setConfirming(true);}
  }catch(e){if(!controller.signal.aborted)setError((commercial&&e instanceof PortalError?QUOTE_ERRORS[e.code]:undefined)??'No se pudo cotizar la venta. Revisa tu conexión y vuelve a calcular el importe.');}
  finally{if(!controller.signal.aborted){quoteRequest.current=null;setQuoting(false);}}
 }
 async function submit(){
  if(busy||stale||!lines.length||mixedDocuments||documentBlocked||quotation||(!pending&&overCredit)||(commercialQuote&&commercialQuote.documentClass!=='invoice'&&commercialQuote.documentClass!=='note')||(!pending&&discountInvalid))return;
  // Event-handler deadline check also covers throttled background-tab timers.
  // eslint-disable-next-line react-hooks/purity
  if(priced&&!pending&&(!quote||quoteExpired||Date.parse(quote.expiresAt)<=Date.now())){if(quote)setExpiredQuote(quote.quoteId);return;}
  setBusy(true);setError('');
  const rawPayload=pending?null:JSON.stringify(priced?{operationId:crypto.randomUUID(),createdAt:new Date().toISOString().replace(/\.\d{3}Z$/,'.000Z'),quoteId:quote!.quoteId,expectedTotalCents:quote!.totalCents}:{operationId:crypto.randomUUID(),createdAt:new Date().toISOString().replace(/\.\d{3}Z$/,'.000Z'),customerId:customer.id,
   lines:lines.map(l=>({productId:l.id,quantity:l.quantity,discount:l.discount})),expectedTotalCents:total,invoiceRequested:invoice,...(mini?{catalogRevision:data.catalogRevision}:{}),...(credit?{paymentMode:'credit'}:{})});
  const payload=pending??(commercial?commercialPending(rawPayload!):rawPayload!);
  try{
   await withSaleLock(scope,async()=>{
   if(!active.current)return;
   savePending(scope,payload);setPending(payload);
   const session=await new PortalApi().restore();
   if(!active.current)return;
   if(session.identityId!==scope.identityId||session.activeAccess?.id!==scope.accessId||String(session.activeAccess.companyId)!==scope.companyId)throw new Error('forbidden');
   const r=await fetch(saleEndpoint(payload),{method:'POST',credentials:'same-origin',cache:'no-store',signal:AbortSignal.timeout(30000),
    headers:{'Content-Type':'application/json','X-Vafri-CSRF':session.csrfToken,'X-Vafri-Identity':scope.identityId,'X-Vafri-Access':scope.accessId,'X-Vafri-Company':scope.companyId},body:pendingBody(payload)});
   const body=await r.json().catch(()=>({}));
   if(!active.current)return;
   if(!r.ok){if(knownRejection(body?.result??body,payload,r.status)){clearPending(scope,payload);setPending(null);if(priced){setQuote(null);setConfirming(false);}if(['version_conflict','commercial_policy_required','quotation_only'].includes((body?.result??body)?.code))setStale(true);}throw new Error(body?.result?.code||body?.code||'service');}
   const result=body?.result;
   if(result?.code!=='ok'){if(knownRejection(result,payload,r.status)){clearPending(scope,payload);setPending(null);if(priced){setQuote(null);setConfirming(false);}if(['version_conflict','commercial_policy_required','quotation_only'].includes(result?.code))setStale(true);}throw new Error(result?.code||'service');}
   if(!matchesPending(payload,result))throw new Error('service');
   const names=Array.isArray(result.orderNames)?result.orderNames:result.orderName?[result.orderName]:Array.isArray(result.orderIds)?result.orderIds.map((id:unknown)=>`#${String(id)}`):[];
   if(!names.length)throw new Error('service');
   clearPending(scope,payload);setReceiptOperation(result.operationId??null);setReceipt(names.join(', '));setPending(null);if(body.sales)onSold(parseSales(body.sales));
   });
  }catch(e){if(!active.current)return;const code=e instanceof Error?e.message:'';setError(code==='pending_storage'?'No se puede conservar la venta de forma segura en este navegador. No se envió una operación nueva.':code==='pending_sale'?'Hay una venta pendiente. Recarga para recuperar la misma operación.':({pricing_quote_expired:'La cotización venció. Revisa de nuevo la venta.',pricing_routing_incomplete:'La facturación de esta venta requiere revisión comercial.',pricing_tax_unsupported:'La configuración de impuestos requiere revisión.',pricing_rounding_unsupported:'No se pudo confirmar el redondeo del importe. Revisa la configuración.'} as Record<string,string>)[code]??(mini?MINI_ERRORS:ERRORS)[code]??'No se confirmó la venta. Puedes reintentar la misma venta sin duplicarla.');}
  finally{if(active.current)setBusy(false);}
 }
 if(receipt)return <div className={s.receipt} role="status"><h2>Venta registrada</h2><p>Pedido(s) <strong>{receipt}</strong> · {money(total)} {credit?'a crédito':'de contado'}.</p>
  {receiptOperation&&<SaleReceipt operationId={receiptOperation}/>}
  <p className={s.hint}>{credit?<>La mercancía quedó reservada. Entrégala con firma del cliente en <a href="#ventas">Ventas de la carga</a>; Facturación cobra la factura a crédito.</>:<>La mercancía quedó reservada para esta venta. Cóbrala y entrégala (sólo se da de recibido) en <a href="#ventas">Ventas de la carga</a>.</>}</p>
  <div className={s.actions}><button type="button" onClick={()=>{onReload();onBack();}}>Vender a otro cliente</button></div></div>;
 return <div className={s.sale}>
  <div className={s.products}>
   <button type="button" className={s.link} onClick={onBack} disabled={busy||quoting||!!pending}>← Cambiar cliente</button>
   <p className={s.hint}>{customer.address} · {listLabel(customer.priceList)} · {!customer.discountsAllowed?'Sin descuento':'Descuento uniforme, sujeto al precio mínimo de cada producto'}</p>
   {!!customer.credit?.openInvoices.length&&<CreditInvoices invoices={customer.credit.openInvoices} onCollected={()=>{}}/>}
   {mini&&!customer.cashAllowed&&<p role="status" className={s.blocked}>Sólo consulta: {OFFER_REASONS[customer.cashReason]??REASONS[customer.cashReason]??'Este cliente no tiene venta autorizada.'}</p>}
   <label className={s.search}>Buscar producto<input value={query} maxLength={100} placeholder="Nombre o clave" onChange={e=>setQuery(e.target.value)}/></label>
   <ul className={s.items}>{products.map(p=>{const displayName=productDisplayName(p.name,p.sku);const line=cart[p.id];const price=prices.get(p.id);const options=price?.documentOptions;const option=options?.[optionKey];const ready=customer.cashAllowed&&priceReady(price,mini)&&(!mini||p.sellable)&&(!commercial||!!options&&(options.withCustomerInvoice.allowed||options.withoutCustomerInvoice.allowed));const reason=!customer.cashAllowed?customer.cashReason:!p.sellable&&p.blockedReason?p.blockedReason:!price?(customer.blockedOffers?.find(b=>b.productId===p.id)?.code??'price_unavailable'):!priceReady(price,mini)?'minimum_configuration_invalid':null;return <li key={p.id}>
    <div><strong>{displayName}</strong>{p.sku&&<small>{p.sku}</small>}{commercial&&price&&<small>{option?.allowed?`${DOCUMENT_LABELS[option.kind]}${!invoice&&option.kind==='invoice'?' obligatoria':''}`:`${invoice?'Con':'Sin'} factura no disponible: ${documentReason(option?.reason)}`}{price.priceListCode?` · Lista ${price.priceListCode}`:''}</small>}{mini&&ready&&commercial&&!option?.allowed&&<small className={s.blocked}>Cambia la opción de factura o quita el producto para continuar.</small>}<small>Disponibles: {p.available} {unitLabel(p.uom?.name)}</small>{mini&&!ready&&<small className={s.blocked}>{OFFER_REASONS[reason??'']??REASONS[reason??'']??'Producto pendiente de autorización comercial.'}</small>}</div>
    <span className={s.price}>{price?money(Math.round(price.unitPrice*100)):'Sin precio'}</span>
    <label className={s.qty}><span className={s.sr}>Cantidad de {displayName}</span>
     <input type="number" inputMode="numeric" min={0} step={1} max={p.available} value={line?.quantity??0} disabled={!ready||!p.available||busy||quoting||!!pending||stale}
      onChange={e=>set(p.id,{quantity:Math.max(0,Math.min(p.available,Math.floor(Number(e.target.value)||0)))})}/></label>
    {customer.discountsAllowed&&ready&&price&&(commercial?(price.maxDiscount??0)<27.1:allowedDiscount(price,mini)<19)&&<small>Máx. {commercial?price.maxDiscount:allowedDiscount(price,mini)}% {commercial?'permitido':'por precio mínimo'}</small>}
   </li>;})}</ul>
   {!products.length&&<p>{query.trim()?'No hay productos disponibles que coincidan con la búsqueda.':'No hay productos con existencias disponibles en tu minialmacén.'}</p>}
  </div>
  <aside className={s.cart} aria-label="Resumen de la venta"><h2>{credit?'Venta a crédito':'Venta de contado'}</h2>
   {canCredit&&<fieldset className={s.methods} disabled={busy||quoting||!!pending||stale}><legend>Forma de pago</legend>
    <label><input type="radio" name="paymentMode" checked={!credit} onChange={()=>{setCredit(false);setQuote(null);setConfirming(false);setError('');}}/> Contado</label>
    <label><input type="radio" name="paymentMode" checked={credit} onChange={()=>{setCredit(true);setInvoice(true);setQuote(null);setConfirming(false);setError('');}}/> Crédito{creditInfo?.availableCents!=null?` · disponible ${money(creditInfo.availableCents)}`:''}</label>
   </fieldset>}
   {credit&&<p className={s.hint}>A crédito: siempre con factura, plazo por semáforo (90 días o más bloquea).</p>}
   {overCredit&&<p role="alert" className={s.error}>La venta supera el crédito disponible ({money(creditInfo!.availableCents!)}). Reduce la venta o cóbrala de contado.</p>}
   {commercial?<label className={s.discount}>Descuento de la operación<input type="text" inputMode="decimal" value={discountText} maxLength={7} disabled={!lines.length||!customer.discountsAllowed||busy||quoting||!!pending||stale} onChange={e=>{if(busy||quoting||pending||receipt||stale)return;setDiscountText(e.target.value);setQuote(null);setConfirming(false);setError('');}}/></label>:
<label className={s.discount}>Descuento de la nota<select value={discount} disabled={!lines.length||!customer.discountsAllowed||busy||quoting||!!pending||stale} onChange={e=>{if(busy||quoting||pending||receipt||stale)return;const value=Number(e.target.value);if(!Number.isInteger(value)||value<0||value>discountMaximum)return;setDiscount(value);setQuote(null);setConfirming(false);setError('');}}>
    {Array.from({length:discountMaximum+1},(_,i)=><option key={i} value={i}>{i}%</option>)}
    {discount>discountMaximum&&<option value={discount} disabled>{discount}% · requiere revisión</option>}
   </select></label>}
   {!!lines.length&&<p className={s.hint}>{commercial?`Un solo descuento para toda la operación, con hasta cuatro decimales. Máximo permitido: ${discountMaximum}%.`:`Mismo porcentaje en todas las partidas. Máximo permitido para esta nota: ${discountMaximum}%.`}</p>}
   {discountInvalid&&<p role="alert" className={s.error}>{commercial?enteredDiscount===null?`Captura un porcentaje con hasta cuatro decimales (por ejemplo 7.1234). Máximo permitido: ${discountMaximum}%.`:!customer.discountsAllowed?'Este cliente no tiene descuento autorizado. Deja el descuento en 0 para continuar.':`El descuento de ${discountText.trim()}% supera el máximo permitido (${discountMaximum}%) por: ${discountLimiters.join(', ')}. No se ajustó automáticamente; corrígelo para continuar.`:`El descuento elegido supera el máximo de ${discountMaximum}% permitido por los productos seleccionados. Elige un descuento válido para continuar.`}</p>}

   {commercial&&documentBlocked&&!!lines.length&&<p role="alert" className={s.error}>No se puede continuar {invoice?'con':'sin'} factura: {blockedLines.map(x=>`${x.name} (${documentReason(x.option?.reason)})`).join('; ')}. Cambia la opción de factura o quita esos productos; no se registrará una parte de la operación.</p>}
   {mixedDocuments&&<p role="alert" className={s.error}>Estos productos requieren documentos distintos ({[...previewKinds].map(k=>DOCUMENT_LABELS[k]).join(', ')}). Sepáralos en operaciones distintas; no se registrará una parte del carrito.</p>}
   {mandatoryInvoice&&<p role="status" className={s.blocked}>Este cliente requiere factura: la operación se emitirá con factura aunque no se haya solicitado.</p>}
   {!lines.length?<p className={s.hint}>Agrega cantidades para armar la venta.</p>:<ul>{lines.map(l=><li key={l.id}><span>{l.quantity} × {l.name}{l.discount?` (−${l.discount}%)`:''}</span>{!priced&&<strong>{money(l.cents)}</strong>}</li>)}</ul>}
   {priced?(quote?<InvoiceQuoteSummary quote={quote} productNames={Object.fromEntries(data.products.map(p=>[p.id,productDisplayName(p.name,p.sku)]))}/>:<p className={s.hint}>Revisa la venta para consultar el importe comercial, el IVA adicional por factura y el total.</p>):<p className={s.total}><span>Total</span><strong>{money(total)}</strong></p>}
   <label className={s.invoice}><input type="checkbox" checked={invoice} disabled={busy||quoting||!!pending||stale||credit} onChange={e=>{setInvoice(e.target.checked);setQuote(null);setConfirming(false);}}/> Con factura{customer.invoiceDefault?' (el cliente pide factura)':''}</label>
   {error&&<p role="alert" className={s.error}>{error}{(stale||error.startsWith('Los precios'))&&<button type="button" className={s.link} onClick={onReload}>Actualizar</button>}</p>}
   {priced&&quoteExpired&&!pending&&<p role="status">La cotización venció. Revisa nuevamente el importe antes de confirmar.</p>}
   {quotation&&quote&&!quoteExpired?<p role="status">Importe calculado. La cotización aún no está guardada ni reserva mercancía.</p>:(!confirming||quoteExpired)&&!pending?<button type="button" disabled={!lines.length||busy||quoting||stale||discountInvalid||mixedDocuments||documentBlocked} onClick={()=>void review()}>{quoting?'Cotizando…':quotation?'Calcular cotización':documentClass==='invoice'?'Revisar venta con factura':documentClass==='note'?'Revisar venta con nota':'Revisar y confirmar'}</button>:
    <div className={s.confirm}><p>¿Confirmas la venta {credit?'a crédito':'de contado'} a <strong>{customer.name}</strong> por <strong>{money(total)}</strong>, <strong>{commercialQuote?commercialQuote.documentClass==='invoice'?(commercialQuote.invoiceRequested?'con factura':'con factura obligatoria'):'sin factura, con nota de venta':(priced?quote?.invoiceEffective:invoice)?'con factura':'sin factura'}</strong>?</p>
     <div className={s.actions}><button type="button" className={s.secondary} disabled={busy||!!pending} onClick={()=>{setConfirming(false);setPending(null);setError('');}}>Volver</button>
      <button type="button" disabled={busy||stale||(!pending&&(discountInvalid||overCredit))} onClick={()=>void submit()}>{busy?'Registrando…':pending?'Reintentar misma venta':commercialQuote?.documentClass==='invoice'?'Confirmar venta con factura':commercialQuote?.documentClass==='note'?'Confirmar venta con nota':'Confirmar venta'}</button></div></div>}
  </aside>
 </div>;
}

function SalesList({sales,onChanged,commercial=false}:{sales:Sale[];onChanged:(sales:Sale[])=>void;commercial?:boolean}){
 if(!sales.length)return <p className={s.notice}>Todavía no hay ventas registradas en esta carga.</p>;
 const total=sales.filter(x=>x.state!=='cancel').reduce((a,x)=>a+Math.round(x.total*100),0);
 return <><p className={s.hint}>{sales.length} ventas · {money(total)}</p><ul className={s.salesList}>{sales.map(x=><li key={x.id}>
  <div><strong>{x.name}</strong> · {x.customer}<small>{new Date(x.createdAt.replace(' ','T')+'Z').toLocaleString('es-MX')}</small></div>
  <strong>{money(Math.round(x.total*100))}</strong>
  <ul>{x.lines.map((l,i)=><li key={i}>{l.quantity} × {l.product}</li>)}</ul>
  {x.document&&commercial?<CommercialDocument document={x.document}/>:x.document&&<p className={x.document.kind==='pending'?s.blocked:s.hint}>{/* The document and its issuer stay in the back (owner 2026-11-28): the seller sees only con/sin factura. */}{x.document.invoiceRequested?'Con factura':'Sin factura'}{x.document.kind==='pending'?' — Facturación lo revisa antes de cerrar la semana.':''}</p>}{x.settlement&&<SaleReceipt key={x.settlement.operationId} operationId={x.settlement.operationId}/>}<SaleSettlementActions sale={x} onChanged={onChanged}/></li>)}</ul></>;
}

const QUOTE_ERRORS:Record<string,string>={
 mixed_request_classes:'Estos productos requieren documentos distintos (factura, nota o cotización). Sepáralos en operaciones distintas.',
 pricing_routing_incomplete:'La facturación de esta operación requiere revisión comercial. No se registró nada.',
 uniform_discount_required:'Usa un solo descuento para toda la operación.',
 minimum_configuration_invalid:'El descuento deja algún producto por debajo de su precio mínimo. Corrige el descuento.',
 commercial_policy_required:'La política comercial cambió. Actualiza y revisa de nuevo la operación.',
 version_conflict:'Los precios o las existencias cambiaron. Actualiza y revisa la venta antes de confirmar.',
};

/** Commercial sales: the routed document decides con/sin factura; a missing draft is pending, never issued. */
function CommercialDocument({document}:{document:NonNullable<Sale['document']>}){
 if(document.kind==='pending')return <p className={s.blocked}>{document.invoiceRequested?'Con factura':'Sin factura'} — Facturación lo revisa antes de cerrar la semana.</p>;
 if(document.kind!=='fv_invoice')return <p className={s.hint}>{document.kind==='fv_quote'?'Cotización':'Sin factura'}</p>;
 const draft=document.invoiceDraft;
 return <p className={draft===null?s.blocked:s.hint}>Con factura{document.invoiceRequested?'':' (obligatoria para este cliente)'}{draft===null?' — factura pendiente de generar; Facturación la revisa.':draft?' — factura en borrador, aún sin timbrar.':''}</p>;
}

function RecoverSale({scope,payload,onResolved}:{scope:NonNullable<React.ContextType<typeof PortalScopeContext>>;payload:string;onResolved:()=>void}){
 const [busy,setBusy]=useState(false),[error,setError]=useState(''),[done,setDone]=useState(false);
 const [receiptOperation,setReceiptOperation]=useState<string|null>(null);
 const markPending=useContext(PortalWorkspaceContext)?.setPending;
 useEffect(()=>{markPending?.(!done);return()=>markPending?.(false);},[markPending,done]);
 async function retry(){
  if(busy)return;setBusy(true);setError('');
  try{
   await withSaleLock(scope,async()=>{
   const session=await new PortalApi().restore();
   if(session.identityId!==scope.identityId||session.activeAccess?.id!==scope.accessId||String(session.activeAccess.companyId)!==scope.companyId)throw new Error('forbidden');
   const r=await recoverSaleResponse(payload,{'Content-Type':'application/json','X-Vafri-CSRF':session.csrfToken,'X-Vafri-Identity':scope.identityId,'X-Vafri-Access':scope.accessId,'X-Vafri-Company':scope.companyId});
   const body=await r.json().catch(()=>({}));const result=body?.result??body;
   if(r.ok&&result.code==='ok'&&matchesPending(payload,result)){clearPending(scope,payload);setReceiptOperation(result.operationId??null);setDone(true);return;}
   if(knownRejection(result,payload,r.status)){clearPending(scope,payload);setDone(true);setError(MINI_ERRORS[result.code]??'La venta no se registró. Revisa el inventario antes de volver a vender.');return;}
   throw new Error(result.code??'service');
   });
  }catch{setError('La venta sigue pendiente de confirmación. Si tu sesión venció, vuelve a ingresar con el mismo acceso y reintenta esta misma venta.');}
  finally{setBusy(false);}
 }
 return <section className={s.page}><h1>{done?'Resultado de la venta':'Venta pendiente de confirmar'}</h1>
  <p>Conservamos la operación original para consultar su resultado sin duplicarla.</p>
  {error&&<p role="alert">{error}</p>}
  {done&&!error&&<p role="status">Venta registrada. Consulta sus pedidos en Ventas de la carga.</p>}
  {done&&!error&&receiptOperation&&<SaleReceipt operationId={receiptOperation}/>}
  {done?<button type="button" onClick={onResolved}>Continuar</button>:<button type="button" disabled={busy} onClick={()=>void retry()}>{busy?'Consultando…':'Reintentar misma venta'}</button>}
 </section>;
}
