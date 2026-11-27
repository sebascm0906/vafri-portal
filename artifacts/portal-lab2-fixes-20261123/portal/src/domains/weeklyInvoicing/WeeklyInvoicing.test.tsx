import React from 'react';
import {afterEach,expect,it,vi} from 'vitest';
import {act,cleanup,fireEvent,render,screen,within} from '@testing-library/react';
import {PortalScopeContext} from '@/auth/PortalGuard';
import {WeeklyInvoicing} from './WeeklyInvoicing';

const scope={identityId:'i',accessId:'grant:6',companyId:'3'};
const ok=(v:unknown)=>({ok:true,status:200,json:async()=>v}) as Response;
afterEach(()=>{cleanup();vi.unstubAllGlobals();});
const mount=()=>render(<PortalScopeContext.Provider value={scope}><WeeklyInvoicing/></PortalScopeContext.Provider>);

it('muestra borradores, cotizaciones y pendientes por semana de ruta',async()=>{
 vi.stubGlobal('fetch',vi.fn(async()=>ok({schemaVersion:1,scope,role:'accounting',batches:[
  {id:2,route:'CENTRO',week:'2026-11-30',state:'draft',error:null,
   documents:[{id:10,company:'Fricciones Valladolid',partner:'CHUY LEON NUEVO',total:145,origin:'S00004',state:'draft',name:null},
              {id:11,company:'Vafri',partner:'JULIO CESAR CORREA CALVILLO',total:70,origin:'S00005',state:'draft',name:null}],
   quotes:[{order:'S00001',customer:'CHUY LEON NUEVO',issuer:'Fricciones Valladolid',total:1,code:null}],rifNotes:[],pending:[]},
  {id:3,route:'MORELIA',week:'2026-11-30',state:'blocked',error:null,documents:[],quotes:[],rifNotes:[],
   pending:[{order:'S00009',customer:'Taller',issuer:null,total:50,code:'commercial_configuration_invalid'}]}]})));
 mount();
 const centro=await screen.findByRole('article',{name:'CENTRO semana 2026-11-30'});
 expect(within(centro).getByText('Borradores listos')).toBeTruthy();
 expect(within(centro).getByText('JULIO CESAR CORREA CALVILLO')).toBeTruthy();
 expect(within(centro).getByText(/Cotizaciones de Fricciones/).textContent).toContain('(1)');
 const morelia=screen.getByRole('article',{name:'MORELIA semana 2026-11-30'});
 expect(within(morelia).getByRole('alert').textContent).toContain('Documentos pendientes');
 expect(within(morelia).getByText(/Falta configuración comercial/)).toBeTruthy();
});

it('rechaza respuestas de otro acceso',async()=>{
 vi.stubGlobal('fetch',vi.fn(async()=>ok({schemaVersion:1,scope:{...scope,accessId:'otro'},role:'accounting',batches:[]})));
 mount();
 expect((await screen.findByRole('alert')).textContent).toContain('no válida');
});

const access={id:'grant:6',role:'accounting',companyId:'3',companyName:'Fricciones Valladolid',label:'Facturación',href:'/contabilidad',available:true};
it('confirma los borradores de su empresa y muestra qué datos fiscales faltan',async()=>{
 const posts:{url:string;body:Record<string,unknown>}[]=[];
 const doc=(id:number,companyId:string,company:string)=>({id,companyId,company,partner:'CHUY LEON NUEVO',total:145,origin:'S00004',state:'draft',name:null,paid:false,cfdi:null,uuid:null,cfdiError:null});
 vi.stubGlobal('fetch',vi.fn(async(url:string,init?:RequestInit)=>{
  if(url==='/portal/session')return ok({identityId:'i',name:'Ruth',identityKind:'employee',expiresAt:'2099-01-01T00:00:00Z',csrfToken:'csrf',accesses:[access],activeAccess:access});
  if(init?.method==='POST'){posts.push({url,body:JSON.parse(String(init.body))});return {ok:false,status:409,json:async()=>({code:'fiscal_data_missing',documents:[{id:'10',partner:'CHUY LEON NUEVO',errors:['El receptor CHUY LEON NUEVO no tiene RFC.']}]})} as Response;}
  return ok({schemaVersion:1,scope,role:'accounting',batches:[{id:2,route:'CENTRO',week:'2026-11-30',state:'draft',error:null,
   documents:[doc(10,'3','Fricciones Valladolid'),doc(11,'1','Vafri')],quotes:[],rifNotes:[],pending:[]}]});}));
 mount();
 const button=await screen.findByRole('button',{name:'Confirmar y timbrar 1 documento de mi empresa'});
 await act(async()=>{fireEvent.click(button);});
 expect(posts[0].url).toBe('/settlement/weekly-invoicing/2/confirm');
 expect(posts[0].body).toEqual({expectedScope:scope,documentIds:['10']});
 expect((await screen.findByText(/faltan datos fiscales/)).textContent).toBeTruthy();
 expect(screen.getByText(/no tiene RFC/)).toBeTruthy();
});
