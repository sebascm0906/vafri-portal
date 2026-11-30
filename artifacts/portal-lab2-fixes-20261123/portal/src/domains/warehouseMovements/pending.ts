import type {PortalScope} from '@/auth/portal-api';

export type CommandScope = Pick<PortalScope, 'identityId' | 'accessId' | 'companyId'>;
type CommandBase = {requestId:string; warehouseId:string; productId:string; quantity:number; reason:string; expectedScope:CommandScope};
export type EntryCommand = CommandBase & {action:'entry'; unitCost:number; supplier:string; reference:string};
export type AdjustmentCommand = CommandBase & {action:'adjustment'};
export type Command = EntryCommand | AdjustmentCommand;
const scopeFields = ['identityId','accessId','companyId'] as const;
const object = (value:unknown):value is Record<string,unknown> => !!value && typeof value==='object' && !Array.isArray(value);
const exact = (value:Record<string,unknown>,fields:readonly string[]) => Object.keys(value).length===fields.length && fields.every(field=>Object.hasOwn(value,field));
const validScope = (value:unknown):value is CommandScope => object(value) && exact(value,scopeFields) && scopeFields.every(field=>typeof value[field]==='string' && value[field].length>0 && value[field].length<=256 && value[field]===value[field].trim());
const number = (value:unknown):value is number => typeof value==='number' && Number.isFinite(value) && Math.abs(value)<1e9;
const text = (value:unknown,max:number,required:boolean) => typeof value==='string' && value===value.trim() && value.length<=max && (!required || value.length>0);
const id = (value:unknown) => typeof value==='string' && /^[0-9]{1,12}$/.test(value) && Number(value)>0;

/** Validate without rewriting the exact durable request body. */
export function validateCommand(payload:string,scope?:CommandScope):Command {
 if(typeof payload!=='string'||payload.length>65536)throw new Error('invalid_pending');
 let parsed:unknown;
 try { parsed=JSON.parse(payload); } catch { throw new Error('invalid_pending'); }
 if(!object(parsed))throw new Error('invalid_pending');
 const fields=['requestId','action','warehouseId','productId','quantity','reason','expectedScope'];
 if(parsed.action==='entry')fields.push('unitCost','supplier','reference');
 if(!exact(parsed,fields) || !['entry','adjustment'].includes(String(parsed.action)) ||
 typeof parsed.requestId!=='string' || !/^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/.test(parsed.requestId) ||
 !id(parsed.warehouseId)||!id(parsed.productId)||!number(parsed.quantity)||
 (parsed.action==='entry'?parsed.quantity<=0:parsed.quantity===0)||!text(parsed.reason,1000,parsed.action==='adjustment')||!validScope(parsed.expectedScope))throw new Error('invalid_pending');
 if(parsed.action==='entry'&&(!number(parsed.unitCost)||parsed.unitCost<0||!text(parsed.supplier,120,true)||!text(parsed.reference,120,true)))throw new Error('invalid_pending');
 const embedded=parsed.expectedScope;
 if(scope){
  const selected={identityId:scope.identityId,accessId:scope.accessId,companyId:scope.companyId};
  if(!validScope(selected)||scopeFields.some(field=>embedded[field]!==selected[field]))throw new Error('pending_scope');
 }
 return parsed as Command;
}
const key=(scope:CommandScope)=>{
 // PortalScope may carry non-authoritative presentation fields; never store those.
 const selected={identityId:scope.identityId,accessId:scope.accessId,companyId:scope.companyId};
 if(!validScope(selected))throw new Error('pending_scope');
 return 'vafri.warehouse.pending:'+JSON.stringify(scopeFields.map(field=>selected[field]));
};
function storage():Storage {
 if(typeof localStorage==='undefined')throw new Error('pending_storage');
 return localStorage;
}
export function readPending(scope:CommandScope):string|null {
 const payload=storage().getItem(key(scope));
 if(payload!==null)validateCommand(payload,{identityId:scope.identityId,accessId:scope.accessId,companyId:scope.companyId});
 return payload;
}
/** Must run under withCommandLock, before POST. Unavailable storage blocks mutations. */
export function savePending(scope:CommandScope,payload:string):void {
 validateCommand(payload,{identityId:scope.identityId,accessId:scope.accessId,companyId:scope.companyId});
 const previous=readPending(scope);
 if(previous!==null&&previous!==payload)throw new Error('pending_command');
 storage().setItem(key(scope),payload);
 if(readPending(scope)!==payload)throw new Error('pending_storage');
}
/** Compare-and-swap under withCommandLock; never remove a different request. */
export function clearPending(scope:CommandScope,payload:string):void {
 validateCommand(payload,{identityId:scope.identityId,accessId:scope.accessId,companyId:scope.companyId});
 if(readPending(scope)===payload){
  storage().removeItem(key(scope));
  if(readPending(scope)!==null)throw new Error('pending_storage');
 }
}
/** Serialize the complete read/save/send/clear sequence across same-origin tabs. */
export async function withCommandLock<T>(scope:CommandScope,run:()=>Promise<T>):Promise<T> {
 if(typeof navigator==='undefined'||!navigator.locks)throw new Error('pending_storage');
 return navigator.locks.request(key(scope),run);
}
