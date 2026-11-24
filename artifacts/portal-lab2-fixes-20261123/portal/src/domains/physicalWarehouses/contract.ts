import type {PortalScope} from '@/auth/portal-api';
export type PhysicalWarehouse = {id:string;code:string;name:string;primaryUse:string;configured:boolean};
export type StockRow = {quantId?:string;revision?:string;uomRounding?:number;originalKey?:string;fmsi?:string;brand?:string;categoryName?:string;lotName?:string;packageName?:string;productId:string;sku:string;name:string;uom:string;location:string;quantity:number;reserved:number;available:number};
export type WarehouseResult = {companyId:string;companyName:string;portalIdentityId:string;portalAccessId:string;canAdjust:boolean;filters:{categories:{id:string;name:string}[];brands:string[]};warehouses:PhysicalWarehouse[];selectedWarehouseId:string|null;rows:StockRow[];nextOffset:number|null};
const invalid=()=>new Error('Consulta no disponible');
function object(value:unknown):Record<string,unknown>{if(!value||typeof value!=='object'||Array.isArray(value))throw invalid();return value as Record<string,unknown>;}
function text(value:unknown,empty=false):string{if(typeof value!=='string'||(!empty&&!value.trim()))throw invalid();return value;}
function number(value:unknown):number{if(typeof value!=='number'||!Number.isFinite(value))throw invalid();return value;}
export function parseWarehouses(value:unknown,scope:PortalScope,selected:string|null,offset:number):WarehouseResult{
 const body=object(value);
 if(body.companyId!==scope.companyId||body.portalIdentityId!==scope.identityId||body.portalAccessId!==scope.accessId||body.selectedWarehouseId!==selected)throw invalid();
 if(!Array.isArray(body.warehouses)||!Array.isArray(body.rows)||body.rows.length>50)throw invalid();
 const warehouses=body.warehouses.map(value=>{const row=object(value);if(typeof row.configured!=='boolean')throw invalid();return {id:text(row.id),code:text(row.code),name:text(row.name),primaryUse:text(row.primaryUse,true),configured:row.configured};});
 if(new Set(warehouses.map(w=>w.id)).size!==warehouses.length)throw invalid();
 const rows=body.rows.map(value=>{const row=object(value);return {...(body.canAdjust===true?{quantId:text(row.quantId),revision:text(row.revision),uomRounding:number(row.uomRounding)}:{}),originalKey:typeof row.originalKey==='string'?row.originalKey:'',fmsi:typeof row.fmsi==='string'?row.fmsi:'',brand:typeof row.brand==='string'?row.brand:'',categoryName:typeof row.categoryName==='string'?row.categoryName:'',lotName:typeof row.lotName==='string'?row.lotName:'',packageName:typeof row.packageName==='string'?row.packageName:'',productId:text(row.productId),sku:text(row.sku,true),name:text(row.name),uom:text(row.uom),location:text(row.location),quantity:number(row.quantity),reserved:number(row.reserved),available:number(row.available)};});
 const nextOffset=body.nextOffset;
 if(nextOffset!==null&&(!Number.isSafeInteger(nextOffset)||Number(nextOffset)<=offset))throw invalid();
 const warehouse=warehouses.find(w=>w.id===selected);
 if(selected&&!warehouse)throw invalid();
 if((!selected||!warehouse?.configured)&&(rows.length||nextOffset!==null))throw invalid();
 const facets=body.filters===undefined?{categories:[],brands:[]}:object(body.filters);if(!Array.isArray(facets.categories)||!Array.isArray(facets.brands))throw invalid();const filters={categories:facets.categories.map(v=>{const x=object(v);return{id:text(x.id),name:text(x.name)}}),brands:facets.brands.map(v=>text(v))};
 return {canAdjust:body.canAdjust===true,filters,companyId:scope.companyId,companyName:text(body.companyName),portalIdentityId:scope.identityId,portalAccessId:scope.accessId,warehouses,selectedWarehouseId:selected,rows,nextOffset:nextOffset as number|null};
}
