import {it,expect} from 'vitest';
import {prepare,readPreparation} from './preparation';
const scope={identityId:'5',companyId:'2',accessId:'grant:7'};
const draft={assignmentId:3,requestId:'10000000-0000-4000-8000-000000000001',linkId:4,lines:[{productId:9,quantity:2,reason:'Faltante'}]};
it('persists UUID before network and replays unchanged after lost response',async()=>{
 const data=new Map<string,string>();const store={getItem:(k:string)=>data.get(k)??null,setItem:(k:string,v:string)=>{data.set(k,v);},removeItem:(k:string)=>{data.delete(k);}};let first='';let count=0;
 const send=async(body:typeof draft&{operationId:string})=>{expect(readPreparation(store,scope,draft)?.body.operationId).toBe(body.operationId);if(!count++){first=body.operationId;throw Error('lost');}expect(body.operationId).toBe(first);return {identityId:5,companyId:2,portalAccessId:'grant:7',result:{...body,companyId:2,operatorId:5,state:'prepared',loadId:'load-1',createdAt:'2026-11-12',lines:[{...body.lines[0],requested:3,missing:1}]}};};
 await expect(prepare(store,scope,draft,send)).rejects.toThrow('lost');
 await expect(prepare(store,scope,{...draft,lines:[{productId:9,quantity:1,reason:'Faltante'}]},send)).rejects.toThrow();
 const result=await prepare(store,scope,draft,send);expect(result.loadId).toBe('load-1');await prepare(store,scope,draft,send);expect(count).toBe(2);
});
it('allows correction only after a definitive rolled-back rejection',async()=>{
 const {PreparationRejected}=await import('./preparation');const data=new Map<string,string>();const store={getItem:(k:string)=>data.get(k)??null,setItem:(k:string,v:string)=>{data.set(k,v);},removeItem:(k:string)=>{data.delete(k);}};
 await expect(prepare(store,scope,draft,async()=>{throw new PreparationRejected('stock');})).rejects.toThrow('stock');expect(readPreparation(store,scope,draft)).toBeNull();
});
