import {PortalApi,PortalError,type PortalScope} from '@/auth/portal-api';

export type InvoiceQuoteRequest={customerId:string;catalogRevision:string;invoiceRequested:boolean;lines:{productId:string;quantity:number;discount:number}[];paymentMode?:'cash'|'credit'};
export type InvoiceQuoteLine=InvoiceQuoteRequest['lines'][number]&{commercialUnitPrice:string;minimumCommercial:string;baseCents:number;taxCents:number;totalCents:number;invoiceEffective:boolean;taxes:{id:string;rate:string}[]};
export type InvoiceQuote=Omit<InvoiceQuoteRequest,'lines'>&{contract:'seller-invoice-price/2';quoteId:string;expiresAt:string;currency:'MXN';invoiceEffective:boolean;lines:InvoiceQuoteLine[];baseCents:number;taxCents:number;totalCents:number};
const invalid=():never=>{throw new PortalError('invalid_quote');};
const object=(v:unknown):Record<string,unknown>=>{if(!v||typeof v!=='object'||Array.isArray(v))return invalid();return v as Record<string,unknown>;};
const text=(v:unknown):string=>typeof v==='string'&&v.trim().length>0?v:invalid();
const bool=(v:unknown):boolean=>typeof v==='boolean'?v:invalid();
const cents=(v:unknown):number=>typeof v==='number'&&Number.isSafeInteger(v)&&v>=0?v:invalid();
const decimal=(v:unknown):string=>typeof v==='string'&&/^\d{1,12}(?:\.\d{1,12})?$/.test(v)?v:invalid();
const array=(v:unknown):unknown[]=>Array.isArray(v)?v:invalid();
const uuid=(v:unknown):string=>typeof v==='string'&&/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(v)?v:invalid();
function requestLines(input:InvoiceQuoteRequest){
 text(input.customerId);if(!/^[a-f0-9]{64}$/.test(input.catalogRevision))invalid();bool(input.invoiceRequested);
 if(input.paymentMode!==undefined&&input.paymentMode!=='cash'&&input.paymentMode!=='credit')invalid();
 const lines=array(input.lines);if(!lines.length||lines.length>1000)invalid();
 const seen=new Map<string,InvoiceQuoteRequest['lines'][number]>();
 for(const value of lines){const l=object(value);const id=text(l.productId);if(seen.has(id)||!Number.isSafeInteger(l.quantity)||Number(l.quantity)<=0||typeof l.discount!=='number'||!Number.isFinite(l.discount)||l.discount<0||l.discount>19)invalid();seen.set(id,{productId:id,quantity:Number(l.quantity),discount:l.discount as number});}
 return seen;
}
/** Verify binding and integer sums only; the server owns taxes, prices and rounding. */
export function parseInvoiceQuote(value:unknown,request:InvoiceQuoteRequest,now=Date.now()):InvoiceQuote{
 const expected=requestLines(request),q=object(value);
 if(q.contract!=='seller-invoice-price/2'||q.customerId!==request.customerId||q.catalogRevision!==request.catalogRevision||q.invoiceRequested!==request.invoiceRequested||q.currency!=='MXN'||(request.paymentMode!==undefined&&q.paymentMode!==request.paymentMode))invalid();
 const expiresAt=text(q.expiresAt);if(!/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(?:\.\d+)?(?:Z|[+-]\d{2}:\d{2})$/.test(expiresAt)||!Number.isFinite(Date.parse(expiresAt))||Date.parse(expiresAt)<=now)invalid();
 const seen=new Set<string>();
 const lines=array(q.lines).map(value=>{const l=object(value),productId=text(l.productId),original=expected.get(productId);
  if(!original||seen.has(productId)||l.quantity!==original.quantity||l.discount!==original.discount)invalid();seen.add(productId);
  const baseCents=cents(l.baseCents),taxCents=cents(l.taxCents),totalCents=cents(l.totalCents),invoiceEffective=bool(l.invoiceEffective);
  if(!Number.isSafeInteger(baseCents+taxCents)||baseCents+taxCents!==totalCents||(!invoiceEffective&&taxCents!==0)||(request.invoiceRequested&&!invoiceEffective))invalid();
  const taxes=array(l.taxes).map(value=>{const t=object(value);return {id:text(t.id),rate:decimal(t.rate)};});
  if(new Set(taxes.map(t=>t.id)).size!==taxes.length)invalid();
  return {...original!,commercialUnitPrice:decimal(l.commercialUnitPrice),minimumCommercial:decimal(l.minimumCommercial),baseCents,taxCents,totalCents,invoiceEffective,taxes};
 });
 if(seen.size!==expected.size)invalid();
 const baseCents=cents(q.baseCents),taxCents=cents(q.taxCents),totalCents=cents(q.totalCents),invoiceEffective=bool(q.invoiceEffective);
 for(const field of ['baseCents','taxCents','totalCents'] as const){let sum=0;for(const line of lines){sum+=line[field];if(!Number.isSafeInteger(sum))invalid();}if(sum!==q[field])invalid();}
 if(baseCents+taxCents!==totalCents||!Number.isSafeInteger(baseCents+taxCents)||invoiceEffective!==lines.some(l=>l.invoiceEffective))invalid();
 return {contract:'seller-invoice-price/2',quoteId:uuid(q.quoteId),expiresAt,customerId:request.customerId,catalogRevision:request.catalogRevision,currency:'MXN',invoiceRequested:request.invoiceRequested,invoiceEffective,lines,baseCents,taxCents,totalCents,...(request.paymentMode?{paymentMode:request.paymentMode}:{})};
}
/** Quote only. No fallback, sale mutation, credentials in URLs or shared cache. */
export async function requestInvoiceQuote(scope:PortalScope,request:InvoiceQuoteRequest,signal?:AbortSignal):Promise<InvoiceQuote>{
 scope={identityId:scope.identityId,accessId:scope.accessId,companyId:scope.companyId};
 requestLines(request);
 // Snapshot before await: caller edits must never rebind the returned quote.
 const snapshot:InvoiceQuoteRequest=JSON.parse(JSON.stringify(request));
 const session=await new PortalApi().restore();
 if(session.identityId!==scope.identityId||session.activeAccess?.id!==scope.accessId||session.activeAccess.companyId!==scope.companyId)throw new PortalError('scope_mismatch');
 const timeout=AbortSignal.timeout(30000);
 const response=await fetch('/portal/seller/pricing/v2/quote',{method:'POST',credentials:'same-origin',cache:'no-store',signal:signal?AbortSignal.any([signal,timeout]):timeout,
  headers:{'Content-Type':'application/json','X-Vafri-CSRF':session.csrfToken,'X-Vafri-Identity':scope.identityId,'X-Vafri-Access':scope.accessId,'X-Vafri-Company':scope.companyId},body:JSON.stringify(snapshot)});
 const data:unknown=await response.json();
 if(!response.ok){const code=object(data).code;throw new PortalError(typeof code==='string'?code:'quote_unavailable',response.status);}
 return parseInvoiceQuote(data,snapshot);
}
