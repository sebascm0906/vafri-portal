import React from 'react';
import {act,cleanup,fireEvent,render,screen} from '@testing-library/react';
import {afterEach,expect,it,vi} from 'vitest';
import {PortalScopeContext} from '@/auth/PortalGuard';
import {ApplicationReview} from './ApplicationReview';

vi.mock('@/auth/portal-api',()=>({PortalApi:class{async restore(){return{identityId:'e',csrfToken:'csrf',activeAccess:{id:'g',companyId:'1',role:'management'}};}}}));
const scope={identityId:'e',accessId:'g',companyId:'1'};
const echo={identityId:'e',accessId:'g',companyId:'1',role:'management',companyName:'Vafri'};
const app=(extra={})=>({id:'a1',state:'received',revision:1,receivedAt:'2026-11-18T10:00:00.000Z',reason:'',sellerName:'Juan Vendedor',decidedBy:'',decidedRole:'',partnerName:'',supersededById:null,
 payload:{businessName:'Refaccionaria Nueva',contactName:'Ana',phone:'4431112233',address:'Calle 1',routeNotes:'Martes'},...extra});
const ok=(data:unknown)=>({ok:true,status:200,json:async()=>data});
const view=()=><PortalScopeContext.Provider value={scope}><ApplicationReview/></PortalScopeContext.Provider>;
afterEach(()=>{cleanup();vi.unstubAllGlobals();});

it('muestra pendientes con datos del alta y revisadas con quién decidió',async()=>{
 vi.stubGlobal('fetch',vi.fn(async()=>ok({...echo,applications:[app(),app({id:'a2',state:'returned',reason:'Falta dirección',decidedBy:'Mario Cardoso',decidedRole:'submanagement',payload:{businessName:'Taller Viejo'}})]})));
 render(view());
 const card=await screen.findByRole('article',{name:'Solicitud Refaccionaria Nueva'});
 expect(card.textContent).toContain('Juan Vendedor');expect(card.textContent).toContain('4431112233');
 expect(screen.getByText('Pendientes (1)')).toBeTruthy();
 expect(screen.getByText(/Mario Cardoso \(Subgerencia\)/).textContent).toContain('Falta dirección');
});

it('rechaza respuestas de otro acceso',async()=>{
 vi.stubGlobal('fetch',vi.fn(async()=>ok({...echo,accessId:'otro',applications:[app()]})));render(view());
 expect((await screen.findByRole('alert')).textContent).toContain('No fue posible');
 expect(screen.queryByText('Refaccionaria Nueva')).toBeNull();
});

it('liga a un contacto existente con motivo, encabezados de alcance y reintento idéntico',async()=>{
 let posted='';let attempts=0;
 const fetcher=vi.fn(async(url:string,init?:RequestInit)=>{
  if(url.startsWith('/portal/customer-applications/candidates'))return ok({...echo,contacts:[{id:'partner:9',name:'Refaccionaria N. SA',phone:'',address:'Morelia',authorized:false}]});
  if(url.includes('/decide')){attempts++;if(attempts===1){posted=String(init!.body);throw new Error('network');}
   expect(init!.body).toBe(posted);expect(init!.headers).toMatchObject({'X-Vafri-CSRF':'csrf','X-Vafri-Identity':'e','X-Vafri-Access':'g','X-Vafri-Company':'1'});
   return ok({application:app({state:'approved'})});}
  return ok({...echo,applications:[app()]});});
 vi.stubGlobal('fetch',fetcher);render(view());
 fireEvent.click(await screen.findByRole('button',{name:'Ligar a contacto existente'}));
 fireEvent.change(screen.getByLabelText('Buscar contacto'),{target:{value:'Refacc'}});
 await act(async()=>{fireEvent.click(screen.getByRole('button',{name:'Buscar'}));});
 fireEvent.click(await screen.findByRole('button',{name:/Refaccionaria N. SA/}));
 expect((screen.getByRole('button',{name:'Aprobar'}) as HTMLButtonElement).disabled).toBe(true);
 fireEvent.change(screen.getByLabelText('Motivo de la aprobación'),{target:{value:'Es el mismo negocio'}});
 await act(async()=>{fireEvent.click(screen.getByRole('button',{name:'Aprobar'}));});
 expect(JSON.parse(posted)).toEqual({expectedRevision:1,decision:'approve',reason:'Es el mismo negocio',partnerId:'partner:9'});
 await act(async()=>{fireEvent.click(screen.getByRole('button',{name:'Reintentar misma decisión'}));});
 expect((await screen.findByRole('status')).textContent).toContain('aprobado y autorizado');
});

it('devolver exige motivo y muestra conflicto de versión',async()=>{
 const fetcher=vi.fn(async(url:string,_init?:RequestInit)=>url.includes('/decide')?{ok:false,status:409,json:async()=>({code:'version_conflict'})}:ok({...echo,applications:[app()]}));
 vi.stubGlobal('fetch',fetcher);render(view());
 fireEvent.click(await screen.findByRole('button',{name:'Devolver'}));
 expect((screen.getByRole('button',{name:'Devolver solicitud'}) as HTMLButtonElement).disabled).toBe(true);
 fireEvent.change(screen.getByLabelText('Motivo de la devolución'),{target:{value:'Falta dirección'}});
 await act(async()=>{fireEvent.click(screen.getByRole('button',{name:'Devolver solicitud'}));});
 expect((await screen.findByRole('alert')).textContent).toContain('Recarga la lista');
 const body=JSON.parse(String(fetcher.mock.calls.find(c=>String(c[0]).includes('/decide'))![1]!.body));
 expect(body).toEqual({expectedRevision:1,decision:'return',reason:'Falta dirección'});
});
