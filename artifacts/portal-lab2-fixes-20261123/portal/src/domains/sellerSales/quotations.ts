import {PortalApi,type PortalScope} from '@/auth/portal-api';
import {pdfFilename} from '@/lib/pdf-filename';
import {parseStoredCommercialQuote,type CommercialQuote} from './commercial-pricing';

export type QuotationScope={identityId:string;journeyId:string;companyIds:string[]};
export type QuotationDocument={contract:'commercial-quotation/1';operationId:string;reference:string;createdAt:string;templateVersion:'commercial-quotation-pdf/1';brandingPolicy:'current-authorized-branding-not-snapshot';customer:{id:string;name:string};issuers:{companyId:string;name:string}[];lines:{pricingLineIndex:number;companyId:string;sourceLoadId:string;saleProductId:string;sku:string;name:string;uom:{id:string;name:string}}[];pricing:CommercialQuote;inventoryEffect:'none';accountingEffect:'none';convertible:false;documentHash:string};
export type QuotationResult=({status:'confirmed';code:'ok';quotation:QuotationDocument}|{status:'rejected';code:string})&{operationId:string;scope:QuotationScope;kind:'quotation'};
export type QuotationPage={contract:'commercial-quotation/1';scope:QuotationScope;items:QuotationDocument[];hasMore:boolean;nextCursor:string|null;watermark:string};
const invalid=():never=>{throw Error('invalid_quotation');};
const object=(v:unknown):Record<string,unknown>=>v&&typeof v==='object'&&!Array.isArray(v)?v as Record<string,unknown>:invalid();
const text=(v:unknown):string=>typeof v==='string'&&v.trim()?v:invalid();
const array=(v:unknown):unknown[]=>Array.isArray(v)?v:invalid();
const uuid=(v:unknown):string=>typeof v==='string'&&/^[a-f0-9]{8}-[a-f0-9]{4}-[1-8][a-f0-9]{3}-[89ab][a-f0-9]{3}-[a-f0-9]{12}$/i.test(v)?v:invalid();
const timestamp=(v:unknown):string=>{const t=text(v);if(!/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(?:\.\d+)?(?:Z|[+-]\d{2}:\d{2})$/.test(t)||!Number.isFinite(Date.parse(t)))invalid();return t;};
function freeze<T>(value:T):T{if(value&&typeof value==='object'){for(const item of Object.values(value))freeze(item);Object.freeze(value);}return value;}
export function parseQuotationScope(value:unknown):QuotationScope{const s=object(value),companyIds=array(s.companyIds).map(text);if(!companyIds.length||new Set(companyIds).size!==companyIds.length)invalid();return {identityId:text(s.identityId),journeyId:text(s.journeyId),companyIds};}
export function sameQuotationScope(a:QuotationScope,b:QuotationScope){return a.identityId===b.identityId&&a.journeyId===b.journeyId&&a.companyIds.length===b.companyIds.length&&a.companyIds.every(id=>b.companyIds.includes(id));}
function boundScope(value:unknown,portal:PortalScope,expected?:QuotationScope){const s=parseQuotationScope(value);if(s.identityId!==portal.identityId||!s.companyIds.includes(portal.companyId)||expected&&!sameQuotationScope(s,expected))invalid();return s;}
function parseDocument(value:unknown,scope:QuotationScope):QuotationDocument{
 const d=object(value);if(d.contract!=='commercial-quotation/1'||d.templateVersion!=='commercial-quotation-pdf/1'||d.brandingPolicy!=='current-authorized-branding-not-snapshot'||d.inventoryEffect!=='none'||d.accountingEffect!=='none'||d.convertible!==false||typeof d.documentHash!=='string'||!/^[a-f0-9]{64}$/.test(d.documentHash))invalid();
 const pricing=parseStoredCommercialQuote(d.pricing),c=object(d.customer),customer={id:text(c.id),name:text(c.name)};
 if(pricing.documentClass!=='quotation'||customer.id!==pricing.customerId)invalid();
 const issuers=array(d.issuers).map(value=>{const i=object(value);return {companyId:text(i.companyId),name:text(i.name)};});
 const companies=new Set(issuers.map(i=>i.companyId));if(!issuers.length||companies.size!==issuers.length||issuers.some(i=>!scope.companyIds.includes(i.companyId)))invalid();
 const indices=new Set<number>();const lines=array(d.lines).map(value=>{const l=object(value),u=object(l.uom),index=l.pricingLineIndex;
  if(typeof index!=='number'||!Number.isSafeInteger(index)||index<0||index>=pricing.lines.length||indices.has(index)||!companies.has(text(l.companyId)))invalid();indices.add(index as number);
  if(typeof l.sku!=='string')invalid();return {pricingLineIndex:index as number,companyId:text(l.companyId),sourceLoadId:uuid(l.sourceLoadId),saleProductId:text(l.saleProductId),sku:l.sku as string,name:text(l.name),uom:{id:text(u.id),name:text(u.name)}};
 });if(indices.size!==pricing.lines.length||issuers.some(i=>!lines.some(l=>l.companyId===i.companyId)))invalid();
 return freeze({contract:'commercial-quotation/1',operationId:uuid(d.operationId),reference:text(d.reference),createdAt:timestamp(d.createdAt),templateVersion:'commercial-quotation-pdf/1',brandingPolicy:'current-authorized-branding-not-snapshot',customer,issuers,lines,pricing,inventoryEffect:'none',accountingEffect:'none',convertible:false,documentHash:d.documentHash as string});
}
const terminal=new Set(['version_conflict','stock_insufficient','mixed_request_classes','classification_pending','rif_product_forbidden','product_unavailable','minimum_configuration_invalid','empty_request','pricing_quote_expired','quotation_document_required','quotation_only','commercial_policy_required','quantity_pricing_unsupported','price_unavailable','uom_conflict']);
export async function parseQuotationReply(value:unknown,portalScope:PortalScope,expected:{operationId:string;quoteId?:string;expectedTotalCents?:number;quotationScope?:QuotationScope}):Promise<QuotationResult>{
 expected=structuredClone(expected);
 const envelope=object(structuredClone(value)),scope=boundScope(envelope.scope,portalScope,expected.quotationScope),r=object(envelope.result);if(envelope.kind!=='quotation'||uuid(r.operationId)!==expected.operationId)invalid();
 if(r.status==='rejected'&&terminal.has(String(r.code)))return freeze({kind:'quotation',scope,operationId:expected.operationId,status:'rejected',code:text(r.code)});
 if(r.status!=='confirmed'||r.code!=='ok')invalid();const quotation=await parseQuotationDocument(r.quotation,scope,r);
 if(quotation.operationId!==expected.operationId||expected.quoteId!==undefined&&quotation.pricing.quoteId!==expected.quoteId||expected.expectedTotalCents!==undefined&&quotation.pricing.totalCents!==expected.expectedTotalCents)invalid();
 return freeze({kind:'quotation',scope,operationId:expected.operationId,status:'confirmed',code:'ok',quotation});
}
export async function parseQuotationPage(value:unknown,portalScope:PortalScope,expected?:{scope:QuotationScope;watermark?:string}):Promise<QuotationPage>{
 const p=object(structuredClone(value)),scope=boundScope(p.scope,portalScope,expected?.scope);if(p.contract!=='commercial-quotation/1'||typeof p.hasMore!=='boolean'||typeof p.watermark!=='string'||!/^\d+$/.test(p.watermark)||expected?.watermark!==undefined&&expected.watermark!==p.watermark)invalid();
 const nextCursor=p.nextCursor===null?null:text(p.nextCursor);if(p.hasMore!==!!nextCursor)invalid();
 const items=await Promise.all(array(p.items).map(v=>{const wrapper=object(v);return parseQuotationDocument(wrapper.quotation,scope,wrapper);}));if(items.length>25||new Set(items.map(i=>i.operationId)).size!==items.length||p.hasMore&&!items.length)invalid();
 return freeze({contract:'commercial-quotation/1',scope,items,hasMore:p.hasMore as boolean,nextCursor,watermark:p.watermark as string});
}
async function authorize(scope:PortalScope,signal:AbortSignal){const session=await new PortalApi().restore();signal.throwIfAborted();if(session.identityId!==scope.identityId||session.activeAccess?.id!==scope.accessId||String(session.activeAccess.companyId)!==scope.companyId)throw Error('scope_mismatch');}
export async function requestQuotationPage(scope:PortalScope,cursor?:string|null,signal:AbortSignal=new AbortController().signal,expected?:{scope:QuotationScope;watermark?:string}):Promise<QuotationPage>{
 scope={...scope};await authorize(scope,signal);const query=new URLSearchParams({limit:'25'});if(cursor)query.set('cursor',cursor);
 const response=await fetch(`/portal/seller/commercial/v1/quotations?${query}`,{method:'GET',credentials:'same-origin',cache:'no-store',signal:AbortSignal.any([signal,AbortSignal.timeout(30000)])});
 if(!response.ok)throw Error('quotation_unavailable');const body:unknown=await response.json();signal.throwIfAborted();const parsed=await parseQuotationPage(body,scope,expected);signal.throwIfAborted();return parsed;
}
/** Caller aborts on scope change/unmount; restore scope before GET and ignore every late stage. */
export async function downloadQuotationPdf(scope:PortalScope,operationId:string,signal:AbortSignal){
 scope={...scope};uuid(operationId);await authorize(scope,signal);
 const response=await fetch(`/portal/seller/commercial/v1/quotations/${operationId}/pdf`,{method:'GET',credentials:'same-origin',cache:'no-store',signal:AbortSignal.any([signal,AbortSignal.timeout(30000)]),headers:{'X-Vafri-Identity':scope.identityId,'X-Vafri-Access':scope.accessId,'X-Vafri-Company':scope.companyId}});
 signal.throwIfAborted();if(!response.ok||response.headers.get('Content-Type')?.split(';')[0].trim().toLowerCase()!=='application/pdf')throw Error('quotation_unavailable');
 const blob=await response.blob();signal.throwIfAborted();if(!blob.size||await blob.slice(0,5).text()!=='%PDF-')throw Error('invalid_quotation_pdf');signal.throwIfAborted();
 const url=URL.createObjectURL(blob),link=document.createElement('a');try{link.href=url;link.download=pdfFilename(response.headers.get('Content-Disposition'))??'cotizacion.pdf';document.body.appendChild(link);link.click();}finally{link.remove();setTimeout(()=>URL.revokeObjectURL(url),10000);}
}

function equivalent(left:unknown,right:unknown):boolean{
 if(left===right)return true;
 if(!left||!right||typeof left!=='object'||typeof right!=='object'||Array.isArray(left)!==Array.isArray(right))return false;
 const a=Object.keys(left),b=Object.keys(right);return a.length===b.length&&a.every(key=>Object.hasOwn(right,key)&&equivalent((left as Record<string,unknown>)[key],(right as Record<string,unknown>)[key]));
}
/** Hash backend bytes verbatim: parsing numbers (7.0 → 7) must never rewrite hashed material. */
export async function verifyQuotationCanonical(document:unknown,metadata:unknown):Promise<void>{
 const d=object(structuredClone(document)),m=object(structuredClone(metadata));
 if(m.hashAlgorithm!=='sha256'||m.canonicalFormatVersion!=='vafri-json/1'||typeof m.documentCanonical!=='string'||!m.documentCanonical||m.documentCanonical.length>4_000_000||typeof d.documentHash!=='string'||!/^[a-f0-9]{64}$/.test(d.documentHash))invalid();
 const canonical=m.documentCanonical as string,parsed=object(JSON.parse(canonical));
 const withoutHash=Object.fromEntries(Object.entries(d).filter(([key])=>key!=='documentHash'));
 if(!equivalent(parsed,withoutHash))invalid();
 const digest=await crypto.subtle.digest('SHA-256',new TextEncoder().encode(canonical));
 const hash=Array.from(new Uint8Array(digest),byte=>byte.toString(16).padStart(2,'0')).join('');if(hash!==d.documentHash)invalid();
}

/** A durable document is trusted only after exact canonical-byte verification. */
export async function parseQuotationDocument(value:unknown,scope:QuotationScope,metadata:unknown):Promise<QuotationDocument>{
 const snapshot=structuredClone(value),scopeSnapshot=structuredClone(scope);
 await verifyQuotationCanonical(snapshot,metadata);return parseDocument(snapshot,scopeSnapshot);
}
