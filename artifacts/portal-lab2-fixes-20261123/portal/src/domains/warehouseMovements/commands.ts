import {validateCommand, type Command, type CommandScope} from './pending';

export type Product = {id:string;sku:string;name:string;uom:string;uomRounding:number;standardPrice:number};
export type CommandReceipt = {requestId:string;action:'entry'|'adjustment';companyId:string;companyName:string;warehouseId:string;productId:string;productName:string;quantity:number;uom:string;unitCost:number|null;supplier:string;reference:string;reason:string;actorName:string;role:string;createdAt:string;picking:string;moveIds:string[]};
export type CommandOutcome = {status:'confirmed';record:CommandReceipt}|{status:'rejected';code:'adjustment_blocked'}|{status:'unknown';code:string};
const object=(v:unknown):v is Record<string,unknown>=>!!v&&typeof v==='object'&&!Array.isArray(v);
const id=(v:unknown):v is string=>typeof v==='string'&&/^[0-9]{1,12}$/.test(v)&&Number(v)>0;
const text=(v:unknown,required=true):v is string=>typeof v==='string'&&v.length<=4096&&(!required||v.trim().length>0);
const finite=(v:unknown):v is number=>typeof v==='number'&&Number.isFinite(v);
const scopeFields=['identityId','accessId','companyId'] as const;
/** Search results are scoped server data; never reuse a response from another access. */
export function validProducts(value:unknown,scope:CommandScope):Product[]|null {
 if(!object(value)||!object(value.scope)||Object.keys(value.scope).length!==3||!scopeFields.every(k=>typeof value.scope==='object'&&value.scope!==null&&(value.scope as Record<string,unknown>)[k]===scope[k])||!Array.isArray(value.products)||value.products.length>20)return null;
 if(!value.products.every(p=>object(p)&&id(p.id)&&text(p.sku,false)&&text(p.name)&&text(p.uom)&&finite(p.uomRounding)&&p.uomRounding>0&&finite(p.standardPrice)&&p.standardPrice>=0))return null;
 if(new Set(value.products.map(p=>p.id)).size!==value.products.length)return null;
 return value.products as Product[];
}
function receipt(value:unknown,command:Command,scope:CommandScope):value is CommandReceipt {
 if(!object(value)||value.companyId!==scope.companyId)return false;
 if(!(['requestId','action','warehouseId','productId','quantity','reason'] as const).every(k=>value[k]===command[k]))return false;
 if(!['companyName','productName','uom','actorName','role'].every(k=>text(value[k])))return false;
 if(!['supplier','reference','picking'].every(k=>text(value[k],false)))return false;
 if(typeof value.createdAt!=='string'||!/^\d{4}-\d{2}-\d{2} \d{2}:\d{2}:\d{2}$/.test(value.createdAt)||!Number.isFinite(Date.parse(value.createdAt.replace(' ','T')+'Z')))return false;
 if(!Array.isArray(value.moveIds)||value.moveIds.length===0||!value.moveIds.every(id)||new Set(value.moveIds).size!==value.moveIds.length)return false;
 if(command.action==='entry')return value.unitCost===command.unitCost&&value.supplier===command.supplier&&value.reference===command.reference&&text(value.picking);
 return value.unitCost===null&&value.supplier===''&&value.reference===''&&value.picking==='';
}
/** Explicit retries send exactly the stored command. This helper never mutates durable state. */
export async function sendCommand(scope:CommandScope,payload:string,csrfToken:string):Promise<CommandOutcome> {
 let command:Command;
 try {command=validateCommand(payload,scope);}catch{return {status:'unknown',code:'invalid_pending'};}
 if(!csrfToken)return {status:'unknown',code:'request_unknown'};
 const controller=new AbortController();
 const timer=setTimeout(()=>controller.abort(),30000);
 try {
  const response=await fetch('/portal/warehouse-movements/commands',{method:'POST',credentials:'same-origin',cache:'no-store',body:payload,signal:controller.signal,headers:{'Content-Type':'application/json','X-Vafri-CSRF':csrfToken,'X-Vafri-Identity':scope.identityId,'X-Vafri-Access':scope.accessId,'X-Vafri-Company':scope.companyId}});
  const value:unknown=await response.json();
  if(response.status===409&&object(value)&&value.status==='rejected'&&value.code==='adjustment_blocked'&&value.requestId===command.requestId&&object(value.expectedScope)&&Object.keys(value.expectedScope).length===3&&scopeFields.every(k=>(value.expectedScope as Record<string,unknown>)[k]===scope[k]))return {status:'rejected',code:'adjustment_blocked'};
  if(!response.ok)return {status:'unknown',code:object(value)&&typeof value.code==='string'&&/^[a-z][a-z0-9_]{0,79}$/.test(value.code)?value.code:'request_unknown'};
  if(!object(value)||!receipt(value.record,command,scope))return {status:'unknown',code:'invalid_response'};
  return {status:'confirmed',record:value.record};
 }catch{return {status:'unknown',code:'request_unknown'};}
 finally{clearTimeout(timer);}
}
