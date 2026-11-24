import React from 'react';
import {it,expect,vi,afterEach} from 'vitest';
import {render,screen,fireEvent,waitFor,cleanup} from '@testing-library/react';
import {SupplyForm} from './Supply';
import {parsePortalSession} from '@/auth/portal-api';
afterEach(()=>{cleanup();localStorage.clear();vi.unstubAllGlobals();});
it('reviews quantities, blocks fractional pieces and submits only once',async()=>{
 const access={id:'supply:7',role:'supply',companyId:null,companyIds:['1'],assignmentId:7,companyName:'MEF',label:'Ruta prueba',href:'/vendedor/solicitudes',available:true};
 const session=parsePortalSession({identityId:'5',name:'Prueba',identityKind:'employee',expiresAt:'2099-01-01T00:00:00Z',csrfToken:'csrf',accesses:[access],activeAccess:access});
 Object.defineProperty(navigator,'locks',{configurable:true,value:{request:async(_key:string,work:()=>unknown)=>work()}});
 let writes=0;vi.stubGlobal('fetch',vi.fn(async(path:string,options:RequestInit)=>{
 let result:unknown;
 if(options.method==='POST'){writes++;expect(options.headers).toMatchObject({'X-Vafri-Assignment':'7','X-Vafri-Identity':'5'});const body=JSON.parse(options.body as string);result={...body,version:1,identityId:5,assignmentId:7,createdAt:'2026-11-12',state:'sent',executable:false,lines:body.lines.map((l:object)=>({...l,companyId:1}))};}
 else if(path.includes('preparation-status'))result={version:1,identityId:5,assignmentId:7,items:[],nextCursor:null};
 else if(path.includes('workspace'))result={version:1,identityId:5,assignmentId:7,routeName:'Ruta prueba',companyIds:[1]};
 else if(path.includes('products'))result={identityId:5,assignmentId:7,nextCursor:null,items:[{id:9,name:'Remache prueba',code:'R',uom:'pieza',rounding:1,companyId:1}]};
 else result={items:[],nextCursor:null};
 return {ok:true,status:200,json:async()=>result};
 }));
 render(<SupplyForm session={session}/>);
 const input=await screen.findByLabelText('Cantidad de Remache prueba');
 expect(screen.getByRole('region',{name:'Preparación de Almacén'})).toBeTruthy();
 fireEvent.change(input,{target:{value:'1.5'}});fireEvent.click(screen.getByText('Enviar solicitud'));
 await screen.findByRole('alert');expect(writes).toBe(0);
 fireEvent.change(input,{target:{value:'12'}});
 expect(screen.getAllByText('Remache prueba')).toHaveLength(2);
 const send=screen.getByText('Enviar solicitud');fireEvent.click(send);fireEvent.click(send);
 await screen.findByText('Solicitud registrada');expect(writes).toBe(1);
 fireEvent.click(screen.getByText('Preparar otra solicitud'));
 await waitFor(()=>expect(screen.getByText('Resumen')).toBeTruthy());
});
it('legacy read-only form cannot create a fresh request',async()=>{
 const access={id:'supply:7',role:'supply',companyId:null,companyIds:['1'],assignmentId:7,companyName:'MEF',label:'Ruta',href:'/vendedor/solicitudes',available:true};
 const session=parsePortalSession({identityId:'5',name:'Prueba',identityKind:'employee',expiresAt:'2099-01-01T00:00:00Z',csrfToken:'csrf',accesses:[access],activeAccess:access});
 vi.stubGlobal('fetch',vi.fn(async(path:string)=>({ok:true,status:200,json:async()=>path.includes('workspace')?{version:1,identityId:5,assignmentId:7,routeName:'Ruta',companyIds:[1]}:path.includes('products')?{identityId:5,assignmentId:7,nextCursor:null,items:[{id:9,name:'P',code:'P',uom:'unidad',rounding:1,companyId:1}]}:{version:1,identityId:5,assignmentId:7,nextCursor:null,items:[]}})));
 render(<SupplyForm session={session} readOnly/>);const qty=await screen.findByLabelText('Cantidad de P');fireEvent.change(qty,{target:{value:'2'}});expect(screen.getByText('Enviar solicitud')).toHaveProperty('disabled',true);
});
