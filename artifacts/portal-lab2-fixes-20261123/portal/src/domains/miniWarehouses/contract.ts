import type {PortalScope} from '@/auth/portal-api';
export type MiniWarehouse={id:string;code:string;name:string;routeName:string;configured:boolean;configurationStatus:'ready'|'partial'|'pending';configuredCompanyCount:number;authorizedCompanyCount:number;accessLimited:boolean};
export type MiniStockRow={quantId:string;companyId:string;companyName:string;productId:string;sku:string;name:string;uom:string;locationId:string;location:string;lotId:string|null;lotName:string;packageId:string|null;packageName:string;quantity:number;reserved:number;available:number};
export type MiniWarehouseResult={schemaVersion:1;activeCompanyId:string;portalIdentityId:string;portalAccessId:string;canAdjust:false;authorizedCompanies:{id:string;name:string}[];warehouses:MiniWarehouse[];selectedWarehouseId:string|null;inventoryState:'not_selected'|'pending'|'empty'|'available';rows:MiniStockRow[];nextOffset:number|null};
const invalid=()=>new Error('No se pudo validar la consulta de mini almacenes.');
function object(value:unknown):Record<string,unknown>{if(!value||typeof value!=='object'||Array.isArray(value))throw invalid();return value as Record<string,unknown>;}
function text(value:unknown,empty=false):string{if(typeof value!=='string'||(!empty&&!value.trim()))throw invalid();return value;}
function numeric(value:unknown):number{if(typeof value!=='number'||!Number.isFinite(value))throw invalid();return value;}
function count(value:unknown):number{const n=numeric(value);if(!Number.isSafeInteger(n)||n<0)throw invalid();return n;}
function bool(value:unknown):boolean{if(typeof value!=='boolean')throw invalid();return value;}
const nullableId=(value:unknown)=>value===null?null:text(value);
function unique(ids:string[]){if(new Set(ids).size!==ids.length)throw invalid();}
export function parseMiniWarehouses(value:unknown,scope:PortalScope,selected:string|null,offset:number):MiniWarehouseResult{
 const body=object(value);
 if(body.schemaVersion!==1||body.canAdjust!==false||body.activeCompanyId!==scope.companyId||body.portalIdentityId!==scope.identityId||body.portalAccessId!==scope.accessId||body.selectedWarehouseId!==selected)throw invalid();
 if(!Array.isArray(body.authorizedCompanies)||!Array.isArray(body.warehouses)||!Array.isArray(body.rows)||body.rows.length>50)throw invalid();
 const companies=body.authorizedCompanies.map(v=>{const row=object(v);return{id:text(row.id),name:text(row.name)};});unique(companies.map(x=>x.id));
 const warehouses=body.warehouses.map(v=>{const row=object(v);const configuredCompanyCount=count(row.configuredCompanyCount),authorizedCompanyCount=count(row.authorizedCompanyCount);const configured=bool(row.configured);const status=row.configurationStatus;
  if(!['ready','partial','pending'].includes(String(status))||configuredCompanyCount>authorizedCompanyCount||configured!==(configuredCompanyCount>0)||status!==(configuredCompanyCount===0?'pending':configuredCompanyCount===authorizedCompanyCount?'ready':'partial'))throw invalid();
  return{id:text(row.id),code:text(row.code),name:text(row.name),routeName:text(row.routeName),configured,configurationStatus:status as MiniWarehouse['configurationStatus'],configuredCompanyCount,authorizedCompanyCount,accessLimited:bool(row.accessLimited)};
 });unique(warehouses.map(x=>x.id));
 const warehouse=warehouses.find(x=>x.id===selected);if(selected&&!warehouse)throw invalid();
 const rows=body.rows.map(v=>{const row=object(v);const companyId=text(row.companyId),companyName=text(row.companyName);if(!companies.some(c=>c.id===companyId&&c.name===companyName))throw invalid();const quantity=numeric(row.quantity),reserved=numeric(row.reserved),available=numeric(row.available);if(Math.abs(quantity-reserved-available)>0.000001)throw invalid();return{quantId:text(row.quantId),companyId,companyName,productId:text(row.productId),sku:text(row.sku,true),name:text(row.name),uom:text(row.uom),locationId:text(row.locationId),location:text(row.location),lotId:nullableId(row.lotId),lotName:text(row.lotName,true),packageId:nullableId(row.packageId),packageName:text(row.packageName,true),quantity,reserved,available};});unique(rows.map(x=>x.quantId));
 if(warehouse&&new Set(rows.map(x=>x.companyId)).size>warehouse.configuredCompanyCount)throw invalid();
 const state=body.inventoryState;if(!['not_selected','pending','empty','available'].includes(String(state)))throw invalid();
 if(!selected&&(state!=='not_selected'||rows.length))throw invalid();
 if(selected&&(!warehouse?.configured?(state!=='pending'||rows.length):rows.length?state!=='available':state!=='empty'))throw invalid();
 const next=body.nextOffset;if(next!==null&&(!Number.isSafeInteger(next)||Number(next)<=offset||!rows.length))throw invalid();
 return{schemaVersion:1,activeCompanyId:scope.companyId,portalIdentityId:scope.identityId,portalAccessId:scope.accessId,canAdjust:false,authorizedCompanies:companies,warehouses,selectedWarehouseId:selected,inventoryState:state as MiniWarehouseResult['inventoryState'],rows,nextOffset:next as number|null};
}
