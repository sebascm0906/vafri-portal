import {afterEach,expect,test,vi} from 'vitest';
import {cleanup,render,screen,fireEvent,waitFor} from '@testing-library/react';
import {BillingConnected} from './BillingConnected';
import type {PortalSession} from '@/auth/portal-api';
const session={identityId:'1',csrfToken:'csrf',activeAccess:{id:'grant:1',companyId:'1',role:'accounting',available:true},expiresAt:'2099-01-01'} as PortalSession;
const scope={identityId:'1',accessId:'grant:1',companyId:'1'};
const response=(value:unknown,status=200)=>new Response(JSON.stringify(value),{status,headers:{'Content-Type':'application/json'}});
afterEach(()=>{cleanup();vi.unstubAllGlobals();});
test('unavailable provider is explicit and cannot create',async()=>{
 vi.stubGlobal('fetch',vi.fn().mockResolvedValue(response({code:'provider_unavailable'},503)));
 render(<BillingConnected session={session}/>);
 fireEvent.click(screen.getByRole('button',{name:'Consultar receptores'}));
 expect(await screen.findByRole('alert')).toHaveProperty('textContent',expect.stringContaining('conexión'));
 expect(screen.queryByRole('button',{name:'Crear borrador y reservar'})).toBeNull();
});
test('scope mismatch never displays private receiver list',async()=>{
 vi.stubGlobal('fetch',vi.fn().mockResolvedValue(response({scope:{...scope,companyId:'2'},recipients:[{id:'2',name:'Private receiver'}]})));
 render(<BillingConnected session={session}/>);fireEvent.click(screen.getByRole('button',{name:'Consultar receptores'}));
 await screen.findByRole('alert');expect(screen.queryByText('Private receiver')).toBeNull();
});
test('expired session clears data and offers login',async()=>{
 vi.stubGlobal('fetch',vi.fn().mockResolvedValue(response({code:'unauthenticated'},401)));
 render(<BillingConnected session={session}/>);fireEvent.click(screen.getByRole('button',{name:'Consultar receptores'}));
 expect(await screen.findByRole('link',{name:'Volver al acceso'})).toHaveProperty('href',expect.stringContaining('/'));
});
test('sends actual scoped draft command and preserves retry id on network loss',async()=>{
 const workspace={scope,receiverName:'Synthetic receiver',currency:'MXN',confirmed:1000,used:0,reserved:0,available:1000,quoteToken:'abc',invoices:[],lines:[{key:'delivery:1',name:'Product',unit:'Pieza',date:'2026-11-12',quantity:10,unitTotal:125}]};
 const fetcher=vi.fn().mockResolvedValueOnce(response({scope,recipients:[{id:'1',name:'Synthetic receiver'}]})).mockResolvedValueOnce(response(workspace)).mockRejectedValueOnce(new Error('connection lost')).mockResolvedValueOnce(response({invoiceId:42,state:'draft',amount:500})).mockResolvedValueOnce(response({...workspace,reserved:500,available:500,invoices:[{id:42,label:'Borrador 42',state:'draft',amount:500,reservation:'reserved'}]}));
 vi.stubGlobal('fetch',fetcher);render(<BillingConnected session={session}/>);
 fireEvent.click(screen.getByRole('button',{name:'Consultar receptores'}));
 const receiver=await screen.findByLabelText('RIF o comercializadora');fireEvent.change(receiver,{target:{value:'1'}});
 fireEvent.click(screen.getByRole('button',{name:'Consultar pendientes'}));
 fireEvent.change(await screen.findByLabelText('Cantidad de Product'),{target:{value:'4'}});
 fireEvent.click(screen.getByRole('button',{name:'Crear borrador y reservar'}));
 fireEvent.click(await screen.findByRole('button',{name:'Reintentar la misma operación'}));
 await waitFor(()=>expect(fetcher).toHaveBeenCalledTimes(5));
 const first=JSON.parse(fetcher.mock.calls[2][1].body);const retry=JSON.parse(fetcher.mock.calls[3][1].body);
 expect(first).toEqual(retry);expect(first.expectedScope).toEqual(scope);expect(first.lines).toEqual([{key:'delivery:1',quantity:4}]);
});
test('rounded unit estimate does not block a natively affordable draft',async()=>{
 const workspace={scope,receiverName:'Synthetic receiver',currency:'MXN',confirmed:0.14,used:0,reserved:0,available:0.14,quoteToken:'rounding',invoices:[],lines:[{key:'tiny',name:'Tiny product',unit:'Pieza',date:'2026-11-12',quantity:3,unitTotal:0.05}]};
 vi.stubGlobal('fetch',vi.fn().mockResolvedValueOnce(response({scope,recipients:[{id:'1',name:'Synthetic receiver'}]})).mockResolvedValueOnce(response(workspace)));
 render(<BillingConnected session={session}/>);fireEvent.click(screen.getByRole('button',{name:'Consultar receptores'}));
 fireEvent.change(await screen.findByLabelText('RIF o comercializadora'),{target:{value:'1'}});fireEvent.click(screen.getByRole('button',{name:'Consultar pendientes'}));
 fireEvent.change(await screen.findByLabelText('Cantidad de Tiny product'),{target:{value:'3'}});
 expect((screen.getByRole('button',{name:'Crear borrador y reservar'}) as HTMLButtonElement).disabled).toBe(false);
});
test('missing backend route reports pending connection without parsing HTML',async()=>{
 vi.stubGlobal('fetch',vi.fn().mockResolvedValue(new Response('<html>Not found</html>',{status:404})));
 render(<BillingConnected session={session}/>);fireEvent.click(screen.getByRole('button',{name:'Consultar receptores'}));
 expect(await screen.findByRole('alert')).toHaveProperty('textContent',expect.stringContaining('conexión'));
 expect(screen.queryByRole('button',{name:'Crear borrador y reservar'})).toBeNull();
});
test('publication mode makes no requests and disables all operations',()=>{
 const fetcher=vi.fn();vi.stubGlobal('fetch',fetcher);
 render(<BillingConnected session={session} enabled={false}/>);
 expect(screen.getByText(/Todavía no hay una conexión habilitada/)).toBeTruthy();
 for(const button of screen.getAllByRole('button'))expect(button.matches(':disabled')).toBe(true);
 expect(fetcher).not.toHaveBeenCalled();
});
