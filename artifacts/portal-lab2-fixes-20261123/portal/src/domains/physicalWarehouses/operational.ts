'use client';
import {createContext,useEffect,useState} from 'react';
import type {PortalAccess,PortalScope} from '@/auth/portal-api';
import {parseWarehouses,type PhysicalWarehouse} from './contract';
import {emptyFilters,stockQuery,type StockFilters} from './adjustment';

const operationalWarehouses = [
 {code:'B1', company:'vafri', use:'Material internacional'},
 {code:'B2', company:'fricciones valladolid', use:'Material nacional'},
] as const;

export async function loadWarehouses(scope:PortalScope, selected:string|null, offset:number, filters:StockFilters, signal:AbortSignal){
 const response = await fetch(`/portal/physical-warehouses${stockQuery(selected,offset,filters)}`, {
  credentials:'same-origin', cache:'no-store', signal, headers:{'X-Vafri-Company':scope.companyId},
 });
 if(!response.ok)throw new Error('Consulta no disponible.');
 return parseWarehouses(await response.json(),scope,selected,offset);
}

export type OperationalWarehouse = {scope:PortalScope; warehouse:PhysicalWarehouse; use:string};
export function canOpenWarehouseLoads(bodegas:readonly OperationalWarehouse[]|null|undefined,accesses:readonly PortalAccess[]|undefined){
 return bodegas?.length===2&&!!accesses?.some(a=>a.role==='warehouse'&&a.available);
}

export function useOperationalWarehouses(scope?:PortalScope){
 const [bodegas,setBodegas]=useState<{scope:PortalScope;items:OperationalWarehouse[]}|null>(null);
 const [failedScope,setFailedScope]=useState<PortalScope>();
 const [retry,setRetry]=useState(0);

 useEffect(()=>{
  if(!scope)return;
  const controller=new AbortController();
  const timeout=setTimeout(()=>controller.abort(),10000);
  let obsolete=false;
  const companies=scope.companies?.length
   ? scope.companies.filter(c=>operationalWarehouses.some(w=>w.company===c.name.trim().toLowerCase()))
   : [{id:scope.companyId}];
  void Promise.all(companies.map(async (c):Promise<OperationalWarehouse|null>=>{
   const companyScope={identityId:scope.identityId,accessId:scope.accessId,companyId:c.id};
   const result=await loadWarehouses(companyScope,null,0,emptyFilters,controller.signal);
   const mapping=operationalWarehouses.find(w=>w.company===result.companyName.trim().toLowerCase());
   const warehouse=result.warehouses.find(w=>w.code===mapping?.code);
   return warehouse && mapping ? {scope:companyScope,warehouse,use:mapping.use} : null;
  })).then(results=>{
   if(!controller.signal.aborted)setBodegas({scope, items:results.filter((w):w is OperationalWarehouse=>w!==null)
    .sort((a,b)=>a.warehouse.code.localeCompare(b.warehouse.code))});
  }).catch(()=>{
   // Cleanup marks the request obsolete, while a timeout still needs an error message.
   if(!obsolete)setFailedScope(scope);
  }).finally(()=>clearTimeout(timeout));
  return()=>{obsolete=true;clearTimeout(timeout);controller.abort();};
 },[scope,retry]);

 return {
  bodegas:bodegas?.scope===scope?bodegas?.items??null:null,
  error:!!scope&&failedScope===scope,
  retry:()=>{setFailedScope(undefined);setRetry(n=>n+1);},
 };
}

export const OperationalInventoryContext = createContext<ReturnType<typeof useOperationalWarehouses>|undefined>(undefined);
