import type {PortalScope} from '@/auth/portal-api';
const key=(scope:PortalScope)=>'vafri.seller.pending:'+JSON.stringify([scope.identityId,scope.accessId,scope.companyId]);
export function readPending(scope:PortalScope):string|null{
 if(typeof window==='undefined')return null;
 const payload=localStorage.getItem(key(scope));
 if(payload!==null){validatePayload(payload);validateScope(payload,scope);}
 return payload;
}
/** Persist before sending; unavailable storage must prevent a mutation. No tokens are stored. */
export function savePending(scope:PortalScope,payload:string){
 validatePayload(payload);validateScope(payload,scope);
 const previous=readPending(scope);if(previous&&previous!==payload)throw new Error('pending_sale');
 localStorage.setItem(key(scope),payload);
 if(readPending(scope)!==payload)throw new Error('pending_storage');
}
export function clearPending(scope:PortalScope,payload:string){if(readPending(scope)===payload)localStorage.removeItem(key(scope));}
const REJECTED=new Set(['version_conflict','stock_insufficient','mixed_request_classes','classification_pending','rif_product_forbidden','product_unavailable','minimum_configuration_invalid','empty_request','credit_limit_exceeded','credit_requires_invoice']);
function pendingFields(payload:string){const parsed=JSON.parse(payload);return parsed&&Object.hasOwn(parsed,'protocol')?JSON.parse(pendingBody(payload)):parsed;}
export const matchesPending=(payload:string,result:{operationId?:unknown}|undefined)=>{const request=pendingFields(payload);return (!request.catalogRevision&&!request.quoteId)||result?.operationId===request.operationId;};
const PRICING_REJECTED=new Set(['pricing_quote_expired','pricing_routing_incomplete','pricing_tax_unsupported','pricing_rounding_unsupported']);
export function knownRejection(result:{code?:string;status?:string;operationId?:unknown}|undefined,payload:string,httpStatus?:number):boolean{
 if(pendingKind(payload)==='quotation'||!result||!matchesPending(payload,result)||!['requires_review','rejected'].includes(result.status??''))return false;
 if(REJECTED.has(result.code??''))return true;
 if(typeof pendingFields(payload).quoteId!=='string')return false;
 if(PRICING_REJECTED.has(result.code??''))return true;
 // Exported HTTP receipts prove these transitions terminal only for quote commands.
 return (httpStatus===undefined||httpStatus===200)&&result.status==='rejected'&&(result.code==='commercial_policy_required'||result.code==='quotation_only'&&JSON.parse(payload).protocol==='commercial/v1');
}

function validatePayload(payload:string){
 if(payload.length>65536)throw new Error('invalid_pending');
 const p=JSON.parse(payload);
 if(p&&typeof p==='object'&&!Array.isArray(p)&&Object.hasOwn(p,'protocol')){
  if(p.protocol!=='commercial/v1'||typeof p.bodyExacto!=='string')throw new Error('invalid_pending');
  const allowed=p.kind==='quotation'?['protocol','bodyExacto','kind','quotationScope']:p.kind==='sale'?['protocol','bodyExacto','kind']:p.kind===undefined?['protocol','bodyExacto']:[];
  if(Object.keys(p).length!==allowed.length||Object.keys(p).some(k=>!allowed.includes(k)))throw new Error('invalid_pending');
  if(p.kind==='quotation')validateQuotationScope(p.quotationScope);
  const body=JSON.parse(p.bodyExacto);
  if(!body||typeof body!=='object'||Array.isArray(body)||Object.hasOwn(body,'protocol')||!Object.hasOwn(body,'quoteId'))throw new Error('invalid_pending');
  validatePayload(p.bodyExacto);return;
 }
 if(p&&typeof p==='object'&&!Array.isArray(p)&&Object.hasOwn(p,'quoteId')){
  const uuid=(v:unknown)=>typeof v==='string'&&/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(v);
  const allowed=new Set(['operationId','createdAt','quoteId','expectedTotalCents']);
  if(!uuid(p.operationId)||!uuid(p.quoteId)||typeof p.createdAt!=='string'||!/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(?:\.\d+)?(?:Z|[+-]\d{2}:\d{2})$/.test(p.createdAt)||!Number.isFinite(Date.parse(p.createdAt))||!Number.isSafeInteger(p.expectedTotalCents)||p.expectedTotalCents<0||Object.keys(p).some(k=>!allowed.has(k)))throw new Error('invalid_pending');
  return;
 }
 if(!p||typeof p!=='object'||Array.isArray(p)||typeof p.operationId!=='string'||!/^[0-9a-f-]{36}$/i.test(p.operationId)||
 typeof p.customerId!=='string'||!p.customerId||typeof p.createdAt!=='string'||!Number.isFinite(Date.parse(p.createdAt))||
 !Number.isSafeInteger(p.expectedTotalCents)||p.expectedTotalCents<0||typeof p.invoiceRequested!=='boolean'||
 !Array.isArray(p.lines)||!p.lines.length||p.lines.length>1000||
 (p.catalogRevision!==undefined&&(typeof p.catalogRevision!=='string'||! /^[a-f0-9]{64}$/.test(p.catalogRevision))))throw new Error('invalid_pending');
 const ids=new Set<string>();
 for(const l of p.lines){if(!l||typeof l.productId!=='string'||!l.productId||ids.has(l.productId)||!Number.isSafeInteger(l.quantity)||l.quantity<=0||!Number.isInteger(l.discount)||l.discount<0||l.discount>19)throw new Error('invalid_pending');ids.add(l.productId);}
 const allowed=new Set(['operationId','createdAt','customerId','lines','expectedTotalCents','invoiceRequested','catalogRevision','paymentMode']);
 if(Object.keys(p).some(k=>!allowed.has(k))||(p.paymentMode!==undefined&&p.paymentMode!=='credit'))throw new Error('invalid_pending');
}

/** Serialize read/save/send across tabs so a timeout's UUID cannot be overwritten. */
export async function withSaleLock<T>(scope:PortalScope,run:()=>Promise<T>):Promise<T>{
 if(!navigator.locks)throw new Error('pending_storage');
 return navigator.locks.request(key(scope),run);
}

/** Route only a validated durable payload; never fall back after a v2 rejection. */
export function saleEndpoint(payload:string):'/portal/seller/commercial/v1/quotations'|'/portal/seller/commercial/v1/sales'|'/portal/seller/pricing/v2/sales'|'/portal/seller/sales'{
 validatePayload(payload);
 if(JSON.parse(payload).protocol==='commercial/v1')return pendingKind(payload)==='quotation'?'/portal/seller/commercial/v1/quotations':'/portal/seller/commercial/v1/sales';
 return Object.hasOwn(JSON.parse(payload),'quoteId')?'/portal/seller/pricing/v2/sales':'/portal/seller/sales';
}

/** New protocol metadata stays outside the exact server command. Legacy raw strings remain untouched. */
export function commercialPending(bodyExacto:string,kind:'sale'|'quotation'='sale',quotationScope?:PendingQuotationScope):string{
 const body=JSON.parse(bodyExacto);if(!body||typeof body!=='object'||Array.isArray(body)||Object.hasOwn(body,'protocol')||!Object.hasOwn(body,'quoteId'))throw new Error('invalid_pending');
 const payload=JSON.stringify({protocol:'commercial/v1',bodyExacto,kind,...(kind==='quotation'?{quotationScope}:{})});validatePayload(payload);return payload;
}
export function pendingBody(payload:string):string{validatePayload(payload);const p=JSON.parse(payload);return p.protocol==='commercial/v1'?p.bodyExacto:payload;}

export type PendingQuotationScope={identityId:string;journeyId:string;companyIds:string[]};
function validateQuotationScope(v:unknown):asserts v is PendingQuotationScope{
 if(!v||typeof v!=='object'||Array.isArray(v))throw new Error('invalid_pending');
 const q=v as Record<string,unknown>;
 if(Object.keys(q).sort().join(',')!=='companyIds,identityId,journeyId'||typeof q.identityId!=='string'||!q.identityId||typeof q.journeyId!=='string'||!q.journeyId||!Array.isArray(q.companyIds)||!q.companyIds.length||q.companyIds.some(id=>typeof id!=='string'||!id)||new Set(q.companyIds).size!==q.companyIds.length)throw new Error('invalid_pending');
}
export function pendingKind(payload:string):'sale'|'quotation'{const p=JSON.parse(payload);return p?.protocol==='commercial/v1'&&p.kind==='quotation'?'quotation':'sale';}
export function pendingQuotationScope(payload:string):PendingQuotationScope|undefined{validatePayload(payload);return pendingKind(payload)==='quotation'?JSON.parse(payload).quotationScope:undefined;}
function validateScope(payload:string,scope:PortalScope){const q=pendingQuotationScope(payload);if(q&&(q.identityId!==scope.identityId||!q.companyIds.includes(scope.companyId)))throw new Error('invalid_pending_scope');}
