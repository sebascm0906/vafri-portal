import {afterEach,expect,it,vi} from 'vitest';
import {cleanup,fireEvent,render,screen,waitFor} from '@testing-library/react';
import {PortalScopeContext} from '@/auth/PortalGuard';
import {PortalWorkspaceContext} from '@/auth/portal-workspace-context';
import type {PortalSession} from '@/auth/portal-api';
import {MiniWarehouses} from './MiniWarehouses';
import {base,row,scope,warehouse} from './fixtures';
const response=(data:unknown)=>({ok:true,status:200,json:async()=>data});
const view=(value=scope)=><PortalScopeContext.Provider value={value}><MiniWarehouses/></PortalScopeContext.Provider>;
afterEach(()=>{cleanup();vi.unstubAllGlobals();});
it('shows one route card, distinct owners, and no mutation controls',async()=>{
 const fetcher=vi.fn().mockResolvedValueOnce(response(base)).mockResolvedValueOnce(response({...base,selectedWarehouseId:warehouse.id,inventoryState:'available',rows:[row,{...row,quantId:'6',companyId:'2',companyName:'MEF'}]}));vi.stubGlobal('fetch',fetcher);render(view());
 expect(await screen.findAllByRole('heading',{name:'Mini almacén Centro'})).toHaveLength(1);
 fireEvent.click(screen.getByRole('button',{name:'Consultar Mini almacén Centro'}));
 expect(await screen.findByRole('columnheader',{name:'Empresa propietaria'})).toBeTruthy();
 expect(screen.getAllByText('VAFRI').length).toBeGreaterThan(0);expect(screen.getAllByText('MEF').length).toBeGreaterThan(0);
 expect(screen.queryByRole('button',{name:/Ajustar|Aceptar carga|Transferir/})).toBeNull();
 expect(fetcher.mock.calls[1][0]).toBe('/portal/mini-warehouses?warehouseId=route-1&offset=0');
 expect(fetcher.mock.calls[1][1]).toMatchObject({credentials:'same-origin',cache:'no-store'});
});
it('distinguishes no route access, pending configuration and configured empty stock',async()=>{
 vi.stubGlobal('fetch',vi.fn().mockResolvedValueOnce(response({...base,warehouses:[],authorizedCompanies:[]})));const first=render(view());await screen.findByText('No tienes mini almacenes de ruta asignados.');first.unmount();
 vi.stubGlobal('fetch',vi.fn().mockResolvedValue(response({...base,warehouses:[{...warehouse,configured:false,configurationStatus:'pending',configuredCompanyCount:0}]})));const second=render(view());await screen.findByText('Pendiente de configuración');expect(screen.getByRole('button',{name:'Consultar Mini almacén Centro'}).hasAttribute('disabled')).toBe(true);second.unmount();
 vi.stubGlobal('fetch',vi.fn().mockResolvedValueOnce(response(base)).mockResolvedValueOnce(response({...base,selectedWarehouseId:warehouse.id,inventoryState:'empty'})));render(view());fireEvent.click(await screen.findByRole('button',{name:'Consultar Mini almacén Centro'}));await screen.findByText('Sin existencias registradas en las ubicaciones configuradas de esta ruta.');
});
it('searches on the server and keeps quantities separated without aggregate totals',async()=>{
 const fetcher=vi.fn(async(url:string)=>{const u=new URL(url,'http://test');return response({...base,selectedWarehouseId:u.searchParams.get('warehouseId'),inventoryState:u.searchParams.has('warehouseId')?'available':'not_selected',rows:u.searchParams.has('warehouseId')?[row]:[],nextOffset:u.searchParams.has('warehouseId')&&!u.searchParams.has('q')?50:null});});vi.stubGlobal('fetch',fetcher);render(view());fireEvent.click(await screen.findByRole('button',{name:'Consultar Mini almacén Centro'}));await screen.findByText('Pasta 11004');
 fireEvent.change(screen.getByLabelText('Buscar producto'),{target:{value:'11004'}});fireEvent.click(screen.getByRole('button',{name:'Buscar'}));await waitFor(()=>expect(fetcher).toHaveBeenLastCalledWith('/portal/mini-warehouses?warehouseId=route-1&offset=0&q=11004',expect.anything()));expect(screen.queryByText(/total de existencias/i)).toBeNull();
});
it('clears private detail and ignores old responses on access changes',async()=>{
 let resolve!:(value:unknown)=>void;vi.stubGlobal('fetch',vi.fn().mockReturnValueOnce(new Promise(r=>{resolve=r;})).mockResolvedValueOnce(response({...base,activeCompanyId:'3',portalAccessId:'management:3',warehouses:[],authorizedCompanies:[]})));
 const rendered=render(view());rendered.rerender(view({...scope,companyId:'3',accessId:'management:3'}));await screen.findByText('No tienes mini almacenes de ruta asignados.');resolve(response(base));await waitFor(()=>expect(screen.queryByText('Mini almacén Centro')).toBeNull());
});
it('shows forbidden and not-yet-installed states without synthetic fallback',async()=>{
 vi.stubGlobal('fetch',vi.fn().mockResolvedValueOnce({ok:false,status:403}).mockResolvedValueOnce({ok:false,status:404}));render(view());expect(await screen.findByRole('alert')).toHaveProperty('textContent',expect.stringContaining('Tu acceso cambió o no permite'));fireEvent.click(screen.getByRole('button',{name:'Reintentar'}));await screen.findByText('La consulta de mini almacenes aún no está disponible en Odoo.');expect(screen.queryByText('Mini almacén Centro')).toBeNull();
});
it('never leaves prior private stock visible when a same-scope refetch is rejected',async()=>{
 const fetcher=vi.fn().mockResolvedValueOnce(response(base)).mockResolvedValueOnce(response({...base,selectedWarehouseId:warehouse.id,inventoryState:'available',rows:[row]})).mockResolvedValueOnce({ok:false,status:403});vi.stubGlobal('fetch',fetcher);
 const rendered=render(view());fireEvent.click(await screen.findByRole('button',{name:'Consultar Mini almacén Centro'}));await screen.findByText('Pasta 11004');
 rendered.rerender(view({...scope}));await screen.findByRole('alert');expect(screen.queryByText('Pasta 11004')).toBeNull();expect(screen.queryByRole('region',{name:'Existencias por empresa propietaria'})).toBeNull();
});
it('labels partial configuration without treating missing company locations as zero stock',async()=>{
 const partial={...warehouse,configurationStatus:'partial',configuredCompanyCount:1};
 vi.stubGlobal('fetch',vi.fn().mockResolvedValueOnce(response({...base,warehouses:[partial]})).mockResolvedValueOnce(response({...base,warehouses:[partial],selectedWarehouseId:warehouse.id,inventoryState:'available',rows:[row]})));
 render(view());await screen.findByText('Configuración parcial');fireEvent.click(screen.getByRole('button',{name:'Consultar Mini almacén Centro'}));await screen.findByText('Faltan ubicaciones por configurar. La consulta incluye sólo las empresas con un vínculo disponible.');expect(screen.getByText('Empresas autorizadas: VAFRI · MEF')).toBeTruthy();expect(screen.queryByText('Sin existencias registradas en las ubicaciones configuradas de esta ruta.')).toBeNull();
});
vi.mock('../miniMovements/MiniMovements',()=>({MiniMovements:({scope,routeId}:{scope:{identityId:string;accessId:string;role:string};routeId?:string})=><div data-testid="movement-scope">{JSON.stringify({scope,routeId})}</div>}));

it('opens movements for the authorized physical route and executive role',async()=>{
 const actualWarehouse={...warehouse,id:'7'};
 vi.stubGlobal('fetch',vi.fn().mockResolvedValueOnce(response({...base,warehouses:[actualWarehouse]})).mockResolvedValueOnce(response({...base,warehouses:[actualWarehouse],selectedWarehouseId:'7',inventoryState:'empty'})));
 const session={identityId:scope.identityId,activeAccess:{id:scope.accessId,role:'management',companyId:scope.companyId}} as PortalSession;
 render(<PortalWorkspaceContext.Provider value={{session,setPending:()=>{}}}>{view()}</PortalWorkspaceContext.Provider>);
 fireEvent.click(await screen.findByRole('button',{name:'Consultar Mini almacén Centro'}));await screen.findByRole('button',{name:'Ver movimientos'});
 fireEvent.click(screen.getByRole('button',{name:'Ver movimientos'}));expect(JSON.parse(screen.getByTestId('movement-scope').textContent!)).toEqual({scope:{identityId:scope.identityId,accessId:scope.accessId,role:'management'},routeId:'7'});
});
