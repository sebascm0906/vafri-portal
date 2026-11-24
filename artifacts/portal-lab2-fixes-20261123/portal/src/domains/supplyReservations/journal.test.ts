import {expect,it} from 'vitest';
import {prepareAttempt,readAttempt,recordReceipt} from './journal';
import type {ReservationScope} from './contract';
const scope:ReservationScope={role:'seller',identityId:41,assignmentId:51,accessId:'supply:51',companyIds:[1],expiresAt:Date.now()+60000,csrfToken:'csrf'};
function storage(){const map=new Map<string,string>();return {getItem:(k:string)=>map.get(k)??null,setItem:(k:string,v:string)=>{map.set(k,v);},removeItem:(k:string)=>{map.delete(k);},map};}
it('persists a UUID before send and reuses exact frozen body after reload',()=>{
 const s=storage();const first=prepareAttempt(s,scope,'requests',{purpose:'resupply',lines:[{productId:81,quantity:12}]});
 expect(first.body.requestId).toMatch(/^[a-f0-9-]{36}$/);expect(readAttempt(s,scope)?.body).toEqual(first.body);
 expect(prepareAttempt(s,scope,'requests',{purpose:'resupply',lines:[{productId:81,quantity:12}]})).toEqual(first);
 expect(()=>prepareAttempt(s,scope,'requests',{purpose:'resupply',lines:[{productId:81,quantity:13}]})).toThrow();
});
it('does not mix scope or operation while outcome is uncertain',()=>{
 const s=storage();prepareAttempt(s,scope,'cancel',{requestId:'11111111-1111-4111-8111-111111111111',revision:0});
 expect(readAttempt(s,{...scope,assignmentId:52})).toBeNull();
 expect(()=>prepareAttempt(s,scope,'requests',{purpose:'resupply',lines:[]})).toThrow();
});
it('fails closed on storage failure and corrupted pending data',()=>{
 expect(()=>prepareAttempt({getItem:()=>null,setItem:()=>{throw Error('quota');}},scope,'requests',{})).toThrow();
 const s=storage();prepareAttempt(s,scope,'requests',{});for(const k of s.map.keys())s.map.set(k,'{}');expect(()=>readAttempt(s,scope)).toThrow();
});
it('records receipt without deleting an uncertain attempt or another UUID',()=>{
 const s=storage();const a=prepareAttempt(s,scope,'cancel',{requestId:'11111111-1111-4111-8111-111111111111',revision:0});
 expect(()=>recordReceipt(s,scope,'wrong',{})).toThrow();expect(readAttempt(s,scope)?.status).toBe('pending');
 recordReceipt(s,scope,a.id,{state:'cancelled'});expect(readAttempt(s,scope)?.status).toBe('confirmed');expect(readAttempt(s,scope)?.body).toEqual(a.body);
});
it('never persists credentials supplied accidentally',()=>{
 const s=storage();expect(()=>prepareAttempt(s,scope,'cancel',{pin:'1234'})).toThrow();expect(s.map.size).toBe(0);
});
it('requires confirmed result before archiving for next operation',async()=>{
 const {archiveConfirmed}=await import('./journal');const s=storage();const a=prepareAttempt(s,scope,'requests',{});
 expect(()=>archiveConfirmed(s,scope,a.id)).toThrow();recordReceipt(s,scope,a.id,{state:'reserved'});
 archiveConfirmed(s,scope,a.id);expect(readAttempt(s,scope)).toBeNull();
 expect([...s.map.values()].some(raw=>raw.includes(a.id))).toBe(true);
 expect(prepareAttempt(s,scope,'cancel',{requestId:a.id,revision:0}).id).not.toBe(a.id);
});
it('archives a definite rejection but retains its original command',async()=>{
 const {recordRejection,archiveResolved}=await import('./journal');const s=storage();const a=prepareAttempt(s,scope,'requests',{});
 recordRejection(s,scope,a.id,'stock_insufficient');archiveResolved(s,scope,a.id);expect(readAttempt(s,scope)).toBeNull();expect([...s.map.values()].some(v=>v.includes('stock_insufficient'))).toBe(true);
});
it('does not replace or archive a UUID with a recorded idempotency conflict',async()=>{
 const {recordConflict,archiveResolved}=await import('./journal');const s=storage();const a=prepareAttempt(s,scope,'requests',{});recordConflict(s,scope,a.id);
 expect(readAttempt(s,scope)?.conflictCode).toBe('idempotency_conflict');expect(()=>prepareAttempt(s,scope,'requests',{})).toThrow();expect(()=>archiveResolved(s,scope,a.id)).toThrow();expect(readAttempt(s,scope)?.id).toBe(a.id);
});
