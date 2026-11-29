import React from 'react';
import {afterEach,expect,it,vi} from 'vitest';
import {act,cleanup,fireEvent,render,screen,within} from '@testing-library/react';
import {PortalScopeContext} from '@/auth/PortalGuard';
import {WeeklyCloseWorkspace} from './WeeklyCloseWorkspace';

const scope={identityId:'i',accessId:'a',companyId:'1'};
const access={id:'a',role:'management',companyId:'1',companyName:'VAFRI',label:'Gerencia',href:'/gerencia',available:true};
const session={identityId:'i',identityKind:'employee',name:'Gerencia prueba',expiresAt:'2099-01-01T00:00:00Z',csrfToken:'csrf',accesses:[access],activeAccess:access};
const base={loadId:'L1',routeId:'R1',routeName:'CENTRO · VAFRI · 2026-11-23',companyId:'1',sellerName:'Luis Ramírez',revision:2,
 expected:[{productId:'odoo-1',name:'Balata delantera FRT-0057',quantity:5},{productId:'odoo-2',name:'Balata trasera RTR-0112',quantity:8}],
 collections:{cashCents:0,transferCents:0,unappliedCount:0},manifestDigest:null,returnPickingId:null,
 events:[{action:'return_requested',actor:'Luis Ramírez',at:'2026-11-24T00:00:00Z',evidence:'Regreso'},{action:'difference',actor:'Ana Torres',at:'2026-11-24T01:00:00Z',evidence:'Conteo'}]};
const differences=[{productId:'odoo-1',expected:5,counted:4,difference:-1}];
const locked={...base,state:'difference',counts:[{productId:'odoo-1',quantity:4},{productId:'odoo-2',quantity:8}],differences,blockers:['stock_difference','not_received']};
const adjusted={...locked,state:'received',revision:3,blockers:[],returnPickingId:'10',events:[...base.events,{action:'adjusted',actor:'Gerencia prueba',at:'2026-11-24T02:00:00Z',evidence:'Faltó 1'}]};
const ok=(v:unknown)=>({ok:true,status:200,json:async()=>v}) as Response;
afterEach(()=>{cleanup();vi.unstubAllGlobals();});
const mount=(role:'management'|'accounting'='management')=>render(<PortalScopeContext.Provider value={scope}><WeeklyCloseWorkspace role={role}/></PortalScopeContext.Provider>);

it('Gerencia autoriza el ajuste de una diferencia de conteo con motivo',async()=>{
 let current:unknown=locked;const posts:{url:string;body:Record<string,unknown>}[]=[];
 vi.stubGlobal('fetch',vi.fn(async(url:string,init?:RequestInit)=>{
  if(url==='/portal/session')return ok(session);
  if(init?.method==='POST'){posts.push({url,body:JSON.parse(String(init.body))});current=adjusted;return ok(adjusted);}
  return ok({schemaVersion:1,scope,role:'management',dossiers:[current]});}));
 mount();
 expect((await screen.findByRole('alert')).textContent).toContain('Balata delantera FRT-0057: -1');
 expect(screen.getByRole('alert').textContent).toContain('autoriza el ajuste');
 fireEvent.change(screen.getByLabelText('Motivo de la autorización'),{target:{value:'Faltó 1 pieza'}});
 await act(async()=>{fireEvent.click(screen.getByRole('button',{name:'Autorizar ajuste'}));});
 expect(posts).toHaveLength(1);
 expect(posts[0].url).toBe('/settlement/weekly-close/L1/resolve');
 expect(posts[0].body).toMatchObject({expectedScope:scope,expectedRevision:2,evidence:'Faltó 1 pieza'});
 expect((await screen.findByRole('status')).textContent).toContain('Ajuste autorizado por Gerencia: Balata delantera FRT-0057 -1');
 expect(screen.queryByRole('button',{name:'Autorizar ajuste'})).toBeNull();
 const history=screen.getByText(/Historial/).closest('details')!;
 expect(within(history).getByText(/Ajuste autorizado por Gerencia · Gerencia prueba/)).toBeTruthy();
});

it('Gerencia revisa una operación tardía; Facturación sólo ve que Gerencia debe autorizar',async()=>{
 const late={...base,state:'received',counts:base.expected.map(p=>({productId:p.productId,quantity:p.quantity})),differences:[],blockers:['late_conflict']};
 vi.stubGlobal('fetch',vi.fn(async()=>ok({schemaVersion:1,scope,role:'management',dossiers:[late]})));
 mount();
 expect(await screen.findByRole('button',{name:'Marcar operación tardía como revisada'})).toBeTruthy();
 cleanup();
 vi.stubGlobal('fetch',vi.fn(async()=>ok({schemaVersion:1,scope,role:'accounting',dossiers:[locked]})));
 mount('accounting');
 expect((await screen.findByRole('alert')).textContent).toContain('Gerencia debe autorizar el ajuste');
 expect(screen.queryByRole('button',{name:/Autorizar ajuste|Cerrar semana/})).toBeNull();
});

it('el bloqueo de cobros coincide con el contador y el historial usa hora de México',async()=>{
 const open={...base,state:'return_requested',counts:[],differences:[],blockers:['unapplied_collections','not_received'],events:[{action:'return_requested',actor:'Luis Ramírez',at:'2026-11-27T18:36:48.000Z',evidence:'Regreso'}]};
 vi.stubGlobal('fetch',vi.fn(async()=>ok({schemaVersion:1,scope,role:'accounting',dossiers:[open,{...open,loadId:'L2',collections:{cashCents:5000,transferCents:0,unappliedCount:2}}]})));
 mount('accounting');
 const [first,second]=await screen.findAllByRole('article');
 expect(first.textContent).toContain('Cobros registrados sin aplicar: 0');
 expect(first.textContent).toContain('Hay ventas con saldo por cobrar');
 expect(first.textContent).not.toContain('Hay cobros sin aplicar');
 expect(second.textContent).toContain('Hay 2 cobros registrados sin aplicar');
 expect(first.textContent).toContain('27/11/2026 12:36');
 expect(first.textContent).not.toContain('T18:36');
});

it('muestra la empresa cerrada sin surtir',async()=>{
 vi.stubGlobal('fetch',vi.fn(async()=>ok({schemaVersion:1,scope,role:'management',dossiers:[],unsupplied:[{journeyId:'J7',routeName:'MORELIA · 2026-11-23',at:'2026-11-25T14:00:00.000Z',actor:'Gabriel Gutiérrez'}]})));
 mount();
 const section=await screen.findByRole('region',{name:'Cerrados sin surtir'});
 expect(section.textContent).toContain('MORELIA · 23/11/2026 · Sin surtir · cerrado el 25/11/2026 08:00 · Gabriel Gutiérrez');
});

it('rechaza un bloque sin surtir mal formado',async()=>{
 vi.stubGlobal('fetch',vi.fn(async()=>ok({schemaVersion:1,scope,role:'management',dossiers:[],unsupplied:[{journeyId:'J7'}]})));
 mount();
 expect((await screen.findByRole('alert')).textContent).toContain('No se pudo validar');
});

it('avisa del efectivo cobrado sin depositar sin bloquear el cierre',async()=>{
 vi.stubGlobal('fetch',vi.fn(async()=>ok({schemaVersion:1,scope,role:'accounting',dossiers:[],notices:[{code:'cash_not_deposited',cents:125050,count:3}]})));
 mount('accounting');
 const notice=await screen.findByLabelText('Efectivo sin depositar');
 expect(notice.textContent).toContain('Cobros aplicados sin depositar: 3');
 expect(notice.textContent).toContain('1,250.50');
});

it('rechaza un aviso mal formado',async()=>{
 vi.stubGlobal('fetch',vi.fn(async()=>ok({schemaVersion:1,scope,role:'accounting',dossiers:[],notices:[{code:'cash_not_deposited',cents:-1,count:1}]})));
 mount('accounting');
 expect((await screen.findByRole('alert')).textContent).toContain('No se pudo validar');
});
