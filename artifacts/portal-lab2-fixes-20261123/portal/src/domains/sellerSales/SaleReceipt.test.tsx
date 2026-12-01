import React from 'react';
import {cleanup,fireEvent,render,screen,waitFor} from '@testing-library/react';
import {afterEach,expect,it,vi} from 'vitest';
import {PortalScopeContext} from '@/auth/PortalGuard';
import {SaleReceipt} from './SaleReceipt';
const id='11111111-1111-4111-8111-111111111111';
const scope={identityId:'e',accessId:'seller:9',companyId:'2'};
vi.mock('@/auth/portal-api',()=>({PortalApi:class{async restore(){return{identityId:'e',activeAccess:{id:'seller:9',companyId:'2'}};}}}));
afterEach(()=>{cleanup();vi.restoreAllMocks();vi.unstubAllGlobals();});
it('downloads a private PDF with GET only and does not confirm delivery',async()=>{
 const fetcher=vi.fn(async()=>new Response('%PDF-1.4 synthetic',{headers:{'Content-Type':'application/pdf','Content-Disposition':'inline; filename=FV-0007.pdf'}}));vi.stubGlobal('fetch',fetcher);
 const create=vi.fn(()=> 'blob:synthetic');Object.defineProperty(URL,'createObjectURL',{configurable:true,value:create});Object.defineProperty(URL,'revokeObjectURL',{configurable:true,value:vi.fn()});
 const click=vi.spyOn(HTMLAnchorElement.prototype,'click').mockImplementation(()=>{});
 render(<PortalScopeContext.Provider value={scope}><SaleReceipt operationId={id}/></PortalScopeContext.Provider>);
 fireEvent.click(screen.getByRole('button',{name:'Descargar comprobante'}));
 await waitFor(()=>expect(click).toHaveBeenCalledOnce());
 expect((click.mock.contexts[0] as HTMLAnchorElement).download).toBe('FV-0007.pdf');
 expect(fetcher).toHaveBeenCalledWith(`/portal/seller/sales/${id}/pdf`,expect.objectContaining({method:'GET',cache:'no-store',credentials:'same-origin'}));
 expect(screen.getByText(/no registra la entrega/i)).toBeTruthy();expect(create).toHaveBeenCalledOnce();
});
it.each([401,403,404])('shows error and allows retry for HTTP %s',async status=>{
 vi.stubGlobal('fetch',vi.fn(async()=>new Response('',{status})));
 render(<PortalScopeContext.Provider value={scope}><SaleReceipt operationId={id}/></PortalScopeContext.Provider>);
 fireEvent.click(screen.getByRole('button',{name:'Descargar comprobante'}));await screen.findByRole('alert');
 expect((screen.getByRole('button',{name:'Descargar comprobante'}) as HTMLButtonElement).disabled).toBe(false);
});
it('rejects HTML masquerading as successful download',async()=>{
 vi.stubGlobal('fetch',vi.fn(async()=>new Response('<html>login</html>',{headers:{'Content-Type':'text/html'}})));
 render(<PortalScopeContext.Provider value={scope}><SaleReceipt operationId={id}/></PortalScopeContext.Provider>);
 fireEvent.click(screen.getByRole('button',{name:'Descargar comprobante'}));await screen.findByRole('alert');
});
it('does not expose a download without a valid operation UUID',()=>{
 render(<PortalScopeContext.Provider value={scope}><SaleReceipt operationId="../other"/></PortalScopeContext.Provider>);
 expect(screen.queryByRole('button')).toBeNull();
});
it('discards a late PDF when the active scope changes',async()=>{
 let finish!:(r:Response)=>void;
 vi.stubGlobal('fetch',vi.fn(()=>new Promise<Response>(resolve=>{finish=resolve;})));
 const click=vi.spyOn(HTMLAnchorElement.prototype,'click').mockImplementation(()=>{});
 const view=render(<PortalScopeContext.Provider value={scope}><SaleReceipt operationId={id}/></PortalScopeContext.Provider>);
 fireEvent.click(screen.getByRole('button',{name:'Descargar comprobante'}));await waitFor(()=>expect(finish).toBeTruthy());
 view.rerender(<PortalScopeContext.Provider value={{...scope,identityId:'other'}}><SaleReceipt operationId={id}/></PortalScopeContext.Provider>);
 expect((screen.getByRole('button',{name:'Descargar comprobante'}) as HTMLButtonElement).disabled).toBe(false);
 finish(new Response('%PDF-1.4 synthetic',{headers:{'Content-Type':'application/pdf'}}));
 await waitFor(()=>expect(click).not.toHaveBeenCalled());
});
it('does not fetch PDF when session no longer matches scope',async()=>{
 const fetcher=vi.fn();vi.stubGlobal('fetch',fetcher);
 render(<PortalScopeContext.Provider value={{...scope,identityId:'other'}}><SaleReceipt operationId={id}/></PortalScopeContext.Provider>);
 fireEvent.click(screen.getByRole('button',{name:'Descargar comprobante'}));await screen.findByRole('alert');expect(fetcher).not.toHaveBeenCalled();
});
it('rechaza bytes inválidos con MIME PDF sin descargar',async()=>{
 vi.stubGlobal('fetch',vi.fn(async()=>new Response('not a PDF',{headers:{'Content-Type':'application/pdf'}})));
 const click=vi.spyOn(HTMLAnchorElement.prototype,'click').mockImplementation(()=>{});
 render(<PortalScopeContext.Provider value={scope}><SaleReceipt operationId={id}/></PortalScopeContext.Provider>);
 fireEvent.click(screen.getByRole('button',{name:'Descargar comprobante'}));await screen.findByRole('alert');expect(click).not.toHaveBeenCalled();
});
