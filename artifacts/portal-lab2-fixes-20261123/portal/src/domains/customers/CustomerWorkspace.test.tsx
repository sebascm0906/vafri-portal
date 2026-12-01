import React from 'react';
import {act,cleanup,fireEvent,render,screen,waitFor} from '@testing-library/react';
import {afterEach,expect,it,vi} from 'vitest';
import {PortalScopeContext} from '@/auth/PortalGuard';
import {CustomerWorkspace} from './CustomerWorkspace';

vi.mock('@/auth/portal-api',()=>({PortalApi:class{async restore(){return{identityId:'e',csrfToken:'csrf',activeAccess:{id:'s',companyId:'2',role:'accounting'}};}}}));
const scope={identityId:'e',accessId:'s',companyId:'2'};
const echo={identityId:'e',accessId:'s',companyId:'2',role:'accounting',canEditOperational:true};
const row={id:'7',name:'Cliente en ruta',fiscalName:'',rfc:'',phone:'4431234567',mobile:'',city:'Morelia'};
const field=(key:string,label:string,value='')=>({key,label,maxLength:200,value});
function detail(fiscalEditable=true,companies=[{id:'1',name:'Vafri'},{id:'2',name:'MEF'}],history:unknown[]=[]){
 return {...echo,canEditFiscal:fiscalEditable,customer:{...row,authorizedCompanies:companies,history,
  groups:{operational:{revision:'r-op',editable:true,fields:[field('phone','Teléfono','4431234567'),field('vafri_route_notes','Notas de ruta')]},
          fiscal:{revision:'r-fi',editable:fiscalEditable,fields:[field('vafri_fiscal_name','Razón social'),field('vat','RFC')]}}}};
}
const list=(extra={})=>({...echo,canEditFiscal:true,companyName:'MEF',customers:[row],nextOffset:null,total:1,...extra});
const ok=(data:unknown)=>({ok:true,status:200,json:async()=>data});
const view=()=><PortalScopeContext.Provider value={scope}><CustomerWorkspace/></PortalScopeContext.Provider>;
afterEach(()=>{cleanup();vi.unstubAllGlobals();});

async function openFile(fetcher:ReturnType<typeof vi.fn>){
 vi.stubGlobal('fetch',fetcher);render(view());
 fireEvent.click(await screen.findByRole('button',{name:/Cliente en ruta/}));
 await screen.findByRole('heading',{name:'Cliente en ruta'});
}

it('lista clientes del alcance y rechaza respuestas de otro acceso',async()=>{
 vi.stubGlobal('fetch',vi.fn(async()=>ok(list({accessId:'otro'}))));render(view());
 expect((await screen.findByRole('alert')).textContent).toContain('No fue posible');
 expect(screen.queryByText('Cliente en ruta')).toBeNull();
});

it('muestra la ficha con aviso de varias empresas y edita con historial y reintento del mismo cambio',async()=>{
 let posted='';let attempts=0;
 const fetcher=vi.fn(async(url:string,init?:RequestInit)=>{
  if(url.startsWith('/portal/customers/7/update')){
   attempts++;if(attempts===1){posted=String(init!.body);throw new Error('network');}
   expect(init!.body).toBe(posted);
   expect(init!.headers).toMatchObject({'X-Vafri-CSRF':'csrf','X-Vafri-Identity':'e','X-Vafri-Access':'s','X-Vafri-Company':'2'});
   return ok({change:{appliesToCompanies:['MEF','Vafri']}});}
  if(url.startsWith('/portal/customers/7'))return ok(detail());
  return ok(list());});
 await openFile(fetcher);
 expect(screen.getByRole('note').textContent).toContain('Vafri, MEF');
 fireEvent.click(screen.getAllByRole('button',{name:'Editar'})[0]);
 fireEvent.change(screen.getByLabelText('Teléfono'),{target:{value:'4439990000'}});
 const save=screen.getByRole('button',{name:'Guardar cambios'});
 expect((save as HTMLButtonElement).disabled).toBe(true);
 fireEvent.change(screen.getByLabelText('Motivo del cambio'),{target:{value:'Confirmado por teléfono'}});
 await act(async()=>{fireEvent.click(screen.getByRole('button',{name:'Guardar cambios'}));});
 expect(await screen.findByRole('alert')).toBeTruthy();
 const body=JSON.parse(posted);
 expect(body).toMatchObject({group:'operational',expectedRevision:'r-op',reason:'Confirmado por teléfono',values:{phone:'4439990000',vafri_route_notes:''}});
 await act(async()=>{fireEvent.click(screen.getByRole('button',{name:'Reintentar mismo cambio'}));});
 expect((await screen.findByRole('status')).textContent).toContain('Aplica en MEF, Vafri');
});

it('sin permiso fiscal no ofrece editar datos fiscales',async()=>{
 await openFile(vi.fn(async(url:string)=>ok(url.startsWith('/portal/customers/7')?detail(false,[{id:'2',name:'MEF'}]):list())));
 expect(screen.getAllByRole('button',{name:'Editar'})).toHaveLength(1);
 expect(screen.queryByRole('note')).toBeNull();
});

it('ante conflicto pide recargar y no reintenta; muestra validaciones del servidor',async()=>{
 let status=409,code='revision_conflict';
 const fetcher=vi.fn(async(url:string)=>{
  if(url.includes('/update'))return {ok:false,status,json:async()=>({code})};
  return ok(url.startsWith('/portal/customers/7')?detail():list());});
 await openFile(fetcher);
 fireEvent.click(screen.getAllByRole('button',{name:'Editar'})[1]);
 fireEvent.change(screen.getByLabelText('RFC'),{target:{value:'MAL'}});
 fireEvent.change(screen.getByLabelText('Motivo del cambio'),{target:{value:'Constancia'}});
 status=422;code='invalid_rfc';
 await act(async()=>{fireEvent.click(screen.getByRole('button',{name:'Guardar cambios'}));});
 expect((await screen.findByRole('alert')).textContent).toContain('RFC no tiene un formato válido');
 status=409;code='revision_conflict';
 await act(async()=>{fireEvent.click(screen.getByRole('button',{name:'Guardar cambios'}));});
 await waitFor(()=>expect(screen.getByRole('alert').textContent).toContain('Recarga la ficha'));
 expect((screen.getByRole('button',{name:'Guardar cambios'}) as HTMLButtonElement).disabled).toBe(true);
});

it('muestra el historial con antes, después, quién y motivo',async()=>{
 const history=[{id:'h1',group:'fiscal',changes:[{field:'vat',label:'RFC',before:'',after:'CER010101AB1'}],reason:'Constancia fiscal',actorName:'Ana López',role:'management',companyName:'MEF',createdAt:'2026-11-18 10:00:00',appliesToCompanies:['MEF']}];
 await openFile(vi.fn(async(url:string)=>ok(url.startsWith('/portal/customers/7')?detail(true,[{id:'2',name:'MEF'}],history):list())));
 const item=screen.getByText(/Ana López/).closest('li')!;
 expect(item.textContent).toContain('Gerencia');
 expect(item.textContent).toContain('CER010101AB1');
 expect(item.textContent).toContain('Motivo: Constancia fiscal');
});

it('oculta el panel de política comercial mientras la bandera de activación está apagada',async()=>{
 const seen:string[]=[];
 await openFile(vi.fn(async(url:string)=>{seen.push(url);return url.startsWith('/portal/customers/7')?ok(detail()):ok(list());}));
 expect(screen.queryByText(/Política comercial/)).toBeNull();
 expect(seen.some(u=>u.includes('/commercial-policy'))).toBe(false);
});

it('muestra el panel de política comercial sólo con la bandera de activación encendida',async()=>{
 vi.stubEnv('NEXT_PUBLIC_COMMERCIAL_POLICY_PANEL','1');
 try{
  const seen:string[]=[];
  await openFile(vi.fn(async(url:string)=>{seen.push(url);if(url.includes('/commercial-policy'))return {ok:false,status:403,json:async()=>({code:'forbidden'})};return url.startsWith('/portal/customers/7')?ok(detail()):ok(list());}));
  await waitFor(()=>expect(seen.some(u=>u.includes('/commercial-policy'))).toBe(true));
 }finally{vi.unstubAllEnvs();}
});
