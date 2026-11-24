import React from 'react';
import {act,cleanup,fireEvent,render,screen,within} from '@testing-library/react';
import {afterEach,expect,it,vi} from 'vitest';
import {PortalScopeContext} from '@/auth/PortalGuard';
import {RoutePlanner} from './RoutePlanner';

vi.mock('@/auth/portal-api',()=>({PortalApi:class{async restore(){return{identityId:'e',csrfToken:'csrf',activeAccess:{id:'g',companyId:'1',role:'management'}};}}}));
const scope={identityId:'e',accessId:'g',companyId:'1'};
const echo={identityId:'e',accessId:'g',companyId:'1',role:'management',companyName:'Vafri'};
const by={'0':2,'1':0,'2':0,'3':0,'4':0,'5':0,'6':0};
const summary={id:'4',code:'CENTRO',name:'Centro',sellerName:'Francisco Méndez',companies:['MEF','Vafri'],revision:3,total:3,unassigned:1,byDay:by};
const line=(id:string,name:string,weekday:string|null)=>({id,name,city:'Morelia',address:'Calle '+id,weekday,authorizedHere:true});
const detail=(extra={})=>({...echo,route:{...summary,lines:[line('1','Abarrotes Uno','0'),line('2','Bodega Dos','0'),line('3','Casa Tres',null)],history:[],...extra}});
const ok=(d:unknown)=>({ok:true,status:200,json:async()=>d});
const view=()=><PortalScopeContext.Provider value={scope}><RoutePlanner/></PortalScopeContext.Provider>;
afterEach(()=>{cleanup();vi.unstubAllGlobals();});

async function open(fetcher:ReturnType<typeof vi.fn>){
 vi.stubGlobal('fetch',fetcher);render(view());
 fireEvent.click(await screen.findByRole('button',{name:/Centro/}));
 await screen.findByRole('heading',{name:'Centro'});
}

it('lista rutas con conteos por día y rechaza respuestas de otro acceso',async()=>{
 vi.stubGlobal('fetch',vi.fn(async()=>ok({...echo,routes:[summary]})));render(view());
 const card=await screen.findByRole('button',{name:/Centro/});
 expect(card.textContent).toContain('3 clientes · 1 sin día · Lun 2');
 cleanup();vi.stubGlobal('fetch',vi.fn(async()=>ok({...echo,accessId:'otro',routes:[summary]})));render(view());
 expect((await screen.findByRole('alert')).textContent).toContain('No fue posible');
});

it('asigna día, reordena, agrega y guarda con encabezados de alcance y reintento idéntico',async()=>{
 let posted='';let attempts=0;
 const fetcher=vi.fn(async(url:string,init?:RequestInit)=>{
  if(url.endsWith('/save')){attempts++;if(attempts===1){posted=String(init!.body);throw new Error('network');}
   expect(init!.body).toBe(posted);expect(init!.headers).toMatchObject({'X-Vafri-CSRF':'csrf','X-Vafri-Identity':'e','X-Vafri-Access':'g','X-Vafri-Company':'1'});
   return ok({change:{},route:summary});}
  if(url.includes('/candidates'))return ok({...echo,customers:[{id:'9',name:'Dulcería Nueve',city:'Uruapan',address:'',otherRoutes:['MORELIA']}]});
  if(url.startsWith('/portal/route-plans/4'))return ok(detail());
  return ok({...echo,routes:[summary]});});
 await open(fetcher);
 expect((screen.getByRole('button',{name:'Sin cambios'}) as HTMLButtonElement).disabled).toBe(true);
 // Casa Tres (sin día) → Lunes
 fireEvent.change(screen.getByLabelText('Día de Casa Tres'),{target:{value:'0'}});
 fireEvent.click(screen.getByRole('button',{name:'Lunes (3)'}));
 fireEvent.click(screen.getByRole('button',{name:'Subir Bodega Dos'}));
 fireEvent.change(screen.getByLabelText('Agregar cliente a Lunes'),{target:{value:'dulce'}});
 await act(async()=>{fireEvent.click(screen.getByRole('button',{name:'Buscar'}));});
 const candidate=await screen.findByRole('button',{name:/Dulcería Nueve/});
 expect(candidate.textContent).toContain('También en MORELIA');
 fireEvent.click(candidate);
 const items=within(screen.getByRole('region',{name:'Clientes · Lunes'})).getAllByRole('listitem').map(li=>li.textContent);
 expect(items[0]).toContain('Bodega Dos');expect(items[3]).toContain('Dulcería Nueve');
 expect((screen.getByRole('button',{name:'Generar y publicar semana'}) as HTMLButtonElement).disabled).toBe(true);
 await act(async()=>{fireEvent.click(screen.getByRole('button',{name:'Guardar cambios'}));});
 expect(JSON.parse(posted)).toMatchObject({expectedRevision:3,reason:'',lines:[{customerId:'2',weekday:'0'},{customerId:'1',weekday:'0'},{customerId:'3',weekday:'0'},{customerId:'9',weekday:'0'}]});
 await act(async()=>{fireEvent.click(screen.getByRole('button',{name:'Reintentar mismo cambio'}));});
 expect((await screen.findByRole('status')).textContent).toContain('Ruta guardada');
});

it('subir y bajar sin cambio real no marca cambios; conflicto pide recargar',async()=>{
 const fetcher=vi.fn(async(url:string)=>url.endsWith('/save')?{ok:false,status:409,json:async()=>({code:'revision_conflict'})}:ok(url.startsWith('/portal/route-plans/4')?detail():{...echo,routes:[summary]}));
 await open(fetcher);
 fireEvent.click(screen.getByRole('button',{name:'Lunes (2)'}));
 fireEvent.click(screen.getByRole('button',{name:'Subir Bodega Dos'}));
 fireEvent.click(screen.getByRole('button',{name:'Subir Abarrotes Uno'}));
 expect((screen.getByRole('button',{name:'Sin cambios'}) as HTMLButtonElement).disabled).toBe(true);
 fireEvent.click(screen.getByRole('button',{name:'Quitar Abarrotes Uno de la ruta'}));
 await act(async()=>{fireEvent.click(screen.getByRole('button',{name:'Guardar cambios'}));});
 expect((await screen.findByRole('alert')).textContent).toContain('Recarga');
 expect(screen.getByRole('button',{name:'Recargar ruta'})).toBeTruthy();
});

it('publica la semana y explica el resultado por empresa',async()=>{
 let sent:Record<string,unknown>={};
 const fetcher=vi.fn(async(url:string,init?:RequestInit)=>{
  if(url.endsWith('/publish')){sent=JSON.parse(String(init!.body));return ok({publication:{companies:[
   {company:'MEF',status:'seller_app_missing',seller:'Francisco Méndez'},{company:'Vafri',status:'waiting_load',stops:12}]}});}
  return ok(url.startsWith('/portal/route-plans/4')?detail():{...echo,routes:[summary]});});
 await open(fetcher);
 fireEvent.change(screen.getByLabelText('Semana que inicia el lunes'),{target:{value:'2026-11-23'}});
 await act(async()=>{fireEvent.click(screen.getByRole('button',{name:'Generar y publicar semana'}));});
 expect(sent).toMatchObject({expectedRevision:3,weekStart:'2026-11-23'});
 const results=await screen.findByRole('list',{name:'Resultado por empresa'});
 expect(results.textContent).toContain('Francisco Méndez no tiene la app de vendedor activa');
 expect(results.textContent).toContain('Semana generada (12 visitas). Falta la carga del vendedor');
});
