import {it,expect,vi,afterEach} from 'vitest';
import {render,screen,fireEvent,waitFor,cleanup} from '@testing-library/react';
import {PreparationForm} from './PreparationForm';
import type {InboxItem} from './inbox';
afterEach(()=>{cleanup();localStorage.clear();vi.unstubAllGlobals();});
const scope={identityId:'5',companyId:'2',accessId:'grant:7'};
const item:InboxItem={requestId:'10000000-0000-4000-8000-000000000001',assignmentId:3,routeName:'Ruta',sellerName:'Seller',createdAt:'today',state:'received',lines:[{linkId:4,productId:9,productName:'Remache',quantity:3,companyId:2,physicalWarehouseId:1,physicalWarehouseName:'Bodega 1',warehouseId:7,uomId:1,uomName:'pieza'}]};
it('requires shortage reason and retries the same body with scoped headers after network loss',async()=>{
 let body='';let calls=0;
 const send=vi.fn(async(_url:string,init:RequestInit)=>{expect(init.headers).toMatchObject({'X-Vafri-CSRF':'csrf','X-Vafri-Access':'grant:7','X-Vafri-Company':'2','X-Vafri-Identity':'5'});if(!calls++){body=String(init.body);throw Error('network lost');}expect(init.body).toBe(body);const b=JSON.parse(body);return {ok:true,json:async()=>({identityId:5,companyId:2,portalAccessId:'grant:7',result:{...b,companyId:2,operatorId:5,state:'prepared',loadId:'load-1',createdAt:'now',lines:b.lines.map((l:object)=>({...l,requested:3,missing:1}))}})};});
 vi.stubGlobal('fetch',send);const done=vi.fn();render(<PreparationForm item={item} linkId={4} scope={scope} csrf="csrf" onDone={done}/>);
 fireEvent.change(screen.getByRole('spinbutton'),{target:{value:'2'}});fireEvent.click(screen.getByRole('button'));
 expect(await screen.findByRole('alert')).toBeTruthy();expect(send).not.toHaveBeenCalled();
 fireEvent.change(screen.getByRole('textbox'),{target:{value:'Faltante'}});fireEvent.click(screen.getByRole('button'));
 await waitFor(()=>expect(send).toHaveBeenCalledTimes(1));expect((screen.getByRole('spinbutton') as HTMLInputElement).disabled).toBe(true);
 await waitFor(()=>expect((screen.getByRole('button') as HTMLButtonElement).disabled).toBe(false));fireEvent.click(screen.getByRole('button'));
 await waitFor(()=>expect(done).toHaveBeenCalledTimes(1));expect(screen.getByRole('status').textContent).toContain('pendiente de aceptación');
});
it('recovers the durable body written by another tab instead of freezing a stale draft',async()=>{
 const {prepare}=await import('./preparation');
 render(<PreparationForm item={item} linkId={4} scope={scope} csrf="csrf" onDone={vi.fn()}/>);
 await expect(prepare(localStorage,scope,{assignmentId:3,requestId:item.requestId,linkId:4,lines:[{productId:9,quantity:2,reason:'Guardado en otra pestaña'}]},async()=>{throw Error('lost');})).rejects.toThrow();
 const send=vi.fn();vi.stubGlobal('fetch',send);fireEvent.click(screen.getByRole('button'));
 await waitFor(()=>expect((screen.getByRole('spinbutton') as HTMLInputElement).value).toBe('2'));
 expect((screen.getByRole('textbox') as HTMLInputElement).value).toBe('Guardado en otra pestaña');expect(send).not.toHaveBeenCalled();
});
