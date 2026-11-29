import React from 'react';
import {afterEach,beforeEach,it,expect,vi} from 'vitest';
import {render,screen,fireEvent,cleanup,within,waitFor} from '@testing-library/react';
import {ImportsPortal} from './ImportsPortal';
import type {PortalSession} from '@/auth/portal-api';
const state=vi.hoisted(()=>({session:null as PortalSession|null,loading:false,error:'',setSession:vi.fn(),setError:vi.fn(),busyRef:{current:false},api:{logout:vi.fn()}}));
const path=vi.hoisted(()=>({value:'/subgerencia/pedimentos'}));
vi.mock('@/auth/use-portal-session',()=>({usePortalSession:()=>state,announceAccessChange:vi.fn()}));
vi.mock('@/auth/session-keeper',()=>({useSessionKeeper:()=>({}),SessionExpiryNotice:()=>null}));
vi.mock('@/auth/seller-access',()=>({useSellerSwitch:()=>false,isCombinedSeller:()=>false}));
vi.mock('next/navigation',()=>({usePathname:()=>path.value,useRouter:()=>({push:vi.fn(),replace:vi.fn()})}));
vi.mock('next/link',()=>({default:({children,...props}:React.ComponentProps<'a'>)=><a {...props}>{children}</a>}));
const workspace={scope:{identityId:'11',accessId:'submanagement:all',companyId:'3',role:'submanagement'},companyName:'Importadora',importingCompanyId:'3',capabilities:{createCase:true,manageDocuments:true,captureSides:['sub'],reconcile:true,resolveDifference:true,receive:false},notices:[],cases:[],options:{partners:[{id:'2',name:'Proveedor'}],purchaseOrders:[],products:[],uoms:[],currencies:[]}};
beforeEach(()=>{localStorage.clear();path.value='/subgerencia/pedimentos';state.busyRef.current=false;state.api.logout.mockReset();const a={id:'submanagement:all',role:'submanagement' as const,companyId:'3',companyName:'Importadora',companies:[{id:'3',name:'Importadora'},{id:'4',name:'Otra empresa'}],href:'/subgerencia' as const,label:'Subgerencia',available:true};state.session={identityId:'11',identityKind:'employee',name:'Mario prueba',csrfToken:'csrf',expiresAt:'2099-01-01',activeAccess:a,accesses:[a]};vi.stubGlobal('fetch',vi.fn(async()=>new Response(JSON.stringify(workspace))));});
afterEach(()=>{cleanup();vi.unstubAllGlobals();});
it('keeps the shared sidebar with Pedimentos active and no company selector',async()=>{
 render(<ImportsPortal role="submanagement"/>);await screen.findByRole('button',{name:'Nuevo expediente'});
 const menu=screen.getByRole('navigation',{name:'Menú de Subgerencia'});
 expect(within(menu).getByRole('link',{name:'Pedimentos'}).getAttribute('aria-current')).toBe('page');
 expect(within(menu).getByRole('link',{name:'Clientes'})).toBeTruthy();
 expect(screen.queryByRole('tablist',{name:'Empresa'})).toBeNull();
 expect(screen.queryByLabelText('Empresa',{selector:'select'})).toBeNull();
 fireEvent.click(screen.getByRole('button',{name:'Abrir menú'}));
 expect(within(screen.getByRole('dialog',{name:'Menú de Subgerencia'})).getByRole('link',{name:'Pedimentos'}).getAttribute('aria-current')).toBe('page');
});
it('blocks sidebar, company and logout while an operation result is uncertain',async()=>{
 render(<ImportsPortal role="submanagement"/>);fireEvent.click(await screen.findByRole('button',{name:'Nuevo expediente'}));
 fireEvent.change(screen.getByLabelText('Nombre o referencia'),{target:{value:'Embarque'}});fireEvent.change(screen.getByLabelText('Proveedor'),{target:{value:'2'}});
 vi.mocked(fetch).mockRejectedValue(new TypeError('offline'));
 fireEvent.click(screen.getByRole('button',{name:'Crear expediente'}));await screen.findByRole('button',{name:'Reintentar operación pendiente'});
 const menu=screen.getByRole('navigation',{name:'Menú de Subgerencia'});
 expect(fireEvent.click(within(menu).getByRole('link',{name:'Clientes'}))).toBe(false);
 expect(screen.queryByRole('tab',{name:'Otra empresa'})).toBeNull();
 fireEvent.click(screen.getByLabelText('Cuenta de Mario prueba'));
 expect((screen.getByRole('button',{name:'Cerrar sesión'}) as HTMLButtonElement).disabled).toBe(true);
 expect(state.api.logout).not.toHaveBeenCalled();await waitFor(()=>expect(state.busyRef.current).toBe(true));
});
it('does not expose another role page to the current identity',()=>{render(<ImportsPortal role="management"/>);expect(screen.getByText('Selecciona un acceso autorizado')).toBeTruthy();expect(screen.queryByRole('navigation')).toBeNull();});

it.each([['management','/gerencia/pedimentos','Gerencia'],['submanagement','/subgerencia/pedimentos','Subgerencia'],['accounting','/contabilidad/pedimentos','Facturación']] as const)('keeps the correct active portal link for %s',async(role,href,label)=>{
 path.value=href;const a={...state.session!.activeAccess!,role,companyId:'3',id:role+':all',href:role==='management'?'/gerencia':role==='accounting'?'/contabilidad':'/subgerencia'} as NonNullable<PortalSession['activeAccess']>;state.session={...state.session!,activeAccess:a,accesses:[a]};
 vi.mocked(fetch).mockImplementation(async()=>new Response(JSON.stringify({...workspace,scope:{...workspace.scope,role,accessId:a.id}})));
 render(<ImportsPortal role={role}/>);await screen.findByRole('button',{name:'Nuevo expediente'});
 const menu=screen.getByRole('navigation',{name:'Menú de '+label});expect(within(menu).getByRole('link',{name:'Pedimentos'}).getAttribute('href')).toBe(href);expect(within(menu).getByRole('link',{name:'Pedimentos'}).getAttribute('aria-current')).toBe('page');
});

it('resolves the configured importer even when the shell selected another company',async()=>{state.session!.activeAccess!.companyId='4';render(<ImportsPortal role="submanagement"/>);await screen.findByRole('button',{name:'Nuevo expediente'});expect(vi.mocked(fetch).mock.calls.some(([url])=>String(url)==='/portal/imports/scope')).toBe(true);expect(vi.mocked(fetch).mock.calls.some(([url])=>String(url)==='/portal/imports/workspace?companyId=3')).toBe(true);});
