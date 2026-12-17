import type {PortalScope} from '@/auth/portal-api';
import {parseSettlement,type SaleSettlement} from './settlement';
import {parseDocumentOptions,type DocumentOptions} from './document-routing';

export type Price={productId:string;unitPrice:number;minimumGross:string;maxDiscount?:number;priceListCode?:'A'|'B'|'C';policyRevision?:string;documentOptions?:DocumentOptions};
export type Customer={id:string;name:string;address:string;scheduledDate:string|null;sequence:number|null;kind:string;priceList:string;
 accountState:string;agingState:string;cashAllowed:boolean;cashReason:string;discountsAllowed:boolean;prices:Price[];invoiceDefault:boolean;blockedOffers?:{productId:string;code:string}[];credit?:CustomerCredit};
/** Server credit decision (vafri_credit_sale). Absent on older servers: cash only. */
export type CreditInvoice={invoiceId:number;name:string;issueDate:string|null;ageDays:number|null;residualCents:number;collectionPending:boolean};
export type CustomerCredit={allowed:boolean;reason:string;availableCents:number|null;limitCents:number|null;termDays:number;requiresInvoice:boolean;openInvoices:CreditInvoice[]};
export type Product={id:string;sku:string;name:string;loaded:number;available:number;uom?:{id:string;name:string;rounding:number;step:number};sellable?:boolean;blockedReason?:string|null;commercialLine?:'clutch_paste'|'pasta_tacon'|'tacon'|'miscellaneous'|null};
/** invoiceDraft: undefined = not reported (legacy wire); null = draft not created yet, never an issued invoice. */
export type InvoiceDraft={id:string;state:string;total:number};
export type SaleDocument={kind:'fv_invoice'|'rif_note'|'fv_quote'|'pending';label:string;invoiceRequested:boolean;issuer:string;pendingCode:string;invoiceDraft?:InvoiceDraft|null};
export type Sale={id:string;name:string;customer:string;total:number;state:string;createdAt:string;lines:{product:string;quantity:number;total:number}[];settlement:SaleSettlement|null;document:SaleDocument|null;paymentMode?:'cash'|'credit'};
export type Workspace={commercialQuotations?:'commercial-quotation/1';quotationScope?:{identityId:string;journeyId:string;companyIds:string[]};commercialPolicyContract?:'commercial-policy/1';pricingContract?:'seller-invoice-price/2'|'seller-commercial-price/1';pricingRequired?:boolean;contract?:'seller-mini/2';catalogRevision?:string;state:'ready'|'no_load'|'multiple_loads'|'not_departed';companyName:string;sellerName:string;
 load:{id:string;routeKey:string;routeDate:string;state:string}|null;customers:Customer[];products:Product[];sales:Sale[]};

const bad=()=>new Error('Respuesta de ventas no válida.');
const obj=(v:unknown):Record<string,unknown>=>{if(!v||typeof v!=='object'||Array.isArray(v))throw bad();return v as Record<string,unknown>;};
const str=(v:unknown,empty=true):string=>{if(typeof v!=='string'||(!empty&&!v.trim()))throw bad();return v;};
const opt=(v:unknown):string=>v===undefined||v===null?'':str(v);
const num=(v:unknown):number=>{if(typeof v!=='number'||!Number.isFinite(v))throw bad();return v;};
const list=(v:unknown):unknown[]=>{if(!Array.isArray(v))throw bad();return v;};
const bool=(v:unknown):boolean=>{if(typeof v!=='boolean')throw bad();return v;};
const KINDS=['fv_invoice','rif_note','fv_quote','pending'];
const parseDocument=(v:unknown):SaleDocument|null=>{if(v===undefined||v===null)return null;const d=obj(v);const kind=str(d.kind);if(!KINDS.includes(kind))throw bad();
 return {kind:kind as SaleDocument['kind'],label:str(d.label,false),invoiceRequested:bool(d.invoiceRequested),issuer:opt(d.issuer),pendingCode:opt(d.pendingCode),...(Object.hasOwn(d,'invoiceDraft')?{invoiceDraft:invoiceDraft(d.invoiceDraft)}:{})};};
/** Lenient on purpose: an unreadable draft reference degrades to pending, never to issued, and never breaks legacy sales. */
function invoiceDraft(v:unknown):InvoiceDraft|null{
 if(!v||typeof v!=='object'||Array.isArray(v))return null;const d=v as Record<string,unknown>;
 return typeof d.id==='string'&&d.id&&typeof d.state==='string'&&d.state&&typeof d.total==='number'&&Number.isFinite(d.total)?{id:d.id,state:d.state,total:d.total}:null;
}
export function parseSales(v:unknown):Sale[]{return list(v).map(x=>{const s=obj(x);return {id:str(s.id,false),name:str(s.name,false),customer:str(s.customer),total:num(s.total),state:str(s.state),createdAt:str(s.createdAt),
 lines:list(s.lines).map(y=>{const l=obj(y);return {product:str(l.product),quantity:num(l.quantity),total:num(l.total)};}),settlement:parseSettlement(s),document:parseDocument(s.document),paymentMode:s.paymentMode==='credit'?'credit':'cash'};});}
export function parseWorkspace(v:unknown,scope:PortalScope):Workspace{return parseWorkspaceData(v,scope,false);}
export function parseCommercialWorkspace(v:unknown,scope:PortalScope):Workspace{return parseWorkspaceData(v,scope,true);}
function parseWorkspaceData(v:unknown,scope:PortalScope,commercial:boolean):Workspace{
 const b=obj(v);if(b.identityId!==scope.identityId||b.accessId!==scope.accessId||b.companyId!==scope.companyId)throw bad();
 const mini=b.contract==='seller-mini/2';
 if(b.contract!==undefined&&!mini)throw bad();
 if(commercial&&(b.commercialPolicyContract!=='commercial-policy/1'||b.commercialPolicyRequired!==true||b.pricingRequired!==true))throw bad();
 const hasPricing=Object.hasOwn(b,'pricingContract')||Object.hasOwn(b,'pricingRequired');
 if(hasPricing&&(!mini||b.pricingContract!==(commercial?'seller-commercial-price/1':'seller-invoice-price/2')||typeof b.pricingRequired!=='boolean'))throw bad();
 const catalogRevision=mini?str(b.catalogRevision,false):undefined;
 if(mini&&!/^[a-f0-9]{64}$/.test(catalogRevision!))throw bad();
 const state=str(b.state);if(!['ready','no_load','multiple_loads','not_departed'].includes(state))throw bad();
 const load=b.load===null||b.load===undefined?null:(()=>{const l=obj(b.load);return {id:str(l.id,false),routeKey:str(l.routeKey),routeDate:str(l.routeDate),state:str(l.state)};})();
 return {...(commercial?quotationCapability(b,scope):{}),...(commercial?{commercialPolicyContract:'commercial-policy/1' as const}:{}),...(hasPricing?{pricingContract:(commercial?'seller-commercial-price/1':'seller-invoice-price/2') as Workspace['pricingContract'],pricingRequired:bool(b.pricingRequired)}:{}),...(mini?{contract:'seller-mini/2' as const,catalogRevision}:{}),state:state as Workspace['state'],companyName:str(b.companyName,false),sellerName:opt(b.sellerName),load,
  customers:list(b.customers).map(x=>{const c=obj(x);return {id:str(c.id,false),name:str(c.name,false),address:opt(c.address),
   scheduledDate:c.scheduledDate===null||c.scheduledDate===undefined?null:str(c.scheduledDate),sequence:c.sequence===null||c.sequence===undefined?null:num(c.sequence),
   kind:opt(c.kind),priceList:opt(c.priceList),accountState:opt(c.accountState),agingState:opt(c.agingState),cashAllowed:bool(c.cashAllowed),cashReason:opt(c.cashReason),
   discountsAllowed:bool(c.discountsAllowed),prices:list(c.prices).map(y=>{const p=obj(y);return {productId:str(p.productId,false),unitPrice:num(p.unitPrice),minimumGross:str(p.minimumGross),...(mini?{maxDiscount:commercial?commercialLimit(p.maxDiscount):discountLimit(p.maxDiscount),...(commercial?commercialPrice(p):{})}:{})};}),
   invoiceDefault:c.invoiceDefault===undefined?false:bool(c.invoiceDefault),...(c.credit&&typeof c.credit==='object'?{credit:parseCredit(c.credit)}:{}),...(commercial?blockedOffers(c.blockedOffers):{})};}),
  products:parseProducts(b.products,mini).map((p,i)=>commercial?{...p,...commercialProduct(obj(list(b.products)[i]))}:p),
  sales:parseSales(b.sales)};
}
/** Lenient: a malformed credit block degrades to «no credit», never breaks the cash workspace. */
function parseCredit(v:unknown):CustomerCredit|undefined{
 const c=v as Record<string,unknown>;const n=(x:unknown)=>typeof x==='number'&&Number.isSafeInteger(x)&&x>=0?x:null;
 if(typeof c.allowed!=='boolean'||typeof c.reason!=='string')return undefined;
 const invoices=Array.isArray(c.openInvoices)?c.openInvoices.flatMap(x=>{const i=x as Record<string,unknown>;const residual=n(i?.residualCents);
  return i&&typeof i.invoiceId==='number'&&Number.isSafeInteger(i.invoiceId)&&typeof i.name==='string'&&residual?[{invoiceId:i.invoiceId,name:i.name,issueDate:typeof i.issueDate==='string'?i.issueDate:null,ageDays:n(i.ageDays),residualCents:residual,collectionPending:i.collectionPending===true}]:[];}):[];
 return {allowed:c.allowed,reason:c.reason,availableCents:n(c.availableCents),limitCents:n(c.limitCents),termDays:n(c.termDays)??90,requiresInvoice:c.requiresInvoice!==false,openInvoices:invoices};
}
/** Same rounding as the server: ceil(price × (1 − discount%) × quantity) in cents, per line. */
export function lineCents(unitPrice:number,discount:number,quantity:number):number{
 return Math.ceil(Math.round(unitPrice*(100-discount)*quantity*100)/100);
}
const discountLimit=(value:unknown):number=>{const n=num(value);if(!Number.isInteger(n)||n<0||n>19)throw bad();return n;};
function parseProducts(value:unknown,mini:boolean):Product[]{
 const seen=new Set<string>();
 return list(value).map(v=>{const p=obj(v);const id=str(p.id,false);if(seen.has(id))throw bad();seen.add(id);
  const available=num(p.available);const product:Product={id,sku:opt(p.sku),name:str(p.name,false),loaded:num(p.loaded),available};
  if(mini){const u=obj(p.uom);if(!Number.isSafeInteger(available)||available<0||typeof u.rounding!=='number'||!Number.isFinite(u.rounding)||u.rounding<=0||u.step!==1)throw bad();
   product.uom={id:str(u.id,false),name:str(u.name,false),rounding:u.rounding,step:1};product.sellable=bool(p.sellable);
   product.blockedReason=p.blockedReason===null?null:str(p.blockedReason,false);
   if(product.sellable&&u.rounding>1||!product.sellable&&!product.blockedReason||product.sellable&&product.blockedReason)throw bad();
  }return product;
 });
}
export function priceReady(price:Price|undefined,mini:boolean):price is Price{
 if(!price||!Number.isFinite(price.unitPrice)||price.unitPrice<=0)return false;
 if(!mini)return true;
 return /^\d{1,12}(\.\d{1,3})?$/.test(price.minimumGross)&&Number(price.minimumGross)>0&&price.unitPrice>=Number(price.minimumGross)&&price.maxDiscount!==undefined;
}
export const allowedDiscount=(price:Price,mini:boolean)=>mini?Math.min(price.maxDiscount??0,maxDiscount(price.unitPrice,price.minimumGross)):maxDiscount(price.unitPrice,price.minimumGross);
export const OFFER_REASONS:Record<string,string>={
 price_unavailable:'Sin precio autorizado para este cliente.',origin_unavailable:'Sin origen autorizado para vender estas existencias.',
 ambiguous_owner:'Pendiente de resolver el origen comercial del producto.',minimum_configuration_invalid:'Precio mínimo pendiente de configuración.',
 commercial_configuration_invalid:'Configuración comercial pendiente.',product_unavailable:'Producto no disponible para venta.',
 uom_conflict:'La unidad o cantidad requiere revisión antes de vender.',unsupported_rif_scope:'Estas existencias requieren revisión de su autorización comercial.',
 uom_unsupported:'Unidad de venta no compatible.',stock_insufficient:'Sin disponibilidad para reservar.',
};
/** Highest whole discount (0–19%) whose price stays at or above the minimum sale price; the server still enforces the floor. */
export function maxDiscount(unitPrice:number,minimumGross:string):number{
 if(!/^\d{1,12}(\.\d{1,3})?$/.test(minimumGross)||!(unitPrice>0))return 19;
 // Integer thousandths of a peso; products stay far below Number.MAX_SAFE_INTEGER.
 const [w,f='']=minimumGross.split('.');const minimum=Number(w)*1000+Number(f.padEnd(3,'0'));const price=Math.round(unitPrice*1000);
 for(let d=19;d>0;d--)if(price*(100-d)>=minimum*100)return d;
 return 0;
}
export const money=(cents:number)=>(cents/100).toLocaleString('es-MX',{style:'currency',currency:'MXN'});
export const REASONS:Record<string,string>={
 customer_not_authorized:'Cliente no autorizado en esta empresa',invoice_date_missing:'Factura sin fecha de emisión',overdue_balance:'Saldo vencido',
 commercial_configuration_invalid:'Sin precio válido en su lista',product_unavailable:'Producto no disponible para venta',quantity_pricing_unsupported:'Precio por volumen no soportado',
};
export const PENDING:Record<string,string>={
 commercial_configuration_invalid:'Falta configuración comercial (rol de empresa, factura obligatoria o RIF de la ruta).',
 route_missing:'La venta no tiene ruta publicada.',several_documents:'La venta mezcla documentos distintos.',
};
export const ERRORS:Record<string,string>={
 stock_insufficient:'No hay suficiente mercancía en la carga para esa cantidad.',
 version_conflict:'Los precios o la carga cambiaron. Actualiza y revisa la venta antes de confirmar.',
 forbidden:'Este cliente no puede comprar de contado en este momento.',
 invalid_transition:'La carga todavía no ha salido; aún no se puede vender.',
 mixed_load_unsupported:'Hay otra carga con los mismos productos en ruta. Avisa a Almacén.',
 minimum_configuration_invalid:'El precio quedaría por debajo del mínimo autorizado.',
 weekly_close_conflict:'La semana de esta carga ya está en cierre.',
 assignment_required:'No tienes una carga vigente en esta empresa.',
 idempotency_conflict:'Esta venta ya se registró con otros datos. Actualiza la pantalla.',
 scope_mismatch:'La venta no corresponde a tu carga o ruta. Actualiza la pantalla.',
 // Same commercial rules the app explains before sending (vafri_commercial_request).
 mixed_request_classes:'No se pueden mezclar en una venta productos de miscelánea con pasta para clutch, tacón o pasta tacón. Registra la miscelánea en otra venta.',
 classification_pending:'Hay productos pendientes de clasificación en Odoo. Quítalos de la venta o avisa a Gerencia.',
 rif_product_forbidden:'RIF sólo admite pasta para clutch y pasta tacón; tacón y miscelánea requieren otro circuito.',
 product_unavailable:'Un producto ya no está en el catálogo autorizado. Actualiza la pantalla.',
 empty_request:'Agrega productos a la venta.',
 credit_limit_exceeded:'La venta supera el crédito disponible del cliente. Reduce la venta o cóbrala de contado.',
 credit_requires_invoice:'La venta a crédito requiere factura de Fricciones. Marca «Con factura» o véndela de contado.',
};

/** «week:MORELIA:2026-11-30» → «Ruta Morelia · recorrido desde el 30/11» (owner 2026-11-29: no internal codes for sellers).
 The route stays open until Gerencia closes it (07/12), so «semana del 30/11» read as an old week on 17/12. */
export function routeLabel(routeKey:string,routeDate:string):string{
 const m=/^week:(.+):(\d{4})-(\d{2})-(\d{2})$/.exec(routeKey);
 const name=(m?m[1]:routeKey).toLowerCase().replace(/(^|[\s–-])(\p{L})/gu,(_,a:string,b:string)=>a+b.toUpperCase());
 const date=m?`${m[4]}/${m[3]}`:(routeDate?`${routeDate.slice(8,10)}/${routeDate.slice(5,7)}`:'');
 return date?`Ruta ${name} · recorrido desde el ${date}`:`Ruta ${name}`;
}
/** «Lista A — Vafri (bruto)» → «Lista A»: sellers never see a company. */
export const listLabel=(name:string)=>/^Lista [A-Z]\b/.exec(name)?.[0]??name;

export const MINI_ERRORS:Record<string,string>={
 ...ERRORS,
 commercial_policy_required:'La política comercial cambió. Actualiza y revisa de nuevo los importes.',
 quotation_only:'Estos productos requieren cotización. Actualiza el catálogo antes de continuar.',
 stock_insufficient:'No hay suficiente mercancía disponible en tu minialmacén para esa cantidad.',
 version_conflict:'Los precios o las existencias cambiaron. Actualiza y revisa la venta antes de confirmar.',
 invalid_transition:'El origen de la mercancía todavía no está habilitado para venta.',
 mixed_load_unsupported:'El origen de estos productos requiere revisión antes de vender.',
 assignment_required:'No tienes un recorrido vigente autorizado para vender.',
 scope_mismatch:'La venta no corresponde a tu inventario o recorrido. Actualiza la pantalla.',
};

function commercialLimit(value:unknown):number{const n=num(value);if(n<0||n>27.1||!/^\d{1,2}(?:\.\d{1,4})?$/.test(String(n)))throw bad();return n;}
function commercialPrice(p:Record<string,unknown>):Pick<Price,'priceListCode'|'policyRevision'|'documentOptions'>{
 if(p.commercialPolicyContract!=='commercial-policy/1'||!['A','B','C'].includes(String(p.priceListCode))||typeof p.policyRevision!=='string'||!/^[a-f0-9]{64}$/.test(p.policyRevision))throw bad();
 // Per-customer/offer document preview is server authority; a blocked option is data, not a workspace failure.
 let documentOptions:DocumentOptions;try{documentOptions=parseDocumentOptions(p.documentOptions);}catch{throw bad();}
 return {priceListCode:p.priceListCode as 'A'|'B'|'C',policyRevision:p.policyRevision,documentOptions};
}
function blockedOffers(v:unknown):Pick<Customer,'blockedOffers'>{
 if(v===undefined)return {};
 return {blockedOffers:list(v).map(x=>{const o=obj(x);return {productId:str(o.productId,false),code:str(o.code)||'price_unavailable'};})};
}
/** Final wire: product carries only its commercial line. Document/action come from customer options and the quote, never from category. */
function commercialProduct(p:Record<string,unknown>):Pick<Product,'commercialLine'>{
 const line=p.commercialLine;
 if(line!==null&&!['clutch_paste','pasta_tacon','tacon','miscellaneous'].includes(String(line)))throw bad();
 return {commercialLine:line as Product['commercialLine']};
}

function quotationCapability(b:Record<string,unknown>,scope:PortalScope):Pick<Workspace,'commercialQuotations'|'quotationScope'>{
 if(b.commercialQuotations===undefined&&b.quotationScope===undefined)return {};
 if(b.commercialQuotations!=='commercial-quotation/1')throw bad();
 const q=obj(b.quotationScope),companyIds=list(q.companyIds).map(v=>str(v,false));
 if(q.identityId!==scope.identityId||!companyIds.includes(scope.companyId)||new Set(companyIds).size!==companyIds.length)throw bad();
 return {commercialQuotations:'commercial-quotation/1',quotationScope:{identityId:scope.identityId,journeyId:str(q.journeyId,false),companyIds}};
}

/** Seller-facing reasons for a blocked customer document option (server `reason`). */
export const DOCUMENT_REASONS:Record<string,string>={
 pricing_routing_incomplete:'La facturación de este producto para este cliente requiere revisión comercial.',
 commercial_configuration_invalid:'Falta configuración comercial para emitir este documento (rol de empresa, factura obligatoria o RIF de la ruta).',
 route_missing:'La venta no tiene ruta publicada.',several_documents:'Estos productos requieren documentos distintos.',
};
export const documentReason=(code:string|null|undefined)=>DOCUMENT_REASONS[code??'']??OFFER_REASONS[code??'']??'Documento pendiente de configuración comercial.';
/** Labels for the server-resolved customer document; never derived from product category. */
export const DOCUMENT_LABELS:Record<'invoice'|'note'|'quotation',string>={invoice:'Factura',note:'Nota de venta',quotation:'Cotización'};
