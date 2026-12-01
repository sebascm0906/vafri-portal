import {PortalApi, PortalError, type PortalScope} from '@/auth/portal-api';
import type {InvoiceQuoteRequest, InvoiceQuoteLine} from './pricing';
import {parseCustomerDocument,type CustomerDocument,type CustomerDocumentKind} from './document-routing';

export type CommercialQuoteLine=InvoiceQuoteLine & {
 commercialPolicyContract:'commercial-policy/1'; policyRevision:string; priceListCode:'A'|'B'|'C'; minimumRevision:string;
 nativeSaleLineTotalCents:number; nativeSaleLineSubtotalCents:number; fiscalBaseCents:number; fiscalTaxCents:number; roundingAdjustmentCents:number;
 /** Authoritative customer document for this line; absent only in historical stored quotations. */
 customerDocument?:Extract<CustomerDocument,{allowed:true}>;
 /** Exact server unit (commercial × fiscal factor) as a decimal string; never recompute from 2-decimal display. */
 unitPriceDecimal?:string;
};
export type CommercialQuote=Omit<InvoiceQuoteRequest,'lines'> & {
 contract:'seller-commercial-price/1'; commercialPolicyContract:'commercial-policy/1'; moneyAlgorithm:'odoo-order-tax-allocation/1';
 documentClass:CustomerDocumentKind; quoteId:string; expiresAt:string; currency:'MXN'; invoiceEffective:boolean;
 input:InvoiceQuoteRequest; lines:CommercialQuoteLine[]; baseCents:number; taxCents:number; totalCents:number; roundingAdjustmentCents:number;
};
const invalid=():never=>{throw new PortalError('invalid_quote');};
const object=(v:unknown):Record<string,unknown>=>v&&typeof v==='object'&&!Array.isArray(v)?v as Record<string,unknown>:invalid();
const text=(v:unknown):string=>typeof v==='string'&&v.trim()?v:invalid();
const bool=(v:unknown):boolean=>typeof v==='boolean'?v:invalid();
const integer=(v:unknown):number=>typeof v==='number'&&Number.isSafeInteger(v)?v:invalid();
const cents=(v:unknown):number=>integer(v)>=0?v as number:invalid();
const decimal=(v:unknown):string=>typeof v==='string'&&/^\d{1,12}(?:\.\d{1,12})?$/.test(v)?v:invalid();
const array=(v:unknown):unknown[]=>Array.isArray(v)?v:invalid();
const revision=(v:unknown):string=>typeof v==='string'&&/^[a-f0-9]{64}$/.test(v)?v:invalid();
const uuid=(v:unknown):string=>typeof v==='string'&&/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(v)?v:invalid();
const sum=(values:number[]):number=>values.reduce((total,n)=>integer(total+n),0);
/** Validation for NEW commercial previews only; never normalize historical pending bodies. */
export function validateCommercialQuoteRequest(value:unknown):InvoiceQuoteRequest {
 const r=object(value);const customerId=text(r.customerId),catalogRevision=revision(r.catalogRevision),invoiceRequested=bool(r.invoiceRequested);
 const seen=new Set<string>();let uniform:number|undefined;
 const lines=array(r.lines).map(value=>{const l=object(value),productId=text(l.productId),quantity=cents(l.quantity),discount=l.discount;
  if(seen.has(productId)||quantity===0||typeof discount!=='number'||!Number.isFinite(discount)||discount<0||discount>27.1||!/^\d+(?:\.\d{1,4})?$/.test(String(discount))||(uniform!==undefined&&uniform!==discount))invalid();
  seen.add(productId);uniform=discount as number;return {productId,quantity,discount:discount as number};
 });if(!lines.length||lines.length>1000)invalid();
 if(r.paymentMode!==undefined&&r.paymentMode!=='cash'&&r.paymentMode!=='credit')invalid();
 return {customerId,catalogRevision,invoiceRequested,lines,...(r.paymentMode?{paymentMode:r.paymentMode as 'cash'|'credit'}:{})};
}
/** Bind exact inputs and integer allocation invariants; taxes, prices and document class remain server authority. */
export function parseCommercialQuote(value:unknown,request:InvoiceQuoteRequest,now=Date.now()):CommercialQuote {
 return parseQuote(value,request,now,true);
}
function lineDocument(l:Record<string,unknown>,invoiceEffective:boolean):Pick<CommercialQuoteLine,'customerDocument'|'unitPriceDecimal'>{
 let document:CustomerDocument;try{document=parseCustomerDocument(l.customerDocument);}catch{return invalid();}
 // A blocked option can never be quoted; the line tax effect must agree with the routed document.
 if(!document.allowed||document.invoiceEffective!==invoiceEffective)invalid();
 return {customerDocument:document as Extract<CustomerDocument,{allowed:true}>,unitPriceDecimal:decimal(l.unitPriceDecimal)};
}
function parseQuote(value:unknown,request:InvoiceQuoteRequest,now:number,requireRouting:boolean):CommercialQuote {
 const expected=validateCommercialQuoteRequest(request),q=object(value),input=validateCommercialQuoteRequest(q.input);
 if(JSON.stringify(input)!==JSON.stringify(expected)||q.contract!=='seller-commercial-price/1'||q.commercialPolicyContract!=='commercial-policy/1'||q.moneyAlgorithm!=='odoo-order-tax-allocation/1'||!['invoice','note','quotation'].includes(String(q.documentClass))||q.customerId!==expected.customerId||q.catalogRevision!==expected.catalogRevision||q.invoiceRequested!==expected.invoiceRequested||q.currency!=='MXN')invalid();
 const documentClass=q.documentClass as CustomerDocumentKind;
 const expiresAt=text(q.expiresAt);if(!/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(?:\.\d+)?(?:Z|[+-]\d{2}:\d{2})$/.test(expiresAt)||!Number.isFinite(Date.parse(expiresAt))||Date.parse(expiresAt)<=now)invalid();
 const wanted=new Map(expected.lines.map(l=>[l.productId,l])),seen=new Set<string>();
 const raw=array(q.lines).map(object);
 // Historical stored quotations predate routing metadata: accept all-absent, never partially present.
 const routed=requireRouting||raw.some(l=>Object.hasOwn(l,'customerDocument')||Object.hasOwn(l,'unitPriceDecimal'));
 if(!routed&&documentClass==='invoice')invalid();
 const lines:CommercialQuoteLine[]=raw.map(l=>{const productId=text(l.productId),original=wanted.get(productId);
  if(!original||seen.has(productId)||l.quantity!==original.quantity||l.discount!==original.discount||l.commercialPolicyContract!=='commercial-policy/1'||!['A','B','C'].includes(String(l.priceListCode)))invalid();seen.add(productId);
  const baseCents=cents(l.baseCents),taxCents=cents(l.taxCents),totalCents=cents(l.totalCents),roundingAdjustmentCents=integer(l.roundingAdjustmentCents),fiscalBaseCents=cents(l.fiscalBaseCents),fiscalTaxCents=cents(l.fiscalTaxCents),invoiceEffective=bool(l.invoiceEffective);
  if(sum([baseCents,taxCents,roundingAdjustmentCents])!==totalCents||sum([fiscalBaseCents,fiscalTaxCents])!==totalCents||taxCents!==(invoiceEffective?fiscalTaxCents:0)||(expected.invoiceRequested&&!invoiceEffective))invalid();
  const taxes=array(l.taxes).map(value=>{const t=object(value);return {id:text(t.id),rate:decimal(t.rate)};});if(new Set(taxes.map(t=>t.id)).size!==taxes.length)invalid();
  const routing=routed?lineDocument(l,invoiceEffective):{};
  // One operation, one customer document class: mixed lines are rejected whole, never partially executed.
  if(routing.customerDocument&&routing.customerDocument.kind!==documentClass)invalid();
  return {...original!,commercialUnitPrice:decimal(l.commercialUnitPrice),minimumCommercial:decimal(l.minimumCommercial),baseCents,taxCents,totalCents,invoiceEffective,taxes,commercialPolicyContract:'commercial-policy/1',policyRevision:revision(l.policyRevision),priceListCode:l.priceListCode as 'A'|'B'|'C',minimumRevision:text(l.minimumRevision),nativeSaleLineTotalCents:cents(l.nativeSaleLineTotalCents),nativeSaleLineSubtotalCents:cents(l.nativeSaleLineSubtotalCents),fiscalBaseCents,fiscalTaxCents,roundingAdjustmentCents,...routing};
 });if(seen.size!==wanted.size)invalid();
 const baseCents=cents(q.baseCents),taxCents=cents(q.taxCents),totalCents=cents(q.totalCents),roundingAdjustmentCents=integer(q.roundingAdjustmentCents),invoiceEffective=bool(q.invoiceEffective);
 for(const field of ['baseCents','taxCents','totalCents','roundingAdjustmentCents'] as const)if(sum(lines.map(l=>l[field]))!==q[field])invalid();
 if(sum([baseCents,taxCents,roundingAdjustmentCents])!==totalCents||invoiceEffective!==lines.some(l=>l.invoiceEffective)||routed&&invoiceEffective!==(documentClass==='invoice'))invalid();
 return {...expected,contract:'seller-commercial-price/1',commercialPolicyContract:'commercial-policy/1',moneyAlgorithm:'odoo-order-tax-allocation/1',documentClass,quoteId:uuid(q.quoteId),expiresAt,currency:'MXN',invoiceEffective,input,lines,baseCents,taxCents,totalCents,roundingAdjustmentCents};
}
export async function requestCommercialQuote(scope:PortalScope,request:InvoiceQuoteRequest,signal?:AbortSignal):Promise<CommercialQuote>{
 scope={identityId:scope.identityId,accessId:scope.accessId,companyId:scope.companyId};
 const snapshot=validateCommercialQuoteRequest(request);
 const session=await new PortalApi().restore();
 if(session.identityId!==scope.identityId||session.activeAccess?.id!==scope.accessId||session.activeAccess.companyId!==scope.companyId)throw new PortalError('scope_mismatch');
 const timeout=AbortSignal.timeout(30000);
 const response=await fetch('/portal/seller/commercial/v1/quote',{method:'POST',credentials:'same-origin',cache:'no-store',signal:signal?AbortSignal.any([signal,timeout]):timeout,headers:{'Content-Type':'application/json','X-Vafri-CSRF':session.csrfToken,'X-Vafri-Identity':scope.identityId,'X-Vafri-Access':scope.accessId,'X-Vafri-Company':scope.companyId},body:JSON.stringify(snapshot)});
 const data:unknown=await response.json();
 if(!response.ok){const code=object(data).code;throw new PortalError(typeof code==='string'?code:'quote_unavailable',response.status);}
 return parseCommercialQuote(data,snapshot);
}

/** Historical immutable document only: expiration blocks execution, not reading a saved quotation. */
export function parseStoredCommercialQuote(value:unknown):CommercialQuote {
 const input=validateCommercialQuoteRequest(object(value).input);
 return parseQuote(value,input,Number.NEGATIVE_INFINITY,false);
}
