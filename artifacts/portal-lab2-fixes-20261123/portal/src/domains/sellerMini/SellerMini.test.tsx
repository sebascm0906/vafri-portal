import React from 'react';
import {afterEach,it,expect,vi} from 'vitest';
import {render,screen,fireEvent,waitFor,cleanup,act} from '@testing-library/react';
import {SellerMini} from './SellerMini';
import {sellerSession,inventoryFixture} from './fixtures';
const state=vi.hoisted(()=>({session:null as unknown,loading:false,error:''}));
vi.mock('@/auth/use-portal-session',()=>({usePortalSession:()=>state}));
afterEach(()=>{cleanup();vi.useRealTimers();vi.unstubAllGlobals();state.session=null;});
const reply=(body=inventoryFixture())=>({ok:true,status:200,json:async()=>body});
it('shows true stock and read-only quantities, never a preparation action',async()=>{state.session=sellerSession();const f=vi.fn(async()=>reply());vi.stubGlobal('fetch',f);render(<SellerMini/>);await screen.findByText('Producto sintético');expect(screen.getByRole('heading',{name:'Mi minialmacén'})).toBeTruthy();for(const label of ['Física','Reservada','Disponible'])expect(screen.getByRole('columnheader',{name:label})).toBeTruthy();expect(screen.queryByRole('button',{name:/preparar|aceptar|enviar/i})).toBeNull();expect(screen.queryByRole('combobox')).toBeNull();});
it('does not fetch without authorized supply session',()=>{const f=vi.fn();vi.stubGlobal('fetch',f);render(<SellerMini/>);expect(f).not.toHaveBeenCalled();expect(screen.getByRole('link',{name:'Ir al acceso único'})).toBeTruthy();});
it('shows unavailable access without inventory request',()=>{state.session=sellerSession();(state.session as ReturnType<typeof sellerSession>).activeAccess!.available=false;const f=vi.fn();vi.stubGlobal('fetch',f);render(<SellerMini/>);expect(f).not.toHaveBeenCalled();});
it('searches explicitly and clears previous rows while loading',async()=>{state.session=sellerSession();let resolve!:(v:unknown)=>void;const f=vi.fn().mockResolvedValueOnce(reply()).mockImplementationOnce(()=>new Promise(r=>{resolve=r;}));vi.stubGlobal('fetch',f);render(<SellerMini/>);await screen.findByText('Producto sintético');fireEvent.change(screen.getByLabelText('Buscar producto'),{target:{value:'SIN RESULTADOS'}});fireEvent.click(screen.getByRole('button',{name:'Buscar'}));await waitFor(()=>expect(f).toHaveBeenCalledTimes(2));expect(screen.queryByText('Producto sintético')).toBeNull();const empty=inventoryFixture();empty.rows=[];empty.inventoryState='empty';resolve(reply(empty));await screen.findByText('No hay productos que coincidan con la búsqueda.');expect(f.mock.calls[1][0]).toContain('q=SIN+RESULTADOS');});
it('distinguishes absent location configuration from no stock',async()=>{state.session=sellerSession();const b=inventoryFixture();b.rows=[];b.links=[];b.companies.forEach(c=>c.configured=false);b.configurationStatus='pending';b.inventoryState='pending';vi.stubGlobal('fetch',vi.fn(async()=>reply(b)));render(<SellerMini/>);await screen.findByText(/Las ubicaciones de tu minialmacén aún no están configuradas/);expect(screen.queryByText(/Sin existencias registradas/)).toBeNull();});
it('clears rows on revoked access and does not offer retry',async()=>{state.session=sellerSession();vi.stubGlobal('fetch',vi.fn().mockResolvedValueOnce(reply()).mockResolvedValueOnce({ok:false,status:403}));render(<SellerMini/>);await screen.findByText('Producto sintético');fireEvent.click(screen.getByRole('button',{name:'Actualizar'}));await screen.findByRole('alert');expect(screen.queryByText('Producto sintético')).toBeNull();expect(screen.queryByRole('button',{name:'Reintentar'})).toBeNull();});
it('ignores a late response from the previous identity',async()=>{state.session=sellerSession();let resolve!:(v:unknown)=>void;vi.stubGlobal('fetch',vi.fn(()=>new Promise(r=>{resolve=r;})));const v=render(<SellerMini/>);state.session=null;v.rerender(<SellerMini/>);resolve(reply());await waitFor(()=>expect(screen.getByRole('link',{name:'Ir al acceso único'})).toBeTruthy());expect(screen.queryByText('Producto sintético')).toBeNull();});
it('paginates by quant cursor and returns to the first page without duplicates',async()=>{
 state.session=sellerSession();const first=inventoryFixture();Object.assign(first,{nextCursor:30});const second=inventoryFixture();second.rows[0].quantId=31;second.rows[0].name='Segundo producto';
 const f=vi.fn().mockResolvedValueOnce(reply(first)).mockResolvedValueOnce(reply(second)).mockResolvedValueOnce(reply(first));vi.stubGlobal('fetch',f);render(<SellerMini/>);
 await screen.findByText('Producto sintético');fireEvent.click(screen.getByRole('button',{name:'Siguiente'}));await screen.findByText('Segundo producto');expect(screen.queryByText('Producto sintético')).toBeNull();expect(f.mock.calls[1][0]).toContain('after=30');
 fireEvent.click(screen.getByRole('button',{name:'Anterior'}));await screen.findByText('Producto sintético');expect(screen.queryByText('Segundo producto')).toBeNull();expect(f.mock.calls[2][0]).toContain('after=0');
});
it('does not retain old rows on a server failure and allows an explicit retry',async()=>{
 state.session=sellerSession();vi.stubGlobal('fetch',vi.fn().mockResolvedValueOnce(reply()).mockResolvedValueOnce({ok:false,status:503}).mockResolvedValueOnce(reply()));render(<SellerMini/>);
 await screen.findByText('Producto sintético');fireEvent.click(screen.getByRole('button',{name:'Actualizar'}));await screen.findByRole('alert');expect(screen.queryByText('Producto sintético')).toBeNull();fireEvent.click(screen.getByRole('button',{name:'Reintentar'}));await screen.findByText('Producto sintético');
});
it('rejects another route after the initial authenticated response',async()=>{
 state.session=sellerSession();const other=inventoryFixture();other.route.id=88;other.rows[0].name='Otra ruta';vi.stubGlobal('fetch',vi.fn().mockResolvedValueOnce(reply()).mockResolvedValueOnce(reply(other)));render(<SellerMini/>);await screen.findByText('Producto sintético');fireEvent.click(screen.getByRole('button',{name:'Actualizar'}));await screen.findByRole('alert');expect(screen.queryByText('Otra ruta')).toBeNull();expect(screen.queryByText('Producto sintético')).toBeNull();
});
it('removes displayed stock immediately when the captured session expires',async()=>{
 vi.useFakeTimers();const s=sellerSession();s.expiresAt=new Date(Date.now()+1000).toISOString();state.session=s;vi.stubGlobal('fetch',vi.fn(async()=>reply()));render(<SellerMini/>);
 await act(async()=>{await vi.advanceTimersByTimeAsync(0);});expect(screen.getByText('Producto sintético')).toBeTruthy();
 await act(async()=>{await vi.advanceTimersByTimeAsync(1001);});expect(screen.queryByText('Producto sintético')).toBeNull();expect(screen.getByRole('alert').textContent).toContain('venció');
});
it('offers the next page when the server filters out every row in the first page',async()=>{state.session=sellerSession();const gap=inventoryFixture();gap.rows=[];gap.inventoryState='empty';Object.assign(gap,{nextCursor:60});const later=inventoryFixture();later.rows[0].quantId=61;const f=vi.fn().mockResolvedValueOnce(reply(gap)).mockResolvedValueOnce(reply(later));vi.stubGlobal('fetch',f);render(<SellerMini/>);await screen.findByText('No hay productos visibles en esta página. Continúa a la siguiente.');fireEvent.click(screen.getByRole('button',{name:'Siguiente'}));await screen.findByText('Producto sintético');expect(f.mock.calls[1][0]).toContain('after=60');});
vi.mock('../miniMovements/MiniMovements',()=>({MiniMovements:({scope,routeId}:{scope:{identityId:string;accessId:string;role:string};routeId?:string})=><div data-testid="movement-scope">{JSON.stringify({scope,routeId})}</div>}));
it('opens authorized route movements from seller minialmacen without changing access',async()=>{
 state.session=sellerSession();vi.stubGlobal('fetch',vi.fn(async()=>reply()));render(<SellerMini/>);await screen.findByText('Producto sintético');
 fireEvent.click(screen.getByRole('button',{name:'Ver movimientos'}));
 const value=JSON.parse(screen.getByTestId('movement-scope').textContent!);expect(value.scope).toMatchObject({identityId:sellerSession().identityId,accessId:sellerSession().activeAccess!.id,role:'supply'});expect(value.routeId).toBe(String(inventoryFixture().route.id));
 fireEvent.click(screen.getByRole('button',{name:'Volver a existencias'}));expect(screen.getByText('Producto sintético')).toBeTruthy();
});
it('repeats the navigation links only outside the portal shell (owner 11/12: the navbar already has them)',async()=>{
 const {InShell}=await import('@/ui/shell-context');
 state.session=sellerSession();vi.stubGlobal('fetch',vi.fn(async()=>reply()));
 render(<SellerMini/>);await screen.findByText('Producto sintético');
 expect(screen.getByRole('link',{name:'Cambiar acceso'})).toBeTruthy();
 cleanup();vi.stubGlobal('fetch',vi.fn(async()=>reply()));
 render(<InShell.Provider value={true}><SellerMini/></InShell.Provider>);await screen.findByText('Producto sintético');
 expect(screen.queryByRole('link',{name:'Cambiar acceso'})).toBeNull();
 expect(screen.queryByRole('link',{name:/Solicitudes de mercancía/})).toBeNull();
 expect(screen.getByRole('heading',{name:'Mi minialmacén'})).toBeTruthy();
});
it('no muestra al vendedor las empresas de su recorrido ni la empresa propietaria',async()=>{state.session=sellerSession();vi.stubGlobal('fetch',vi.fn(async()=>reply()));render(<SellerMini/>);await screen.findByText('Producto sintético');
 expect(screen.queryByText(/MEF sintética|Otra sintética/)).toBeNull();expect(screen.queryByLabelText('Empresas de tu recorrido')).toBeNull();expect(screen.queryByText(/propietari/i)).toBeNull();});
