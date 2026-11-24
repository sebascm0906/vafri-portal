import type {PortalScope} from '@/auth/portal-api';
export type DiscountItem={id:string;invoiceId:string;label:string;receiverName:string;currency:string;amountTotal:string;revision:number;financialToken:string;suggestedPercent:'50';finalPercent:string|null;status:'pending'|'confirmed'|'stale'|'applied';application?:DiscountApplication;confirmedBy:string|null;confirmedAt:string|null};
export type DiscountTotals={untaxed:string;tax:string;total:string};
export type DiscountApplication={status:'ready'|'blocked'|'applied'|'stale';reason:null|'confirmation_required'|'configuration_required'|'unsupported_invoice'|'already_applied'|'invoice_changed';appliedBy:string|null;appliedAt:string|null;before:DiscountTotals|null;after:DiscountTotals|null;lines:{id:string;name:string;quantity:string;priceUnit:string;discountPercent:string;subtotal:string;total:string}[]};
export type ApplyCommand=Omit<DiscountCommand,'finalPercent'>;
export type DiscountWorkspace={scope:PortalScope;role:'accounting';companyName:string;canManage:true;items:DiscountItem[];total:number;truncated:boolean};
export type DiscountCommand={commandId:string;expectedScope:PortalScope;requestId:string;expectedRevision:number;expectedFinancialToken:string;finalPercent:string};
export const record=(v:unknown):v is Record<string,unknown>=>!!v&&typeof v==='object'&&!Array.isArray(v);
const text=(v:unknown,max=300):v is string=>typeof v==='string'&&!!v.trim()&&v.length<=max;
export const sameScope=(a:PortalScope,b:PortalScope|undefined)=>!!b&&a.identityId===b.identityId&&a.accessId===b.accessId&&a.companyId===b.companyId;
export const validPercent=(v:unknown):v is string=>typeof v==='string'&&/^(0|[1-9]\d?)(\.\d{1,2})?$/.test(v)&&Number(v)<100;
const decimal=(v:unknown):v is string=>typeof v==='string'&&v.length<=1024&&/^-?\d+(\.\d+)?([eE][+-]?\d{1,3})?$/.test(v)&&Number.isFinite(Number(v));
const totals=(v:unknown):v is DiscountTotals=>record(v)&&['untaxed','tax','total'].every(k=>decimal(v[k]));
function validApplication(v:unknown,item:Record<string,unknown>):boolean{
 if(!record(v)||!['ready','blocked','applied','stale'].includes(String(v.status))||![null,'confirmation_required','configuration_required','unsupported_invoice','already_applied','invoice_changed'].includes(v.reason as string|null)||!Array.isArray(v.lines))return false;
 if(v.status==='ready'||v.status==='blocked')return item.status!=='applied'&&(v.status!=='blocked'||['confirmation_required','configuration_required','unsupported_invoice','invoice_changed'].includes(String(v.reason)))&&(v.status!=='ready'||item.status==='confirmed'&&v.reason===null)&&v.appliedBy===null&&v.appliedAt===null&&v.before===null&&v.after===null&&v.lines.length===0;
 return (item.status==='applied'||item.status==='stale')&&text(v.appliedBy)&&typeof v.appliedAt==='string'&&Number.isFinite(Date.parse(v.appliedAt))&&totals(v.before)&&totals(v.after)&&v.lines.length>0&&v.lines.every(l=>record(l)&&text(l.id,128)&&text(l.name)&&['quantity','priceUnit','subtotal','total'].every(k=>decimal(l[k]))&&validPercent(l.discountPercent))&&new Set(v.lines.map(l=>l.id)).size===v.lines.length;
}
export function validItem(v:unknown):v is DiscountItem{
 if(!record(v)||!['id','invoiceId'].every(k=>text(v[k],128))||!['label','receiverName'].every(k=>text(v[k]))||!text(v.currency,16)||typeof v.amountTotal!=='string'||! /^-?\d{1,16}(\.\d{1,6})?$/.test(v.amountTotal)||!Number.isSafeInteger(v.revision)||Number(v.revision)<1||typeof v.financialToken!=='string'||! /^[a-f0-9]{64}$/.test(v.financialToken)||v.suggestedPercent!=='50')return false;
 if(v.application!==undefined&&!validApplication(v.application,v))return false;
 if(v.status==='applied'&&(!record(v.application)||v.application.status!=='applied'))return false;
 if(v.status==='pending')return v.finalPercent===null&&v.confirmedBy===null&&v.confirmedAt===null;
 return (v.status==='confirmed'||v.status==='stale'||v.status==='applied')&&validPercent(v.finalPercent)&&text(v.confirmedBy)&&typeof v.confirmedAt==='string'&&Number.isFinite(Date.parse(v.confirmedAt));
}
export function parseWorkspace(v:unknown,scope:PortalScope|undefined):DiscountWorkspace{
 if(!record(v)||!record(v.scope)||!['identityId','accessId','companyId'].every(k=>text((v.scope as Record<string,unknown>)[k],128))||!sameScope(v.scope as PortalScope,scope)||v.role!=='accounting'||v.canManage!==true||!text(v.companyName)||!Number.isSafeInteger(v.total)||Number(v.total)<0||typeof v.truncated!=='boolean'||!Array.isArray(v.items)||v.items.length>500||!v.items.every(validItem)||new Set(v.items.map(i=>i.id)).size!==v.items.length||Number(v.total)<v.items.length)throw Error('No se pudo validar el alcance de las decisiones.');
 return v as DiscountWorkspace;
}
export function parseConfirmation(v:unknown,command:DiscountCommand,original:DiscountItem):DiscountItem{
 if(!record(v)||!validItem(v.item)||typeof v.replayed!=='boolean'||v.item.id!==command.requestId||v.item.invoiceId!==original.invoiceId||v.item.status!=='confirmed'||v.item.revision!==command.expectedRevision+1||v.item.financialToken!==command.expectedFinancialToken||Number(v.item.finalPercent)!==Number(command.finalPercent)||v.item.amountTotal!==original.amountTotal||v.item.currency!==original.currency)throw Error('No se pudo validar la confirmación. Reintenta la misma decisión.');
 return v.item;
}

export function parseApplication(v:unknown,command:ApplyCommand,original:DiscountItem):DiscountItem{
 if(!record(v)||!validItem(v.item)||typeof v.replayed!=='boolean'||v.item.id!==command.requestId||v.item.invoiceId!==original.invoiceId||v.item.status!=='applied'||v.item.application?.status!=='applied'||v.item.revision!==command.expectedRevision+1||v.item.financialToken===command.expectedFinancialToken||v.item.finalPercent!==original.finalPercent||v.item.currency!==original.currency||v.item.application.before?.total!==original.amountTotal||v.item.application.after?.total!==v.item.amountTotal)throw Error('No se pudo validar la aplicación. Reintenta la misma aplicación.');
 return v.item;
}
