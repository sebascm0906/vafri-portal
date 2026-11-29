import {afterEach,beforeEach,expect,it,vi} from 'vitest';
import {act,cleanup,fireEvent,render,screen,waitFor} from '@testing-library/react';
import {ExecutiveReal} from './ExecutiveReal';
import {PortalScopeContext} from '@/auth/PortalGuard';
vi.mock('next/navigation',()=>({usePathname:()=>'/',useRouter:()=>({})}));
const scope={identityId:'1',accessId:'management:1',companyId:'1'};
const section=(id:string,status='consultation')=>({id,title:id,description:id,columns:['Nombre'],rows:status==='pending'?[]:[[id+' privado']],total:status==='pending'?0:1,truncated:false,status,...(status==='pending'?{reason:'Atribución pendiente'}:{})});
const workspace=()=>({scope,role:'management',companyName:'Empresa',serverNow:'2026-11-03T00:00:00Z',filters:{start:'2026-11-01',end:'2026-11-03'},routeScope:{baseRouteIds:['11111111-1111-4111-8111-111111111111'],assignmentOverview:true},capabilities:[{id:'overview',label:'Resumen',status:'consultation',sectionIds:[]},{id:'routes',label:'Rutas',status:'consultation',sectionIds:['routes']},{id:'warehouse',label:'Almacén',status:'consultation',sectionIds:['inventory']},{id:'customers',label:'Clientes',status:'pending',sectionIds:[]}],sections:[section('routes'),section('inventory','pending')],pending:[]});
// Module navigation now lives in the shared portal menu (#hash links); tests drive the hash directly.
const go=(id:string)=>act(()=>{window.history.replaceState(null,'','/gerencia#'+id);fireEvent(window,new HashChangeEvent('hashchange'));});
function mount(){return render(<PortalScopeContext.Provider value={scope}><ExecutiveReal role="management"/></PortalScopeContext.Provider>)}
beforeEach(()=>{window.history.replaceState(null,'','/gerencia');localStorage.clear();vi.stubGlobal('fetch',vi.fn().mockResolvedValue({ok:true,json:async()=>workspace()}));});
afterEach(()=>{cleanup();vi.unstubAllGlobals();});
it('navigates scoped modules, preserves URL and makes pending inventory explicit',async()=>{mount();await screen.findByRole('heading',{name:'Resumen'});await go('routes');expect(await screen.findByText('routes privado')).toBeTruthy();expect(location.hash).toBe('#routes');await go('warehouse');expect((await screen.findAllByText('Atribución pendiente')).length).toBeGreaterThan(0);expect(screen.queryByText('Sin registros para este alcance.')).toBeNull();await go('customers');expect((await screen.findByRole('link',{name:'Abrir clientes'})).getAttribute('href')).toBe('/gerencia/clientes');expect(screen.queryByText('Este módulo está pendiente de conexión.')).toBeNull();});
it('rejects duplicate sections instead of displaying ambiguous data',async()=>{const data=workspace();data.sections.push(data.sections[0]);vi.mocked(fetch).mockResolvedValue({ok:true,json:async()=>data} as Response);mount();expect(await screen.findByRole('alert')).toBeTruthy();expect(screen.queryByRole('heading',{name:'Resumen'})).toBeNull();});
it('rejects duplicate capabilities, invalid references and scope',async()=>{for(const mutate of [(d:ReturnType<typeof workspace>)=>d.capabilities.push(d.capabilities[0]),(d:ReturnType<typeof workspace>)=>{d.capabilities[1].sectionIds=['unknown'];},(d:ReturnType<typeof workspace>)=>{d.routeScope.baseRouteIds=['bad'];},(d:ReturnType<typeof workspace>)=>{d.sections[0].status='live';}]){const data=workspace();mutate(data);vi.mocked(fetch).mockResolvedValue({ok:true,json:async()=>data} as Response);const view=mount();await screen.findByRole('alert');view.unmount();}});
it('clears private data when scope changes and ignores late response',async()=>{const view=mount();await screen.findByRole('heading',{name:'Resumen'});await go('routes');await screen.findByText('routes privado');vi.mocked(fetch).mockImplementation(()=>new Promise(()=>{}));view.rerender(<PortalScopeContext.Provider value={{...scope,companyId:'2'}}><ExecutiveReal role="management"/></PortalScopeContext.Provider>);await waitFor(()=>expect(screen.queryByText('routes privado')).toBeNull());expect(screen.queryByRole('heading',{name:'Resumen'})).toBeNull();});
it('restores a module from the URL and handles browser navigation',async()=>{window.history.replaceState(null,'','/gerencia#routes');mount();await screen.findByText('routes privado');window.history.replaceState(null,'','/gerencia#customers');fireEvent(window,new HashChangeEvent('hashchange'));await screen.findByRole('link',{name:'Abrir clientes'});expect(screen.queryByText('routes privado')).toBeNull();});
it('reloads after an error without leaving old navigation available',async()=>{vi.mocked(fetch).mockResolvedValueOnce({ok:false,status:403} as Response);mount();await screen.findByRole('alert');expect(screen.queryByRole('heading',{name:'Resumen'})).toBeNull();fireEvent.click(screen.getByRole('button',{name:'Consultar'}));await screen.findByRole('heading',{name:'Resumen'});expect(screen.queryByRole('alert')).toBeNull();});
it('ignores a late response from an earlier same-scope query without replacing newer data or navigation',async()=>{
 let resolveA!:(value:Response)=>void,resolveB!:(value:Response)=>void;
 const requestA=new Promise<Response>(resolve=>{resolveA=resolve;});
 const requestB=new Promise<Response>(resolve=>{resolveB=resolve;});
 vi.mocked(fetch).mockReturnValueOnce(requestA).mockReturnValueOnce(requestB);
 mount();
 await waitFor(()=>expect(fetch).toHaveBeenCalledTimes(1));
 // A new submitted period supersedes A even if the transport ignores abort.
 fireEvent.change(screen.getByLabelText('Desde'),{target:{value:'2026-10-01'}});
 fireEvent.submit(screen.getByRole('button',{name:'Consultar'}).closest('form')!);
 await waitFor(()=>expect(fetch).toHaveBeenCalledTimes(2));
 const newer=workspace();newer.sections[0].rows=[['Consulta B vigente']];newer.filters.start='2026-10-01';
 resolveB({ok:true,json:async()=>newer} as Response);
 await screen.findByRole('heading',{name:'Resumen'});await go('routes');
 await screen.findByText('Consulta B vigente');
 const older=workspace();older.sections[0].rows=[['Consulta A obsoleta']];
 await act(async()=>{resolveA({ok:true,json:async()=>older} as Response);await requestA;});
 expect(vi.mocked(fetch).mock.calls[0][1]?.signal?.aborted).toBe(true);
 expect(screen.getByText('Consulta B vigente')).toBeTruthy();
 expect(screen.queryByText('Consulta A obsoleta')).toBeNull();
 expect(screen.queryByRole('alert')).toBeNull();
 expect(screen.getByRole('heading',{name:'Rutas'})).toBeTruthy();
 expect(location.hash).toBe('#routes');
});
it('shows the scoped RIF consultation inside Facturación without editing actions',async()=>{const data=workspace();data.capabilities.push({id:'invoicing',label:'Facturación',status:'consultation',sectionIds:['rif']});data.sections.push(section('rif'));vi.mocked(fetch).mockResolvedValue({ok:true,json:async()=>data} as Response);mount();await screen.findByRole('heading',{name:'Resumen'});await go('invoicing');await screen.findByText('rif privado');expect(screen.queryByRole('button',{name:'Vincular RIF'})).toBeNull();});
it('shows draft invoices alongside the route RIF catalog as consultation',async()=>{const data=workspace();data.capabilities.push({id:'invoicing',label:'Facturación',status:'consultation',sectionIds:['rif','invoice_drafts']});data.sections.push(section('rif'),section('invoice_drafts'));vi.mocked(fetch).mockResolvedValue({ok:true,json:async()=>data} as Response);mount();await screen.findByRole('heading',{name:'Resumen'});await go('invoicing');await screen.findByText('rif privado');fireEvent.click(screen.getByRole('button',{name:'invoice_drafts'}));await screen.findByText('invoice_drafts privado');expect(screen.queryByRole('button',{name:'Guardar RIF'})).toBeNull();});
it('keeps physical preparation separate from operational counts and displays its scoped catalog',async()=>{
 const data=workspace();data.routeScope.baseRouteIds=[];
 data.capabilities[1].sectionIds.push('physical_routes');
 data.capabilities.push({id:'assignments',label:'Asignaciones',status:'consultation',sectionIds:['physical_assignments']});
 data.sections.push({...section('physical_routes'),title:'Catálogo físico',columns:['Ruta','Estado'],rows:[['Centro sintético','En preparación']],total:1});
 data.sections.push({...section('physical_assignments'),title:'Responsables previstos',rows:[['Responsable sintético']]});
 vi.mocked(fetch).mockResolvedValue({ok:true,json:async()=>data} as Response);mount();
 await screen.findByText('0 rutas operativas asignadas a tu acceso');
 expect(screen.queryByText(/Catálogo físico:/)).toBeNull();
 // Without operational routes the summary explains it instead of showing zero counters.
 const overview=screen.getByRole('heading',{name:'Esta empresa no opera rutas propias'}).closest('section')!;
 expect(overview.textContent).not.toContain('Catálogo físico');
 expect(overview.textContent).not.toContain('Responsables previstos');
 await go('routes');
 fireEvent.click(await screen.findByRole('button',{name:'Catálogo físico'}));
 await screen.findByText('Centro sintético');
 expect(screen.queryByRole('button',{name:/Activar|Generar recorrido/})).toBeNull();
 await go('assignments');await screen.findByText('Responsable sintético');
});
it('rejects physical catalog sections attached to operational sales capabilities',async()=>{
 const data=workspace();data.sections.push(section('physical_routes'));
 data.capabilities.push({id:'sales',label:'Ventas',status:'consultation',sectionIds:['physical_routes']});
 vi.mocked(fetch).mockResolvedValue({ok:true,json:async()=>data} as Response);mount();await screen.findByRole('alert');
});
it('shows no unfinished feature plans, scope notes or internal ids',async()=>{
 const data=workspace();data.capabilities.push({id:'assignments',label:'Asignaciones',status:'consultation',sectionIds:['assignments']});
 data.sections.push({...section('assignments'),columns:['ID de ruta','Ruta','Inicio'],rows:[['643f07e1-c272-4286-8706-55a4dded85dc','CENTRO · Vafri · 2026-11-23','2026-11-23']],total:1});
 vi.mocked(fetch).mockResolvedValue({ok:true,json:async()=>data} as Response);mount();
 await screen.findByRole('heading',{name:'Resumen'});
 expect(screen.queryByText(/UTC/)).toBeNull();expect(screen.queryByText('Alcance y pendientes de esta consulta')).toBeNull();
 await go('customers');expect(screen.queryByText('Altas y aprobación')).toBeNull();expect(screen.queryByText('Opciones del módulo')).toBeNull();
 expect(screen.queryByRole('button',{name:/Aprobar alta|Guardar cliente/})).toBeNull();
 await go('assignments');await screen.findByText('CENTRO · Vafri · 23/11/2026');
 expect(screen.getByText('23/11/2026')).toBeTruthy();expect(screen.queryByText('ID de ruta')).toBeNull();expect(screen.queryByText(/643f07e1/)).toBeNull();
});

it('opens physical warehouses inside inventory while keeping route inventory pending',async()=>{
 const data=workspace();data.capabilities[2].sectionIds=['loads','inventory'];data.sections.push(section('loads'));data.sections.find(x=>x.id==='inventory')!.title='Inventario';
 vi.mocked(fetch).mockResolvedValue({ok:true,json:async()=>data} as Response);mount();
 await screen.findByRole('heading',{name:'Resumen'});await go('warehouse');
 // The server can list Inventory first or last; its pending route attribution does not hide physical stock.
 fireEvent.click(await screen.findByRole('button',{name:'Inventario'}));
 expect(screen.getByRole('link',{name:'Abrir bodegas físicas'}).getAttribute('href')).toBe('/gerencia/bodegas');
 expect(screen.getByRole('heading',{name:'Inventario por ruta'})).toBeTruthy();
 expect(screen.getAllByText('Atribución pendiente').length).toBeGreaterThan(0);
 expect(screen.queryByRole('link',{name:'Existencias y ajustes'})).toBeNull();
 expect(location.hash).toBe('#warehouse/inventory');
});
it('returns directly to inventory for submanagement without selecting the first loads table',async()=>{
 const data=workspace();const subScope={...scope,accessId:'submanagement:2'};data.role='submanagement';data.scope=subScope;data.routeScope.assignmentOverview=false;
 data.capabilities[2].sectionIds=['loads','inventory'];data.sections.unshift(section('loads'));
 vi.mocked(fetch).mockResolvedValue({ok:true,json:async()=>data} as Response);
 window.history.replaceState(null,'','/subgerencia#warehouse/inventory');
 render(<PortalScopeContext.Provider value={subScope}><ExecutiveReal role="submanagement"/></PortalScopeContext.Provider>);
 expect((await screen.findByRole('link',{name:'Abrir bodegas físicas'})).getAttribute('href')).toBe('/subgerencia/bodegas');
 expect(screen.queryByText('loads privado')).toBeNull();
 expect(screen.getByText(/Consulta existencias y registra ajustes con motivo desde Bodegas físicas/)).toBeTruthy();
});
it('links to the shared route mini warehouses within inventory without granting new modules',async()=>{
 window.history.replaceState(null,'','/gerencia#warehouse/inventory');mount();
 expect((await screen.findByRole('link',{name:'Abrir mini almacenes'})).getAttribute('href')).toBe('/gerencia/mini-almacenes');
 await go('routes');await screen.findByText('routes privado');expect(screen.queryByRole('link',{name:'Abrir mini almacenes'})).toBeNull();
});
it('shows a no-routes message instead of zero counters when the company has no routes for the access',async()=>{
 const data=workspace();data.routeScope.baseRouteIds=[];data.companyName='MEF';
 vi.mocked(fetch).mockResolvedValue({ok:true,json:async()=>data} as Response);mount();
 expect(await screen.findByRole('heading',{name:'Esta empresa no opera rutas propias'})).toBeTruthy();
 expect(screen.getByText(/MEF no tiene rutas asignadas a tu acceso/)).toBeTruthy();
 expect(screen.queryByRole('heading',{name:'Tu operación asignada'})).toBeNull();
});

it('offers the restored pedimentos workspace from purchasing without receiving inventory',async()=>{
 const data=workspace();data.capabilities.push({id:'purchasing',label:'Compras',status:'pending',sectionIds:[]});vi.mocked(fetch).mockResolvedValue({ok:true,json:async()=>data} as Response);mount();await screen.findByRole('heading',{name:'Resumen'});await go('purchasing');
 expect((await screen.findByRole('link',{name:'Abrir Pedimentos'})).getAttribute('href')).toBe('/gerencia/pedimentos');
 expect(screen.queryByRole('button',{name:/Recibir inventario/})).toBeNull();
});
