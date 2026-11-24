import {parsePreparationResult,type PreparationResult} from './preparation';
export type InboxLine = {linkId?:number;productId:number;productName:string;quantity:number;companyId:number;physicalWarehouseId:number;physicalWarehouseName:string;warehouseId:number;uomId:number;uomName:string};
export type InboxItem = {requestId:string;assignmentId:number;routeName:string;sellerName:string;createdAt:string;state:'received';lines:InboxLine[];preparations?:{linkId:number;canPrepare:boolean;result:PreparationResult|null}[]};
export type Inbox = {items:InboxItem[];nextCursor:number|null;canPrepare:boolean};
export type InboxScope = {identityId:string;companyId:string;accessId:string};
const object=(v:unknown):v is Record<string,unknown>=>!!v&&typeof v==='object'&&!Array.isArray(v);
const id=(v:unknown)=>typeof v==='number'&&Number.isSafeInteger(v)&&v>0;
export function parseInbox(v:unknown,scope:InboxScope):Inbox {
 if(!object(v)||v.version!==1||String(v.identityId)!==scope.identityId||String(v.companyId)!==scope.companyId||v.portalAccessId!==scope.accessId||typeof v.canPrepare!=='boolean'||!(v.nextCursor===null||id(v.nextCursor))||!Array.isArray(v.items)||v.items.length>100)throw Error('scope');
 for(const item of v.items){
  if(!object(item)||typeof item.requestId!=='string'||!id(item.assignmentId)||typeof item.routeName!=='string'||typeof item.sellerName!=='string'||typeof item.createdAt!=='string'||item.state!=='received'||!Array.isArray(item.lines)||!item.lines.length||item.lines.length>100)throw Error('item');
  if(v.canPrepare&&!Array.isArray(item.preparations))throw Error('capability');
  if(item.preparations!==undefined){
   if(!Array.isArray(item.preparations))throw Error('preparations');
   for(const p of item.preparations){
    if(!object(p)||!id(p.linkId)||typeof p.canPrepare!=='boolean'||!item.lines.some(l=>object(l)&&l.linkId===p.linkId))throw Error('slice');
    if(p.result!==null){const r=parsePreparationResult(p.result,scope.companyId);if(r.requestId!==item.requestId||r.assignmentId!==item.assignmentId||r.linkId!==p.linkId||p.canPrepare)throw Error('receipt scope');}
   }
  }
  for(const l of item.lines)if(!object(l)||!id(l.productId)||!id(l.physicalWarehouseId)||!id(l.warehouseId)||!id(l.uomId)||String(l.companyId)!==scope.companyId||typeof l.physicalWarehouseName!=='string'||typeof l.productName!=='string'||typeof l.uomName!=='string'||typeof l.quantity!=='number'||!Number.isFinite(l.quantity)||l.quantity<=0||l.quantity>1000)throw Error('line');
 }
 return v as unknown as Inbox;
}
