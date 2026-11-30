import React from 'react';
import {afterEach,beforeEach,expect,it,vi} from 'vitest';
import {cleanup,fireEvent,render,screen,waitFor} from '@testing-library/react';
import {PortalApi,type PortalSession} from '@/auth/portal-api';
import {RecordForm} from './RecordForm';
import {readPending,savePending} from './pending';
const scope={identityId:'3',accessId:'management:all',companyId:'1'};
const warehouses=[{id:'1',label:'Bodega Central'}];
const product={id:'5',sku:'TEST',name:'Producto sintético',uom:'Piezas',uomRounding:1,standardPrice:10};
const access={id:scope.accessId,role:'management' as const,companyId:'1',companyName:'VAFRI',label:'Gerencia',href:'/gerencia',available:true};
const session:PortalSession={identityId:'3',name:'Gerente',identityKind:'employee',expiresAt:'2099-01-01T00:00:00Z',csrfToken:'synthetic-csrf',accesses:[access],activeAccess:access};
const command={requestId:'12345678-1234-4234-8234-123456789abc',action:'entry',warehouseId:'1',productId:'5',quantity:2,reason:'',unitCost:10,supplier:'Proveedor sintético',reference:'FAC-TEST',expectedScope:scope};
const body=JSON.stringify(command);
let storage:Map<string,string>;
beforeEach(()=>{
 storage=new Map();vi.stubGlobal('localStorage',{getItem:(k:string)=>storage.get(k)??null,setItem:(k:string,v:string)=>storage.set(k,v),removeItem:(k:string)=>storage.delete(k)});
 vi.stubGlobal('navigator',{locks:{request:async(_key:string,run:()=>Promise<unknown>)=>run()}});
 vi.spyOn(PortalApi.prototype,'restore').mockResolvedValue(session);
});
afterEach(()=>{cleanup();vi.unstubAllGlobals();vi.restoreAllMocks();});
const view=(props={})=><RecordForm scope={scope} canRecord currency="MXN" warehouses={warehouses} onDone={vi.fn()} {...props}/>;
const json=(value:unknown,status=200)=>new Response(JSON.stringify(value),{status});
function receipt(payload:string){const c=JSON.parse(payload);return {record:{...c,companyId:c.expectedScope.companyId,companyName:'VAFRI',productName:product.name,uom:'Piezas',actorName:'Gerente',role:'management',createdAt:'2026-11-30 12:00:00',picking:'IN/1',moveIds:['8']}};}
async function fillEntry(){
 fireEvent.click(await screen.findByRole('button',{name:'Registrar entrada'}));
 fireEvent.change(screen.getByLabelText('Buscar producto'),{target:{value:'Producto'}});fireEvent.click(screen.getByRole('button',{name:'Buscar'}));
 fireEvent.click(await screen.findByRole('button',{name:/Producto sintético/}));
 fireEvent.change(screen.getByLabelText(/Cantidad/),{target:{value:'2'}});
 fireEvent.change(screen.getByLabelText('Proveedor'),{target:{value:'Proveedor sintético'}});
 fireEvent.change(screen.getByLabelText('Factura o remisión'),{target:{value:'FAC-TEST'}});
}
it('does not offer capture without server capability or authorized bodegas',async()=>{
 const ui=render(view({canRecord:false}));await waitFor(()=>expect(screen.queryByText('Consultando registro pendiente…')).toBeNull());expect(screen.queryByRole('button',{name:'Registrar entrada'})).toBeNull();
 ui.rerender(view({warehouses:[]}));expect(screen.queryByRole('button',{name:'Registrar ajuste'})).toBeNull();
});
it('persists before POST and recovers the same body after unmount and reopening',async()=>{
 const posted:string[]=[];let success=false;const done=vi.fn();
 vi.stubGlobal('fetch',vi.fn(async(path:string,init?:RequestInit)=>{
  if(path.includes('/products'))return json({scope,products:[product]});
  const payload=String(init?.body);expect(readPending(scope)).toBe(payload);posted.push(payload);
  if(!success)throw Error('lost response');return json(receipt(payload));
 }));
 const ui=render(view({onDone:done,scope:{...scope,companies:[{id:'1',name:'VAFRI'}]}}));await fillEntry();fireEvent.click(screen.getByRole('button',{name:'Confirmar entrada'}));
 await screen.findByRole('button',{name:'Reintentar el mismo registro'});expect(readPending(scope)).toBe(posted[0]);ui.unmount();
 success=true;render(view({onDone:done,scope:{...scope,companies:[{id:'1',name:'VAFRI'}]}}));fireEvent.click(await screen.findByRole('button',{name:'Reintentar el mismo registro'}));
 await waitFor(()=>expect(done).toHaveBeenCalledTimes(1));expect(posted).toHaveLength(2);expect(posted[0]).toBe(posted[1]);expect(readPending(scope)).toBeNull();
});
it.each([401,403,409,422])('keeps pending on generic HTTP %s without creating a new UUID',async status=>{
 savePending(scope,body);const fetcher=vi.fn().mockResolvedValue(json({code:'idempotency_conflict'},status));vi.stubGlobal('fetch',fetcher);
 render(view());fireEvent.click(await screen.findByRole('button',{name:'Reintentar el mismo registro'}));
 await screen.findByRole('alert');expect(readPending(scope)).toBe(body);expect(fetcher).toHaveBeenCalledTimes(1);expect(fetcher.mock.calls[0][1].body).toBe(body);
});
it('does not reveal or send another identity pending record',async()=>{
 savePending(scope,body);const fetcher=vi.fn();vi.stubGlobal('fetch',fetcher);
 render(view({scope:{...scope,identityId:'4'}}));await screen.findByRole('button',{name:'Registrar entrada'});
 expect(screen.queryByRole('button',{name:'Reintentar el mismo registro'})).toBeNull();expect(fetcher).not.toHaveBeenCalled();expect(readPending(scope)).toBe(body);
});
it('fails closed when pending storage is corrupt',async()=>{
 savePending(scope,body);storage.set([...storage.keys()][0],'{broken');render(view());await screen.findByRole('alert');
 expect(screen.queryByRole('button',{name:'Registrar entrada'})).toBeNull();expect(storage.values().next().value).toBe('{broken');
});
it('retains pending when a successful response arrives after leaving the scope',async()=>{
 savePending(scope,body);let finish:(r:Response)=>void=()=>{};vi.stubGlobal('fetch',vi.fn(()=>new Promise<Response>(resolve=>{finish=resolve;})));const done=vi.fn();
 const ui=render(view({onDone:done}));fireEvent.click(await screen.findByRole('button',{name:'Reintentar el mismo registro'}));
 await waitFor(()=>expect(fetch).toHaveBeenCalledTimes(1));ui.unmount();finish(json(receipt(body)));
 await new Promise(resolve=>setTimeout(resolve,20));expect(done).not.toHaveBeenCalled();expect(readPending(scope)).toBe(body);
});
it('does not send after waiting for a lock and leaving the scope',async()=>{
 savePending(scope,body);let unlock:()=>void=()=>{};const gate=new Promise<void>(resolve=>{unlock=resolve;});
 vi.stubGlobal('navigator',{locks:{request:async(_key:string,run:()=>Promise<unknown>)=>{await gate;return run();}}});
 const fetcher=vi.fn();vi.stubGlobal('fetch',fetcher);const ui=render(view());
 fireEvent.click(await screen.findByRole('button',{name:'Reintentar el mismo registro'}));ui.unmount();unlock();
 await new Promise(resolve=>setTimeout(resolve,20));expect(fetcher).not.toHaveBeenCalled();expect(PortalApi.prototype.restore).not.toHaveBeenCalled();expect(readPending(scope)).toBe(body);
});
it('does not create a command if capability is withdrawn during session restore',async()=>{
 let finish:(s:PortalSession)=>void=()=>{};vi.mocked(PortalApi.prototype.restore).mockImplementationOnce(()=>new Promise(resolve=>{finish=resolve;}));
 const fetcher=vi.fn().mockResolvedValue(json({scope,products:[product]}));vi.stubGlobal('fetch',fetcher);
 const ui=render(view());await fillEntry();fireEvent.click(screen.getByRole('button',{name:'Confirmar entrada'}));
 await waitFor(()=>expect(PortalApi.prototype.restore).toHaveBeenCalledTimes(1));ui.rerender(view({canRecord:false}));finish(session);
 await new Promise(resolve=>setTimeout(resolve,20));expect(readPending(scope)).toBeNull();expect(fetcher).toHaveBeenCalledTimes(1);expect(screen.queryByRole('button',{name:'Confirmar entrada'})).toBeNull();
});
it('treats inherited message keys as unknown and retains the pending command',async()=>{
 savePending(scope,body);vi.stubGlobal('fetch',vi.fn().mockResolvedValue(json({code:'constructor'},422)));
 render(view());fireEvent.click(await screen.findByRole('button',{name:'Reintentar el mismo registro'}));
 expect((await screen.findByRole('alert')).textContent).toContain('No se confirmó');expect(readPending(scope)).toBe(body);
});
it('labels entry cost using the workspace currency',async()=>{
 render(view({currency:'USD'}));fireEvent.click(await screen.findByRole('button',{name:'Registrar entrada'}));
 expect(screen.getByLabelText('Costo unitario (USD, sin IVA)')).toBeTruthy();
});

it('releases only a correlated durable rejection and permits a corrected capture',async()=>{
 savePending(scope,body);const done=vi.fn();vi.stubGlobal('fetch',vi.fn().mockResolvedValue(json({status:'rejected',code:'adjustment_blocked',requestId:command.requestId,expectedScope:scope},409)));
 render(view({onDone:done}));fireEvent.click(await screen.findByRole('button',{name:'Reintentar el mismo registro'}));
 await screen.findByRole('button',{name:'Registrar entrada'});expect(readPending(scope)).toBeNull();expect(done).not.toHaveBeenCalled();expect(screen.getByRole('alert').textContent).toContain('No alcanza');
});
