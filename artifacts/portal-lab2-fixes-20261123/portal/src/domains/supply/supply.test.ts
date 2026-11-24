import {expect,it} from 'vitest';
import {parsePortalSession} from '@/auth/portal-api';
import {capture,readPending,parseWorkspace} from './client';
const access={id:'supply:7',role:'supply',companyId:null,companyIds:['1','2'],assignmentId:7,companyName:'Empresas del recorrido',label:'Ruta prueba',href:'/vendedor/solicitudes',available:true};
export const session={identityId:'5',name:'Vendedor prueba',identityKind:'employee',expiresAt:'2099-01-01T00:00:00Z',csrfToken:'csrf',accesses:[access],activeAccess:{...access,companyIds:['1','2']}};
it('accepts supply without company selector and checks selected scope structurally',()=>{
 expect(parsePortalSession(session).activeAccess?.role).toBe('supply');
 expect(()=>parsePortalSession({...session,activeAccess:{...access,companyIds:['3']}})).toThrow();
});
it('rejects another assignment workspace',()=>{
 expect(()=>parseWorkspace({version:1,identityId:5,assignmentId:8,companyIds:[1,2],routeName:'Other'},parsePortalSession(session))).toThrow();
});
it('persists folio before network and retries immutable original payload',async()=>{
 const data=new Map<string,string>();const storage={getItem:(k:string)=>data.get(k)??null,setItem:(k:string,v:string)=>{data.set(k,v);},removeItem:(k:string)=>{data.delete(k);}};
 const s=parsePortalSession(session);const lines=[{productId:9,quantity:2}];let attempt=0;let first='';
 const send=async(body:{requestId:string;lines:typeof lines})=>{expect(readPending(storage,s)?.requestId).toBe(body.requestId);if(!attempt++){first=body.requestId;throw new Error('lost');}expect(body.requestId).toBe(first);return {version:1,requestId:body.requestId,assignmentId:7,identityId:5,routeId:1,channel:'portal',createdAt:'2026-11-12',state:'sent',executable:false,lines:[{...lines[0],companyId:1,warehouseId:1,physicalWarehouseId:1,uomId:1}]};};
 await expect(capture(storage,s,lines,send)).rejects.toThrow('lost');
 await expect(capture(storage,s,[{productId:9,quantity:3}],send)).rejects.toThrow();
 await capture(storage,s,lines,send);expect(readPending(storage,s)).toBeNull();
});
it('recovers acknowledgement when deleting pending storage failed',async()=>{
 const data=new Map<string,string>();let fail=true;const storage={getItem:(k:string)=>data.get(k)??null,setItem:(k:string,v:string)=>{data.set(k,v);},removeItem:(k:string)=>{if(fail)throw Error('disk');data.delete(k);}};
 const s=parsePortalSession(session),lines=[{productId:9,quantity:2}];let calls=0;
 const send=async(body:{requestId:string})=>{calls++;return {version:1,requestId:body.requestId,assignmentId:7,identityId:5,routeId:1,channel:'portal',createdAt:'2026-11-12',state:'sent',executable:false,lines:[{...lines[0],companyId:1,warehouseId:1,physicalWarehouseId:1,uomId:1}]};};
 await expect(capture(storage,s,lines,send)).rejects.toThrow('disk');fail=false;
 await capture(storage,s,lines,send);expect(readPending(storage,s)).toBeNull();expect(calls).toBe(1);
});
it('rejects fractional units before saving and releases a definitive rejection',async()=>{
 const {validateQuantities,RejectedRequest}=await import('./client');
 expect(()=>validateQuantities([{productId:9,quantity:1.5}],[{id:9,name:'Pieza',code:'P',uom:'pieza',rounding:1,companyId:1}])).toThrow();
 const data=new Map<string,string>();const store={getItem:(k:string)=>data.get(k)??null,setItem:(k:string,v:string)=>{data.set(k,v);},removeItem:(k:string)=>{data.delete(k);}};
 const s=parsePortalSession(session);
 await expect(capture(store,s,[{productId:9,quantity:1}],async()=>{throw new RejectedRequest();})).rejects.toThrow('rejected');
 expect(readPending(store,s)).toBeNull();
});

it('allows next request after a reload with matching pending and acknowledged receipt',async()=>{
 const {prepareNext}=await import('./client');const s=parsePortalSession(session);const lines=[{productId:9,quantity:2}];const requestId=crypto.randomUUID();const data=new Map<string,string>([[`vafri:supply:1:5:7`,JSON.stringify({requestId,lines})],[`vafri:supply:1:5:7:received`,JSON.stringify({version:1,identityId:5,assignmentId:7,requestId,lines:[{...lines[0],companyId:1}],createdAt:'2026-11-12',state:'sent',executable:false})]]);const store={getItem:(k:string)=>data.get(k)??null,setItem:(k:string,v:string)=>{data.set(k,v);},removeItem:(k:string)=>{data.delete(k);}};prepareNext(store,s);expect(data.size).toBe(0);
});
