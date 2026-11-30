import {afterEach,beforeEach,describe,expect,it,vi} from 'vitest';
import {readPending,savePending,clearPending,withCommandLock,validateCommand} from './pending';
const scope={identityId:'1',accessId:'warehouse:1',companyId:'3'};
const command={requestId:'12345678-1234-4234-8234-123456789abc',action:'entry',warehouseId:'1',productId:'2',quantity:1,reason:'',unitCost:0,supplier:'Proveedor',reference:'F-1',expectedScope:scope};
const body=()=>JSON.stringify(command);
const key=(s=scope)=>'vafri.warehouse.pending:'+JSON.stringify([s.identityId,s.accessId,s.companyId]);
function installLocks(){
 const tails=new Map<string,Promise<unknown>>();
 vi.stubGlobal('navigator',{locks:{request:vi.fn((name:string,run:()=>Promise<unknown>)=>{
  const next=(tails.get(name)??Promise.resolve()).then(run);tails.set(name,next.catch(()=>{}));return next;
 })}});
}
beforeEach(()=>{localStorage.clear();installLocks();});
afterEach(()=>{vi.restoreAllMocks();vi.unstubAllGlobals();});
describe('durable warehouse command',()=>{
 it('accepts presentation metadata on caller scope while keeping embedded scope strict',()=>{const caller={...scope,companies:[{id:'3',name:'Empresa'}]};expect(validateCommand(body(),caller)).toEqual(command);expect(()=>validateCommand(JSON.stringify({...command,expectedScope:caller}),caller)).toThrow();});
 it('restores the exact command on fresh reads after restart',()=>{savePending(scope,body());expect(readPending(scope)).toBe(body());expect(validateCommand(readPending(scope)!,scope)).toEqual(command);});
 it.each(['identityId','accessId','companyId'] as const)('isolates %s',field=>{savePending(scope,body());const other={...scope,[field]:'other'};expect(readPending(other)).toBeNull();expect(()=>savePending(other,body())).toThrow();expect(readPending(scope)).toBe(body());});
 it('refuses replacement, but permits identical recovery and compare-and-swap clear',()=>{savePending(scope,body());savePending(scope,body());const different=JSON.stringify({...command,quantity:2});expect(()=>savePending(scope,different)).toThrow();clearPending(scope,different);expect(readPending(scope)).toBe(body());clearPending(scope,body());expect(readPending(scope)).toBeNull();});
 it.each(['{','null','[]',JSON.stringify({...command,token:'secret'}),JSON.stringify({...command,requestId:command.requestId.toUpperCase()}),JSON.stringify({...command,requestId:'12345678-1234-1234-8234-123456789abc'}),JSON.stringify({...command,expectedScope:{...scope,token:'secret'}})])('rejects malformed durable body %s',payload=>{localStorage.setItem(key(),payload);expect(()=>readPending(scope)).toThrow();expect(()=>savePending(scope,body())).toThrow();expect(localStorage.getItem(key())).toBe(payload);});
 it('rejects wrong embedded scope even in the correct storage key',()=>{localStorage.setItem(key(),JSON.stringify({...command,expectedScope:{...scope,companyId:'4'}}));expect(()=>readPending(scope)).toThrow();});
 it.each([{quantity:0},{quantity:-1},{quantity:1e9},{quantity:null},{unitCost:-1},{unitCost:1e9},{warehouseId:'0'},{productId:'1234567890123'},{warehouseId:'١'},{supplier:' '},{reference:'x'.repeat(121)},{reason:'x'.repeat(1001)}])('rejects invalid entry %j',change=>{expect(()=>validateCommand(JSON.stringify({...command,...change}))).toThrow();});
 it('accepts bounded decimals, zero cost and adjustment negative quantity',()=>{expect(validateCommand(body())).toEqual(command);const {unitCost,supplier,reference,...base}=command;void unitCost;void supplier;void reference;const adjustment={...base,action:'adjustment',quantity:-0.5,reason:'Conteo'};expect(validateCommand(JSON.stringify(adjustment))).toEqual(adjustment);expect(()=>validateCommand(JSON.stringify({...adjustment,reason:' '}))).toThrow();expect(()=>validateCommand(JSON.stringify({...adjustment,unitCost:1}))).toThrow();});
 it.each(['getItem','setItem'] as const)('blocks sending when storage %s fails',async method=>{vi.spyOn(Storage.prototype,method).mockImplementation(()=>{throw new Error('blocked');});const send=vi.fn();await expect(withCommandLock(scope,async()=>{savePending(scope,body());send();})).rejects.toThrow();expect(send).not.toHaveBeenCalled();});
 it('retains request when removal fails',()=>{savePending(scope,body());vi.spyOn(Storage.prototype,'removeItem').mockImplementation(()=>{throw new Error('blocked');});expect(()=>clearPending(scope,body())).toThrow();expect(readPending(scope)).toBe(body());});
 it('rejects untrimmed text and missing expected scope',()=>{for(const change of [{supplier:' x'},{reference:'x '},{reason:' x '},{expectedScope:undefined}])expect(()=>validateCommand(JSON.stringify({...command,...change}))).toThrow();});
 it('blocks when storage is absent',()=>{vi.stubGlobal('localStorage',undefined);expect(()=>readPending(scope)).toThrow();expect(()=>savePending(scope,body())).toThrow();});
 it('verifies durable persistence before sending',()=>{vi.spyOn(Storage.prototype,'setItem').mockImplementation(()=>{});expect(()=>savePending(scope,body())).toThrow();});
 it('blocks mutation without cross-tab locks',async()=>{vi.stubGlobal('navigator',{});const send=vi.fn();await expect(withCommandLock(scope,send)).rejects.toThrow();expect(send).not.toHaveBeenCalled();});
 it('serializes competing tabs and protects the pending request',async()=>{const events:string[]=[];let release!:()=>void;const gate=new Promise<void>(r=>{release=r;});const first=withCommandLock(scope,async()=>{savePending(scope,body());events.push('first');await gate;events.push('timeout');});const second=withCommandLock(scope,async()=>{events.push('second');savePending(scope,JSON.stringify({...command,quantity:2}));});await Promise.resolve();expect(events).toEqual(['first']);release();await first;await expect(second).rejects.toThrow();expect(events).toEqual(['first','timeout','second']);expect(readPending(scope)).toBe(body());});
});
