import type {PortalScope,PortalSession} from '@/auth/portal-api';
import {reservationRequest} from './client';
import {parseRequests,STAGE_STATES,type Reservation,type ReservationScope,type Stage,type Summary} from './contract';

export type WarehouseScope=Extract<ReservationScope,{role:'warehouse'}>;
export type QueueCursors=Partial<Record<number,number>>;
export type WarehouseQueue={warehouseId:number;name:string;scopes:WarehouseScope[]};

// Reads for the same portal session compete for the same Odoo locks.
let queueReads:Promise<unknown>=Promise.resolve();
function readCompanyPage(scope:WarehouseScope,path:string,signal?:AbortSignal){
 const next=queueReads.then(()=>{
  signal?.throwIfAborted();
  return reservationRequest(scope,path,undefined,signal);
 });
 queueReads=next.catch(()=>undefined);
 return next;
}

export function warehouseQueue(scope:PortalScope,session:PortalSession,warehouse:{id:string;name:string}):WarehouseQueue {
 const companies=scope.companies?.length?scope.companies:[{id:scope.companyId}];
 return {
  warehouseId:Number(warehouse.id),name:warehouse.name,
  scopes:companies.map(({id})=>({role:'warehouse',companyId:Number(id),identityId:Number(scope.identityId),
   accessId:scope.accessId,expiresAt:Date.parse(session.expiresAt),csrfToken:session.csrfToken})),
 };
}

export async function readWarehouseQueue(queue:WarehouseQueue,stage:Stage,query:string,cursors?:QueueCursors,signal?:AbortSignal){
 const pages=await Promise.all(queue.scopes.filter(s=>!cursors||cursors[s.companyId]!==undefined).map(async scope=>{
  const after=cursors?.[scope.companyId]??0;
  const params=new URLSearchParams(query.split('?')[1]);
  params.set('after',String(after));
  const page=parseRequests(await readCompanyPage(scope,'warehouse/requests?'+params,signal),scope);
  if(after&&page.nextCursor!==null&&(newestFirst(stage)?page.nextCursor>=after:page.nextCursor<=after))throw new Error('Paginación inválida.');
  const items=page.items.flatMap(r=>{
   const fractions=r.fractions.filter(f=>f.physicalWarehouseId===queue.warehouseId&&STAGE_STATES[stage].includes(f.state));
   if(!fractions.length)return [];
   const links=new Set(fractions.map(f=>f.linkId));
   return [{...r,fractions,originalLines:r.originalLines.filter(l=>links.has(l.linkId!))}];
  });
  return {companyId:scope.companyId,items,next:page.nextCursor};
 }));
 const nextCursor:QueueCursors={};
 for(const page of pages)if(page.next!==null)nextCursor[page.companyId]=page.next;
 return {items:sortQueue(pages.flatMap(p=>p.items),stage),nextCursor:Object.keys(nextCursor).length?nextCursor:null};
}

export const queueRowKey=(row:Reservation)=>`${row.requestId}:${row.fractions[0].companyId}`;
const newestFirst=(stage:Stage)=>stage==='done'||stage==='history';
export function sortQueue(rows:Reservation[],stage:Stage){
 const order=newestFirst(stage)?-1:1;
 return rows.sort((a,b)=>order*(Date.parse(a.createdAt)-Date.parse(b.createdAt))||queueRowKey(a).localeCompare(queueRowKey(b)));
}

export async function summarizeWarehouseQueue(queue:WarehouseQueue,signal:AbortSignal,includeDone=true):Promise<Summary>{
 async function count(stage:Exclude<Stage,'history'>){
  const fractions=new Set<string>();
  let cursor:QueueCursors|null|undefined;
  do{
   const page=await readWarehouseQueue(queue,stage,`warehouse/requests?stage=${stage}&limit=100`,cursor??undefined,signal);
   for(const r of page.items)for(const f of r.fractions)fractions.add(`${r.requestId}:${f.linkId}`);
   cursor=page.nextCursor;
  }while(cursor&&!signal.aborted);
  return fractions.size;
 }
 const [received,preparing,done]=await Promise.all([count('received'),count('preparing'),includeDone?count('done'):0]);
 return {received,preparing,done,doneDays:7};
}
