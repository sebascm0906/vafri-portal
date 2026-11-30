import type {PortalScope} from '@/auth/portal-api';
import {parseSettlement,type SaleSettlement} from './settlement';

export type Price={productId:string;unitPrice:number;minimumGross:string;maxDiscount?:number};
export type Customer={id:string;name:string;address:string;scheduledDate:string|null;sequence:number|null;kind:string;priceList:string;
 accountState:string;agingState:string;cashAllowed:boolean;cashReason:string;discountsAllowed:boolean;prices:Price[];invoiceDefault:boolean};
export type Product={id:string;sku:string;name:string;loaded:number;available:number;uom?:{id:string;name:string;rounding:number;step:number};sellable?:boolean;blockedReason?:string|null};
export type SaleDocument={kind:'fv_invoice'|'rif_note'|'fv_quote'|'pending';label:string;invoiceRequested:boolean;issuer:string;pendingCode:string};
export type Sale={id:string;name:string;customer:string;total:number;state:string;createdAt:string;lines:{product:string;quantity:number;total:number}[];settlement:SaleSettlement|null;document:SaleDocument|null};
export type Workspace={pricingContract?:'seller-invoice-price/2';pricingRequired?:boolean;contract?:'seller-mini/2';catalogRevision?:string;state:'ready'|'no_load'|'multiple_loads'|'not_departed';companyName:string;sellerName:string;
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
 return {kind:kind as SaleDocument['kind'],label:str(d.label,false),invoiceRequested:bool(d.invoiceRequested),issuer:opt(d.issuer),pendingCode:opt(d.pendingCode)};};
export function parseSales(v:unknown):Sale[]{return list(v).map(x=>{const s=obj(x);return {id:str(s.id,false),name:str(s.name,false),customer:str(s.customer),total:num(s.total),state:str(s.state),createdAt:str(s.createdAt),
 lines:list(s.lines).map(y=>{const l=obj(y);return {product:str(l.product),quantity:num(l.quantity),total:num(l.total)};}),settlement:parseSettlement(s),document:parseDocument(s.document)};});}
export function parseWorkspace(v:unknown,scope:PortalScope):Workspace{
 const b=obj(v);if(b.identityId!==scope.identityId||b.accessId!==scope.accessId||b.companyId!==scope.companyId)throw bad();
 const mini=b.contract==='seller-mini/2';
 if(b.contract!==undefined&&!mini)throw bad();
 const hasPricing=Object.hasOwn(b,'pricingContract')||Object.hasOwn(b,'pricingRequired');
 if(hasPricing&&(!mini||b.pricingContract!=='seller-invoice-price/2'||typeof b.pricingRequired!=='boolean'))throw bad();
 const catalogRevision=mini?str(b.catalogRevision,false):undefined;
 if(mini&&!/^[a-f0-9]{64}$/.test(catalogRevision!))throw bad();
 const state=str(b.state);if(!['ready','no_load','multiple_loads','not_departed'].includes(state))throw bad();
 const load=b.load===null||b.load===undefined?null:(()=>{const l=obj(b.load);return {id:str(l.id,false),routeKey:str(l.routeKey),routeDate:str(l.routeDate),state:str(l.state)};})();
 return {...(hasPricing?{pricingContract:'seller-invoice-price/2' as const,pricingRequired:bool(b.pricingRequired)}:{}),...(mini?{contract:'seller-mini/2' as const,catalogRevision}:{}),state:state as Workspace['state'],companyName:str(b.companyName,false),sellerName:opt(b.sellerName),load,
  customers:list(b.customers).map(x=>{const c=obj(x);return {id:str(c.id,false),name:str(c.name,false),address:opt(c.address),
   scheduledDate:c.scheduledDate===null||c.scheduledDate===undefined?null:str(c.scheduledDate),sequence:c.sequence===null||c.sequence===undefined?null:num(c.sequence),
   kind:opt(c.kind),priceList:opt(c.priceList),accountState:opt(c.accountState),agingState:opt(c.agingState),cashAllowed:bool(c.cashAllowed),cashReason:opt(c.cashReason),
   discountsAllowed:bool(c.discountsAllowed),prices:list(c.prices).map(y=>{const p=obj(y);return {productId:str(p.productId,false),unitPrice:num(p.unitPrice),minimumGross:str(p.minimumGross),...(mini?{maxDiscount:discountLimit(p.maxDiscount)}:{})};}),
   invoiceDefault:c.invoiceDefault===undefined?false:bool(c.invoiceDefault)};}),
  products:parseProducts(b.products,mini),
  sales:parseSales(b.sales)};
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
};

/** «week:MORELIA:2026-11-30» → «Ruta Morelia · semana del 30/11» (owner 2026-11-29: no internal codes for sellers). */
export function routeLabel(routeKey:string,routeDate:string):string{
 const m=/^week:(.+):(\d{4})-(\d{2})-(\d{2})$/.exec(routeKey);
 const name=(m?m[1]:routeKey).toLowerCase().replace(/(^|[\s–-])(\p{L})/gu,(_,a:string,b:string)=>a+b.toUpperCase());
 const date=m?`${m[4]}/${m[3]}`:(routeDate?`${routeDate.slice(8,10)}/${routeDate.slice(5,7)}`:'');
 return date?`Ruta ${name} · semana del ${date}`:`Ruta ${name}`;
}
/** «Lista A — Vafri (bruto)» → «Lista A»: sellers never see a company. */
export const listLabel=(name:string)=>/^Lista [A-Z]\b/.exec(name)?.[0]??name;

export const MINI_ERRORS:Record<string,string>={
 ...ERRORS,
 stock_insufficient:'No hay suficiente mercancía disponible en tu minialmacén para esa cantidad.',
 version_conflict:'Los precios o las existencias cambiaron. Actualiza y revisa la venta antes de confirmar.',
 invalid_transition:'El origen de la mercancía todavía no está habilitado para venta.',
 mixed_load_unsupported:'El origen de estos productos requiere revisión antes de vender.',
 assignment_required:'No tienes un recorrido vigente autorizado para vender.',
 scope_mismatch:'La venta no corresponde a tu inventario o recorrido. Actualiza la pantalla.',
};
