import {pdfFilename} from '@/lib/pdf-filename';
import {PortalApi,type PortalScope} from '@/auth/portal-api';
export type DraftLine={id:string;displayType:'product'|'section'|'note';sku:string;name:string;quantity:string|null;uom:string|null;unitPrice:string|null;discountPercent:string|null;subtotal:string|null;total:string|null;taxLabels:string[]};
export type DraftDetail={id:number;label:string;state:'draft';revision:string;date:string|null;issuer:{id:string;name:string;logoAvailable:boolean};customer:{name:string};currency:{code:string;decimalPlaces:number;symbol:string};lines:DraftLine[];totals:{subtotal:string;tax:string;total:string;roundingAdjustment:string;taxGroups:{name:string;base:string;amount:string}[]};sellerDiscount:{kind:'uniform'|'per_line'|'unavailable';percent:string|null};sellerDiscountEvidence:'verified'|'unavailable'|'source_changed'};
const obj=(x:unknown):x is Record<string,unknown>=>!!x&&typeof x==='object'&&!Array.isArray(x);
const str=(x:unknown):x is string=>typeof x==='string'&&x.length<=20000;
const decimal=(x:unknown):x is string=>typeof x==='string'&&x.length<128&&/^-?\d+(\.\d+)?$/.test(x)&&Number.isFinite(Number(x));
const match=(x:unknown,s:PortalScope)=>obj(x)&&x.identityId===s.identityId&&x.accessId===s.accessId&&x.companyId===s.companyId;
export function parseDraft(x:unknown,scope:PortalScope,id:number):DraftDetail{
 if(!obj(x)||x.contract!=='billing-draft-read/1'||!match(x.scope,scope)||!obj(x.invoice))throw Error('invalid_draft');
 const i=x.invoice,t=i.totals,d=i.sellerDiscount,c=i.currency;
 if(i.id!==id||!Number.isSafeInteger(id)||id<=0||i.state!=='draft'||!str(i.label)||typeof i.revision!=='string'||!/^[a-f0-9]{64}$/.test(i.revision)||(i.date!==null&&(typeof i.date!=='string'||!/^\d{4}-\d{2}-\d{2}$/.test(i.date)))||!obj(i.issuer)||!str(i.issuer.id)||!str(i.issuer.name)||typeof i.issuer.logoAvailable!=='boolean'||!obj(i.customer)||!str(i.customer.name)||!obj(c)||typeof c.code!=='string'||!/^[A-Z]{3}$/.test(c.code)||!Number.isInteger(c.decimalPlaces)||Number(c.decimalPlaces)<0||Number(c.decimalPlaces)>6||!str(c.symbol)||!obj(t)||!['subtotal','tax','total','roundingAdjustment'].every(k=>decimal(t[k]))||!Array.isArray(t.taxGroups)||!t.taxGroups.every(g=>obj(g)&&str(g.name)&&decimal(g.base)&&decimal(g.amount)))throw Error('invalid_draft');
 if(!Array.isArray(i.lines)||!i.lines.every(l=>obj(l)&&str(l.id)&&str(l.name)&&str(l.sku)&&Array.isArray(l.taxLabels)&&l.taxLabels.every(str)&&(l.displayType==='product'?str(l.uom)&&['quantity','unitPrice','discountPercent','subtotal','total'].every(k=>decimal(l[k])):['section','note'].includes(String(l.displayType))&&['quantity','uom','unitPrice','discountPercent','subtotal','total'].every(k=>l[k]===null)&&l.sku===''&&l.taxLabels.length===0))||new Set(i.lines.map(l=>l.id)).size!==i.lines.length)throw Error('invalid_draft');
 if(!obj(d)||!['uniform','per_line','unavailable'].includes(String(d.kind))||!['verified','unavailable','source_changed'].includes(String(i.sellerDiscountEvidence))||(d.kind==='uniform'?i.sellerDiscountEvidence!=='verified'||!decimal(d.percent)||Number(d.percent)<0||Number(d.percent)>100:d.percent!==null)||(d.kind==='per_line'&&i.sellerDiscountEvidence!=='verified')||(d.kind==='unavailable'&&i.sellerDiscountEvidence==='verified'))throw Error('invalid_draft');
 return i as unknown as DraftDetail;
}
async function request(scope:PortalScope,id:number,pdf:boolean,signal:AbortSignal){
 if(!Number.isSafeInteger(id)||id<=0)throw Error('invalid_draft');
 const session=await new PortalApi().restore();signal.throwIfAborted();
 if(session.identityId!==scope.identityId||session.activeAccess?.id!==scope.accessId||String(session.activeAccess.companyId)!==scope.companyId)throw Error('scope_changed');
 const r=await fetch(`/billing-inventory/drafts/${id}${pdf?'/pdf':''}`,{method:'GET',credentials:'same-origin',cache:'no-store',signal:AbortSignal.any([signal,AbortSignal.timeout(30000)]),headers:{'X-Vafri-Identity':scope.identityId,'X-Vafri-Access':scope.accessId,'X-Vafri-Company':scope.companyId}});
 if(!r.ok)throw Error([401,403].includes(r.status)?'access_expired':r.status===404?'draft_unavailable':'request_failed');return r;
}
export async function readDraft(scope:PortalScope,id:number,signal:AbortSignal){const r=await request(scope,id,false,signal);const x=await r.json();signal.throwIfAborted();return parseDraft(x,scope,id);}
export async function readDraftPdf(scope:PortalScope,id:number,signal:AbortSignal){
 const r=await request(scope,id,true,signal);if(r.headers.get('Content-Type')?.split(';')[0].trim().toLowerCase()!=='application/pdf')throw Error('invalid_pdf');
 const blob=await r.blob();signal.throwIfAborted();if(!blob.size||await blob.slice(0,5).text()!=='%PDF-')throw Error('invalid_pdf');signal.throwIfAborted();return {blob,filename:pdfFilename(r.headers.get('Content-Disposition'))??'borrador.pdf'};
}
