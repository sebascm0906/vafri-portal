import type {PortalScope} from '@/auth/portal-api';
const key=(scope:PortalScope)=>'vafri.seller.pending:'+JSON.stringify([scope.identityId,scope.accessId,scope.companyId]);
export function readPending(scope:PortalScope):string|null{
 if(typeof window==='undefined')return null;
 const payload=localStorage.getItem(key(scope));
 if(payload!==null)validatePayload(payload);
 return payload;
}
/** Persist before sending; unavailable storage must prevent a mutation. No tokens are stored. */
export function savePending(scope:PortalScope,payload:string){
 validatePayload(payload);
 const previous=readPending(scope);if(previous&&previous!==payload)throw new Error('pending_sale');
 localStorage.setItem(key(scope),payload);
 if(readPending(scope)!==payload)throw new Error('pending_storage');
}
export function clearPending(scope:PortalScope,payload:string){if(readPending(scope)===payload)localStorage.removeItem(key(scope));}
const REJECTED=new Set(['version_conflict','stock_insufficient','mixed_request_classes','classification_pending','rif_product_forbidden','product_unavailable','minimum_configuration_invalid','empty_request']);
export const matchesPending=(payload:string,result:{operationId?:unknown}|undefined)=>{const request=JSON.parse(payload);return (!request.catalogRevision&&!request.quoteId)||result?.operationId===request.operationId;};
const PRICING_REJECTED=new Set(['pricing_quote_expired','pricing_routing_incomplete','pricing_tax_unsupported','pricing_rounding_unsupported']);
export const knownRejection=(result:{code?:string;status?:string;operationId?:unknown}|undefined,payload:string)=>matchesPending(payload,result)&&!!result&&['requires_review','rejected'].includes(result.status??'')&&(REJECTED.has(result.code??'')||(typeof JSON.parse(payload).quoteId==='string'&&PRICING_REJECTED.has(result.code??'')));

function validatePayload(payload:string){
 if(payload.length>65536)throw new Error('invalid_pending');
 const p=JSON.parse(payload);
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
 const allowed=new Set(['operationId','createdAt','customerId','lines','expectedTotalCents','invoiceRequested','catalogRevision']);
 if(Object.keys(p).some(k=>!allowed.has(k)))throw new Error('invalid_pending');
}

/** Serialize read/save/send across tabs so a timeout's UUID cannot be overwritten. */
export async function withSaleLock<T>(scope:PortalScope,run:()=>Promise<T>):Promise<T>{
 if(!navigator.locks)throw new Error('pending_storage');
 return navigator.locks.request(key(scope),run);
}

/** Route only a validated durable payload; never fall back after a v2 rejection. */
export function saleEndpoint(payload:string):'/portal/seller/pricing/v2/sales'|'/portal/seller/sales'{
 validatePayload(payload);
 return Object.hasOwn(JSON.parse(payload),'quoteId')?'/portal/seller/pricing/v2/sales':'/portal/seller/sales';
}
