import {afterEach, describe, expect, it, vi} from 'vitest';
import {sendCommand, validProducts} from './commands';
const scope={identityId:'2',accessId:'manager:3',companyId:'3'};
const command={requestId:'12345678-1234-4234-8234-123456789abc',action:'entry',warehouseId:'4',productId:'5',quantity:2,reason:'Recepción',unitCost:3,supplier:'Proveedor',reference:'F1',expectedScope:scope};
const payload=JSON.stringify(command);
const record={...command,companyId:'3',companyName:'Empresa',productName:'Producto',uom:'Piezas',actorName:'Gerente',role:'management',createdAt:'2026-11-30 12:00:00',picking:'IN/1',moveIds:['8']};
const product={id:'5',sku:'P1',name:'Producto',uom:'Piezas',uomRounding:0.01,standardPrice:3};
function response(body:unknown,status=200){const fetcher=vi.fn().mockImplementation(async()=>new Response(JSON.stringify(body),{status}));vi.stubGlobal('fetch',fetcher);return fetcher;}
afterEach(()=>{vi.unstubAllGlobals();vi.useRealTimers();});
describe('durable command transport',()=>{
 it('sends the exact durable body and scope headers and validates repeated receipt',async()=>{
  const fetcher=response({record});const removeItem=vi.fn();vi.stubGlobal('localStorage',{removeItem});
  expect(await sendCommand(scope,payload,'csrf')).toEqual({status:'confirmed',record});
  expect(await sendCommand(scope,payload,'csrf')).toEqual({status:'confirmed',record});
  expect(fetcher).toHaveBeenCalledWith('/portal/warehouse-movements/commands',expect.objectContaining({method:'POST',body:payload,credentials:'same-origin',cache:'no-store',headers:{'Content-Type':'application/json','X-Vafri-CSRF':'csrf','X-Vafri-Identity':'2','X-Vafri-Access':'manager:3','X-Vafri-Company':'3'}}));
  expect(removeItem).not.toHaveBeenCalled();
 });
 it.each(['requestId','companyId','action','warehouseId','productId','quantity','reason','unitCost','supplier','reference','moveIds','createdAt'])('keeps mismatched or malformed %s unknown',async key=>{
  response({record:{...record,[key]:key==='quantity'||key==='unitCost'?999:key==='moveIds'?['0']:'wrong'}});
  expect(await sendCommand(scope,payload,'csrf')).toEqual({status:'unknown',code:'invalid_response'});
 });
 it.each([401,403,409,422,500])('HTTP %s never proves nonexecution',async status=>{
  response({code:'idempotency_conflict'},status);
  expect(await sendCommand(scope,payload,'csrf')).toEqual({status:'unknown',code:'idempotency_conflict'});
 });
 it('sanitizes arbitrary server text',async()=>{response({code:'<secret message>'},422);expect(await sendCommand(scope,payload,'csrf')).toEqual({status:'unknown',code:'request_unknown'});});
 it('requires matching embedded scope before POST',async()=>{
  const fetcher=response({record});
  for(const invalid of [{...command,expectedScope:undefined},{...command,expectedScope:{...scope,identityId:'9'}}])expect(await sendCommand(scope,JSON.stringify(invalid),'csrf')).toEqual({status:'unknown',code:'invalid_pending'});
  expect(fetcher).not.toHaveBeenCalled();
 });
 it('timeouts abort without retry or clearing storage',async()=>{
  vi.useFakeTimers();const fetcher=vi.fn((_url,init)=>new Promise((_resolve,reject)=>init.signal.addEventListener('abort',()=>reject(new Error('aborted')))));vi.stubGlobal('fetch',fetcher);
  const result=sendCommand(scope,payload,'csrf');await vi.advanceTimersByTimeAsync(30000);
  expect(await result).toEqual({status:'unknown',code:'request_unknown'});expect(fetcher).toHaveBeenCalledTimes(1);
 });
 it('accepts adjustment receipt with nullable entry cost',async()=>{
  const adjustment={requestId:command.requestId,action:'adjustment',warehouseId:'4',productId:'5',quantity:-2,reason:'Conteo',expectedScope:scope};
  const adjusted={...record,...adjustment,unitCost:null,supplier:'',reference:'',picking:''};response({record:adjusted});
  expect(await sendCommand(scope,JSON.stringify(adjustment),'csrf')).toEqual({status:'confirmed',record:adjusted});
 });
});
describe('scoped product search',()=>{
 it('accepts exact backend products and empty results',()=>{expect(validProducts({scope,products:[product]},scope)).toEqual([product]);expect(validProducts({scope,products:[]},scope)).toEqual([]);});
 it.each([{...product,id:'0'},{...product,uomRounding:0},{...product,standardPrice:-1},{...product,standardPrice:Infinity},{...product,name:null},{...product,uom:''}])('rejects malformed product',p=>{expect(validProducts({scope,products:[p]},scope)).toBeNull();});
 it('rejects other identities/access/companies and additional scope fields',()=>{for(const field of ['identityId','accessId','companyId','extra'])expect(validProducts({scope:{...scope,[field]:'other'},products:[product]},scope)).toBeNull();});
});

it('accepts only the durable correlated adjustment rejection',async()=>{
 const terminal={status:'rejected',code:'adjustment_blocked',requestId:command.requestId,expectedScope:scope};
 response(terminal,409);expect(await sendCommand(scope,payload,'csrf')).toEqual({status:'rejected',code:'adjustment_blocked'});
 for(const change of [{requestId:'other'},{expectedScope:{...scope,companyId:'4'}},{status:'unknown'},{code:'idempotency_conflict'}]){
  response({...terminal,...change},409);expect((await sendCommand(scope,payload,'csrf')).status).toBe('unknown');
 }
 response(terminal,500);expect((await sendCommand(scope,payload,'csrf')).status).toBe('unknown');
});
