import React from 'react';
import {afterEach,beforeEach,describe,it,expect,vi} from 'vitest';
import {render,screen,fireEvent,cleanup} from '@testing-library/react';
import {ImportsWorkspace} from './ImportsWorkspace';
import type {PortalSession} from '@/auth/portal-api';
const state=vi.hoisted(()=>({session:null as PortalSession|null,loading:false,error:''}));
vi.mock('@/auth/use-portal-session',()=>({usePortalSession:()=>state}));
vi.mock('next/link',()=>({default:({children,...props}:React.ComponentProps<'a'>)=><a {...props}>{children}</a>}));
const scope={identityId:'7',accessId:'accounting:all',companyId:'3',role:'accounting'};
const capabilities={createCase:false,manageDocuments:false,captureSides:['billing'],reconcile:false,resolveDifference:false,receive:false};
const workspace={scope,companyName:'Importadora de prueba',importingCompanyId:'3',capabilities,notices:['Recepción bloqueada'],cases:[{id:'1',name:'Embarque de prueba',partnerName:'Proveedor',partnerId:'1',state:'draft',revision:2,declarationCount:1}],options:{partners:[],purchaseOrders:[],products:[],uoms:[],currencies:[]}};
const detail={scope,capabilities,case:{...workspace.cases[0],purchaseOrderIds:[],policyNotice:'Recepción bloqueada',costPolicyNotice:'Costeo pendiente',declarations:[{id:'9',name:'Pedimento prueba',released:false}],documents:[],captures:[{id:'5',declarationId:'9',side:'billing',state:'draft',own:true,actorName:'Facturación',previousId:null,header:{reference:'MI REF',notes:''},lines:[]}],differences:[],receipts:[]}};
beforeEach(()=>{
 const activeAccess={id:'accounting:all',companyId:'3',companies:[{id:'3',name:'Importadora de prueba'},{id:'4',name:'Otra empresa'}],role:'accounting' as const,available:true,href:'/contabilidad' as const,label:'Facturación',companyName:'Importadora de prueba'};
 state.session={identityId:'7',name:'Empleado prueba',identityKind:'employee',csrfToken:'csrf',expiresAt:'2099-01-01',activeAccess,accesses:[activeAccess]};
 vi.stubGlobal('fetch',vi.fn(async(input:RequestInfo|URL)=>new Response(JSON.stringify(String(input).includes('/cases/')?detail:workspace))));
});
afterEach(()=>{cleanup();vi.unstubAllGlobals();});
describe('Pedimentos workspace',()=>{
 it('preserves truncated catalog and case notices while the detail is open',async()=>{
  const warning='Se muestran las primeras 500 opciones de products. Búsqueda y paginación pendientes; no sustituya registros faltantes por otros.';
  const caseWarning='Se muestran los 200 expedientes más recientes. Paginación pendiente.';
  vi.mocked(fetch).mockImplementation(async(input)=>new Response(JSON.stringify(String(input).includes('/cases/')?detail:{...workspace,notices:['Recepción bloqueada',warning,caseWarning]})));
  render(<ImportsWorkspace/>);fireEvent.click(await screen.findByRole('button',{name:/Embarque de prueba/}));await screen.findByText('Pedimento prueba');
  expect(screen.getByText(warning)).toBeTruthy();expect(screen.getByText(caseWarning)).toBeTruthy();
  expect(screen.getAllByText('Recepción bloqueada')).toHaveLength(1);
 });

 it('does not fetch evidence for an expired session',()=>{state.session!.expiresAt='2000-01-01';render(<ImportsWorkspace/>);expect(screen.getByText('Acceso a Pedimentos')).toBeTruthy();expect(fetch).not.toHaveBeenCalled();});
 it('never renders a foreign draft even if a malformed response includes one',async()=>{
  const malicious={...detail,case:{...detail.case,captures:[...detail.case.captures,{...detail.case.captures[0],id:'88',own:false,side:'sub',actorName:'FOREIGN SECRET',header:{reference:'HIDDEN',notes:'SECRET DRAFT'}}]}};
  vi.mocked(fetch).mockImplementation(async(input)=>new Response(JSON.stringify(String(input).includes('/cases/')?malicious:workspace)));
  render(<ImportsWorkspace/>);fireEvent.click(await screen.findByRole('button',{name:/Embarque de prueba/}));await screen.findByText('Pedimento prueba');
  expect(screen.queryByText('FOREIGN SECRET')).toBeNull();expect(screen.queryByText('SECRET DRAFT')).toBeNull();
 });
 it('shows independently captured evidence and blocked receipt without stock actions',async()=>{
  render(<ImportsWorkspace/>);
  fireEvent.click(await screen.findByRole('button',{name:/Embarque de prueba/}));
  expect(await screen.findByText('Pedimento prueba')).toBeTruthy();
  expect(screen.getByText(/La captura de la contraparte permanece oculta/)).toBeTruthy();
  expect(screen.queryByRole('button',{name:/recibir|validar entrada/i})).toBeNull();
  expect(screen.queryByRole('button',{name:'Nuevo expediente'})).toBeNull();
 });
 it('removes data on access change and never fetches for attention',async()=>{
  const view=render(<ImportsWorkspace/>);await screen.findByText('Embarque de prueba');
  state.session={...state.session!,activeAccess:{...state.session!.activeAccess!,role:'attention',href:'/atencion'} as PortalSession['activeAccess']};
  view.rerender(<ImportsWorkspace/>);
  expect(screen.queryByText('Embarque de prueba')).toBeNull();
  expect(screen.getByText('Acceso a Pedimentos')).toBeTruthy();
 });
 it('has no company picker and fails closed when the importer is unauthorized',async()=>{
  vi.mocked(fetch).mockResolvedValue(new Response(JSON.stringify({code:'forbidden'}),{status:403}));
  render(<ImportsWorkspace/>);await screen.findByRole('alert');
  expect(screen.queryByLabelText('Empresa')).toBeNull();
  expect(screen.queryByText('Embarque de prueba')).toBeNull();
  expect(fetch).toHaveBeenCalledTimes(1);
 });
});
