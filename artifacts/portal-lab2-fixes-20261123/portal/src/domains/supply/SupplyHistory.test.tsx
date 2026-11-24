import React from 'react';import {act,cleanup,render,screen,fireEvent} from '@testing-library/react';import {it,expect,vi,afterEach} from 'vitest';import {Supply,SupplyForm} from './Supply';import {parsePortalSession} from '@/auth/portal-api';
const auth=vi.hoisted(()=>({session:null as unknown}));
vi.mock('@/auth/use-portal-session',()=>({usePortalSession:()=>({session:auth.session,loading:false})}));
const access={id:'supply:7',role:'supply',companyId:null,companyIds:['1'],assignmentId:7,companyName:'Synthetic',label:'Route',href:'/vendedor/solicitudes',available:true};
const session=parsePortalSession({identityId:'5',name:'Synthetic',identityKind:'employee',expiresAt:'2099-01-01',csrfToken:'x',accesses:[access],activeAccess:access});
const empty='Aún no hay solicitudes registradas en este recorrido.';
const mockSuccess=async(path:string)=>({ok:true,status:200,json:async()=>path.includes('workspace')?{version:1,identityId:5,assignmentId:7,routeName:'Synthetic',companyIds:[1]}:path.includes('products')?{identityId:5,assignmentId:7,nextCursor:null,items:[]}:path.includes('preparation-status')?{version:1,identityId:5,assignmentId:7,items:[],nextCursor:null}:{items:[],nextCursor:null}});
afterEach(()=>{cleanup();vi.unstubAllGlobals();localStorage.clear();});
it('shows loading, then error, then confirmed empty on retry',async()=>{
 let reject!:(e:Error)=>void;const pending=new Promise<Response>((_,r)=>{reject=r;});vi.stubGlobal('fetch',vi.fn(()=>pending));render(<SupplyForm session={session}/>);
 expect(screen.queryByText(empty)).toBeNull();expect(screen.getByText('Consultando mis folios…')).toBeTruthy();
 await act(async()=>{reject(Error('offline'));});expect(screen.queryByText(empty)).toBeNull();expect(screen.getByText('No se pudo consultar el historial de solicitudes.')).toBeTruthy();
 vi.mocked(fetch).mockImplementation(mockSuccess as typeof fetch);fireEvent.click(screen.getByText('Volver a consultar'));await screen.findByText(empty);expect(screen.queryByText('Consultando mis folios…')).toBeNull();
});
it('does not keep a confirmed empty message while refreshing the catalog and history',async()=>{
 vi.stubGlobal('fetch',vi.fn(mockSuccess));render(<SupplyForm session={session}/>);await screen.findByText(empty);
 vi.mocked(fetch).mockImplementation(()=>new Promise(()=>{}));fireEvent.change(screen.getByLabelText('Buscar por nombre o clave'),{target:{value:'other'}});fireEvent.click(screen.getByText('Buscar'));
 expect(screen.queryByText(empty)).toBeNull();expect(screen.getByText('Consultando mis folios…')).toBeTruthy();
});
it('shows confirmed folios and clears them when a subsequent refresh fails',async()=>{
 const receipt={version:1,identityId:5,assignmentId:7,requestId:'00000000-0000-4000-8000-000000000001',createdAt:'2026-11-12',state:'sent',executable:false,lines:[{productId:9,quantity:2,companyId:1}]};
 vi.stubGlobal('fetch',vi.fn(async(path:string)=>path.endsWith('/requests')?{ok:true,status:200,json:async()=>({items:[receipt],nextCursor:null})}:mockSuccess(path)));
 render(<SupplyForm session={session}/>);await screen.findByText(receipt.requestId);expect(screen.queryByText(empty)).toBeNull();
 vi.mocked(fetch).mockRejectedValue(Error('offline'));fireEvent.change(screen.getByLabelText('Buscar por nombre o clave'),{target:{value:'other'}});fireEvent.click(screen.getByText('Buscar'));
 await screen.findByText('No se pudo consultar el historial de solicitudes.');expect(screen.queryByText(receipt.requestId)).toBeNull();expect(screen.queryByText(empty)).toBeNull();
});
it('discards pending history after the real Supply boundary changes identity and assignment',async()=>{
 const oldRequests:{path:string;resolve:(value:unknown)=>void}[]=[];
 const oldReceipt={version:1,identityId:5,assignmentId:7,requestId:'00000000-0000-4000-8000-000000000001',createdAt:'2026-11-12',state:'sent',executable:false,lines:[{productId:9,quantity:2,companyId:1}]};
 auth.session=session;vi.stubGlobal('fetch',vi.fn((path:string)=>new Promise(resolve=>oldRequests.push({path,resolve}))));
 const view=render(<Supply/>);expect(oldRequests).toHaveLength(5);
 const nextAccess={...access,id:'supply:8',assignmentId:8};auth.session={...session,identityId:'6',accesses:[nextAccess],activeAccess:nextAccess};
 vi.mocked(fetch).mockImplementation(async(path)=>{if(path==='/supply/v2/workspace')return {ok:true,status:200,json:async()=>({version:2,contractVersion:'2.0.0',enabled:false,capabilities:[],identityId:6,assignmentId:8,portalAccessId:'supply:8',scope:{identityId:6,assignmentId:8,portalAccessId:'supply:8'}})} as Response;const r=await mockSuccess(String(path));const body=await r.json();return {...r,json:async()=>({...body,identityId:6,assignmentId:8})} as Response;});
 view.rerender(<Supply/>);await screen.findByText(empty);
 await act(async()=>{for(const old of oldRequests)old.resolve(old.path.endsWith('/requests')?{ok:true,status:200,json:async()=>({items:[oldReceipt],nextCursor:null})}:await mockSuccess(old.path));});
 expect(screen.getByText(empty)).toBeTruthy();expect(screen.queryByText(oldReceipt.requestId)).toBeNull();expect(screen.queryByRole('alert')).toBeNull();
});
