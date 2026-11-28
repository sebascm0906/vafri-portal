import React from 'react';
import {afterEach,beforeEach,expect,it,vi} from 'vitest';
import {cleanup,fireEvent,render,screen,waitFor} from '@testing-library/react';
import {PortalEntry} from '@/auth/PortalAccess';
import {WarehouseLoads} from './WarehouseLoads';
import type {PortalSession} from '@/auth/portal-api';
const state=vi.hoisted(()=>({session:null as PortalSession|null,loading:false,error:'',api:{select:vi.fn(),login:vi.fn()},setSession:vi.fn(),setError:vi.fn(),busyRef:{current:false}}));
vi.mock('@/auth/use-portal-session',()=>({usePortalSession:()=>state,announceAccessChange:vi.fn()}));
vi.mock('next/navigation',()=>({usePathname:()=>'/',useRouter:()=>({push:vi.fn()})}));
vi.mock('next/image',()=>({default:()=>null}));
const companies=[{id:'3',name:'Fricciones Valladolid'},{id:'1',name:'Vafri'},{id:'2',name:'MEF'}];
const a=(id:string,role:string,companyId:string,companyName:string,extra={})=>({id,role,companyId,companyName,label:role==='warehouse'?'Almacén':'Consulta de bodegas',href:role==='warehouse'?'/almacen-operativo/index.html':'/bodegas',available:true,...extra});
// Martín today: three loads/returns device accesses, three warehouse grants and the single «Almacén».
const martin:PortalSession={identityId:'27',name:'Martín',identityKind:'employee',expiresAt:'2099-01-01T00:00:00Z',csrfToken:'x',activeAccess:null,accesses:[
 a('device:49','warehouse','3','Fricciones Valladolid'),a('device:52','warehouse','1','Vafri'),a('device:53','warehouse','2','MEF'),
 a('grant:65','warehouse_view','1','Vafri'),a('grant:66','warehouse_view','2','MEF'),a('grant:67','warehouse_view','3','Fricciones Valladolid'),
 a('warehouses:all','warehouse_view','3','Todas las empresas',{label:'Almacén',companyIds:['3','1','2'],companies})] as PortalSession['accesses']};
afterEach(cleanup);beforeEach(()=>{vi.clearAllMocks();state.busyRef.current=false;state.session=martin;});
it('shows one «Almacén» card to warehouse staff (owner 2026-11-28)',()=>{
 render(<PortalEntry navigate={vi.fn()}/>);
 expect(screen.getAllByRole('button').map(b=>b.textContent?.split(/Todas|Solicitudes/)[0].trim())).toEqual(['Almacén','Cerrar sesión']);
 expect(screen.queryByText('Cargas y devoluciones')).toBeNull();
});
it('opens each company loads app from inside «Almacén» with that company own access',async()=>{
 const open=vi.fn();const vafri=martin.accesses[1];state.api.select.mockResolvedValue({...martin,activeAccess:vafri});
 render(<WarehouseLoads open={open}/>);
 expect(screen.getAllByRole('button').map(b=>b.querySelector('strong')?.textContent)).toEqual(['Fricciones Valladolid','Vafri','MEF']);
 fireEvent.click(screen.getByRole('button',{name:/Vafri/}));
 await waitFor(()=>expect(open).toHaveBeenCalledWith('/almacen-operativo/index.html'));
 expect(state.api.select).toHaveBeenCalledWith('device:52');
});
