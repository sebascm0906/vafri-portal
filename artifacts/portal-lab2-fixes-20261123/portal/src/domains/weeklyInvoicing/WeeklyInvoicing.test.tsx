import React from 'react';
import {afterEach,expect,it,vi} from 'vitest';
import {cleanup,render,screen,within} from '@testing-library/react';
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
