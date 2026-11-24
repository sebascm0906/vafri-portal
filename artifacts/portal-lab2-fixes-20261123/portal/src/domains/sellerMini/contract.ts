import {parseSummary,type MiniSummary} from './summary';
import {SellerMiniAccessError,type SellerMiniScope} from './session';
export type MiniRow={brand?:string|null;quantId:number;linkId:number;productId:number;sku:string;name:string;uomId:number;uom:string;companyId:number;companyName:string;locationId:number;location:string;lotId:number|null;lotName:string;packageId:number|null;packageName:string;quantity:number;reserved:number;available:number};
export type SellerMiniResult={summary?:MiniSummary;route:{id:number;code:string;name:string};companies:{id:number;name:string;configured:boolean}[];links:{id:number;companyId:number;locationId:number;locationName:string}[];configurationStatus:'ready'|'partial'|'pending';inventoryState:'available'|'empty'|'pending';rows:MiniRow[];nextCursor:number|null};
const bad=()=>new Error('No se pudo validar la consulta de tu minialmacén.');
function obj(v:unknown):Record<string,unknown>{if(!v||typeof v!=='object'||Array.isArray(v))throw bad();return v as Record<string,unknown>;}
function arr(v:unknown):unknown[]{if(!Array.isArray(v))throw bad();return v;}
function id(v:unknown):number{if(typeof v!=='number'||!Number.isSafeInteger(v)||v<=0)throw bad();return v;}
function str(v:unknown,empty=false):string{if(typeof v!=='string'||(!empty&&!v.trim()))throw bad();return v;}
function bool(v:unknown):boolean{if(typeof v!=='boolean')throw bad();return v;}
function num(v:unknown):number{if(typeof v!=='number'||!Number.isFinite(v))throw bad();return v;}
function unique(ids:number[]){if(new Set(ids).size!==ids.length)throw bad();}
const nullableId=(v:unknown)=>v===null?null:id(v);
export function parseSellerMini(value:unknown,scope:SellerMiniScope,after:number,routeId?:number):SellerMiniResult{
 if(scope.expiresAt<=Date.now())throw new SellerMiniAccessError();
 const b=obj(value);
 if(b.version!==1||String(id(b.identityId))!==scope.identityId||b.assignmentId!==scope.assignmentId||b.portalAccessId!==scope.accessId||b.companyId!==null||b.canAdjust!==false)throw bad();
 const r=obj(b.route);const route={id:id(r.id),code:str(r.code),name:str(r.name)};
 if(routeId!==undefined&&route.id!==routeId)throw bad();
 const companies=arr(b.companies).map(v=>{const c=obj(v);return{id:id(c.id),name:str(c.name),configured:bool(c.configured)};});unique(companies.map(c=>c.id));
 if(JSON.stringify(companies.map(c=>String(c.id)).sort())!==JSON.stringify([...scope.companyIds].sort()))throw bad();
 const links=arr(b.links).map(v=>{const l=obj(v);return{id:id(l.id),companyId:id(l.companyId),locationId:id(l.locationId),locationName:str(l.locationName)};});unique(links.map(l=>l.id));unique(links.map(l=>l.companyId));unique(links.map(l=>l.locationId));
 if(links.some(l=>!companies.some(c=>c.id===l.companyId&&c.configured))||companies.some(c=>c.configured!==links.some(l=>l.companyId===c.id)))throw bad();
 const status=links.length===0?'pending':links.length===companies.length?'ready':'partial';
 if(b.configurationStatus!==status)throw bad();
 const rows=arr(b.rows).map(v=>{const q=obj(v);const companyId=id(q.companyId),linkId=id(q.linkId),companyName=str(q.companyName);
 if(!links.some(l=>l.id===linkId&&l.companyId===companyId)||!companies.some(c=>c.id===companyId&&c.name===companyName))throw bad();
 const quantity=num(q.quantity),reserved=num(q.reserved),available=num(q.available);
 if(Math.abs(quantity-reserved-available)>0.000001)throw bad();
 if('brand' in q&&q.brand!==null&&typeof q.brand!=='string')throw bad();
 return{...('brand' in q?{brand:q.brand as string|null}:{}),quantId:id(q.quantId),linkId,productId:id(q.productId),sku:str(q.sku,true),name:str(q.name),uomId:id(q.uomId),uom:str(q.uom),companyId,companyName,locationId:id(q.locationId),location:str(q.location),lotId:nullableId(q.lotId),lotName:str(q.lotName,true),packageId:nullableId(q.packageId),packageName:str(q.packageName,true),quantity,reserved,available};});unique(rows.map(q=>q.quantId));
 if(rows.length>50||rows.some((q,i)=>q.quantId<=(i?rows[i-1].quantId:after)))throw bad();
 const state=status==='pending'?'pending':rows.length?'available':'empty';if(b.inventoryState!==state)throw bad();
 const next=b.nextCursor===null?null:id(b.nextCursor);
 if(next!==null&&(status==='pending'||next<=after||(rows.length>0&&next<rows[rows.length-1].quantId)))throw bad();
 return{route,companies,links,configurationStatus:status,inventoryState:state,rows,nextCursor:next,...('summary' in b?{summary:parseSummary(b.summary)}:{})};
}
