import React from 'react';
import {act,cleanup,fireEvent,render,screen,within} from '@testing-library/react';
import {afterEach,beforeEach,expect,it,vi} from 'vitest';
import {PortalScopeContext} from '@/auth/PortalGuard';
import {SellerSales} from './SellerSales';

vi.mock('@/auth/portal-api',()=>({PortalApi:class{async restore(){return{identityId:'e',csrfToken:'csrf',activeAccess:{id:'seller:9',companyId:'2',role:'seller'}};}}}));
const scope={identityId:'e',accessId:'seller:9',companyId:'2'};
const echo={identityId:'e',accessId:'seller:9',companyId:'2',companyName:'VAFRI',sellerName:'Luis Ramírez'};
const SALE='5a06bac1-70c3-4a0f-a7a7-9b1dcc0c9d95';
const sale=(extra={})=>({id:'5',name:'S00005',customer:'Servicio Automotriz Tarímbaro',total:486,state:'sale',createdAt:'2026-11-23 22:07:51',
 lines:[{product:'Balata delantera FRT-0057',quantity:2,total:486}],operationId:SALE,totalCents:48600,collection:null,returnedCollections:0,delivered:false,...extra});
const workspace=(sales:unknown[])=>({...echo,state:'ready',load:{id:'L1',routeKey:'CENTRO',routeDate:'2026-11-23',state:'departed'},customers:[],products:[],sales});
const ok=(d:unknown)=>({ok:true,status:200,json:async()=>d});
const view=()=><PortalScopeContext.Provider value={scope}><SellerSales/></PortalScopeContext.Provider>;

beforeEach(()=>{
 window.history.replaceState(null,'','/vendedor/ventas#ventas');
 // jsdom has no canvas: a minimal 2D context and a fixed PNG.
 const g={fillRect:vi.fn(),beginPath:vi.fn(),moveTo:vi.fn(),lineTo:vi.fn(),stroke:vi.fn(),fillStyle:'',lineWidth:1,lineCap:'',lineJoin:'',strokeStyle:''};
 vi.spyOn(HTMLCanvasElement.prototype,'getContext').mockReturnValue(g as unknown as CanvasRenderingContext2D);
 vi.spyOn(HTMLCanvasElement.prototype,'toDataURL').mockReturnValue('data:image/png;base64,iVBORw0KGgo=');
});
afterEach(()=>{cleanup();vi.unstubAllGlobals();vi.restoreAllMocks();});

function sign(group:HTMLElement,name='Juan Pérez'){
 fireEvent.change(within(group).getByLabelText(/Nombre de quien/),{target:{value:name}});
 const pad=within(group).getByRole('img',{name:/Firma de quien/});
 fireEvent.pointerDown(pad,{clientX:5,clientY:5,pointerId:1});fireEvent.pointerMove(pad,{clientX:40,clientY:30,pointerId:1});fireEvent.pointerUp(pad,{pointerId:1});
}

it('cobra de contado sin firma (sólo se da de recibido) y reintenta exactamente el mismo cobro',async()=>{
 const posted:string[]=[];
 const fetcher=vi.fn(async(url:string,init?:RequestInit)=>{
  if(url==='/portal/seller/collections'){posted.push(String(init!.body));if(posted.length===1)throw new Error('network');
   return ok({result:{code:'ok'},sales:[sale({collection:{state:'pending',method:'cash',operationId:'c1'}})]});}
  return ok(workspace([sale()]));});
 vi.stubGlobal('fetch',fetcher);render(view());
 expect(await screen.findByText('Pendiente de cobro y entrega')).toBeTruthy();
 fireEvent.click(screen.getByRole('button',{name:'Cobrar $486.00'}));
 const group=screen.getByRole('group',{name:'Cobro de S00005'});
 const confirm=within(group).getByRole('button',{name:'Dar de recibido el cobro'}) as HTMLButtonElement;
 expect(within(group).queryByRole('img',{name:/Firma/})).toBeNull();
 expect(confirm.disabled).toBe(false);
 await act(async()=>{fireEvent.click(confirm);});
 expect((await within(group).findByRole('alert')).textContent).toContain('no se duplicará');
 await act(async()=>{fireEvent.click(within(group).getByRole('button',{name:'Reintentar'}));});
 expect(posted).toHaveLength(2);expect(posted[1]).toBe(posted[0]);
 const body=JSON.parse(posted[0]);
 expect(body).toMatchObject({saleOperationId:SALE,method:'cash',expectedTotalCents:48600});
 expect(body).not.toHaveProperty('signature');
 expect(body.createdAt).toMatch(/\.000Z$/);
 expect(await screen.findByText('Cobrada (efectivo) · pendiente de entregar')).toBeTruthy();
 expect(screen.getByRole('button',{name:'Entregar mercancía'})).toBeTruthy();
 const headers=(fetcher.mock.calls.find(c=>c[0]==='/portal/seller/collections')![1]!.headers) as Record<string,string>;
 expect(headers).toMatchObject({'X-Vafri-CSRF':'csrf','X-Vafri-Access':'seller:9','X-Vafri-Company':'2'});
});

it('la transferencia exige referencia y comprobante',async()=>{
 vi.stubGlobal('fetch',vi.fn(async()=>ok(workspace([sale()]))));render(view());
 fireEvent.click(await screen.findByRole('button',{name:'Cobrar $486.00'}));
 const group=screen.getByRole('group',{name:'Cobro de S00005'});
 fireEvent.click(within(group).getByLabelText('Transferencia'));
 const confirm=within(group).getByRole('button',{name:'Dar de recibido el cobro'}) as HTMLButtonElement;
 expect(confirm.disabled).toBe(true);
 fireEvent.change(within(group).getByLabelText('Referencia de la transferencia'),{target:{value:'SPEI 1'}});
 expect(confirm.disabled).toBe(true);
 const file=new File([new Uint8Array([137,80,78,71])],'p.png',{type:'image/png'});
 await act(async()=>{fireEvent.change(within(group).getByLabelText(/Comprobante/),{target:{files:[file]}});});
 expect(await within(group).findByText('Comprobante adjunto.')).toBeTruthy();
 expect(confirm.disabled).toBe(false);
});

it('entrega después del cobro y explica el cierre semanal',async()=>{
 const posted:string[]=[];
 vi.stubGlobal('fetch',vi.fn(async(url:string,init?:RequestInit)=>{
  if(url==='/portal/seller/deliveries'){posted.push(String(init!.body));return ok({result:{operationId:'x',status:'requires_review',code:'weekly_close_conflict',httpStatus:409},sales:null});}
  return ok(workspace([sale({collection:{state:'applied',method:'cash',operationId:'c1'}})]));}));
 render(view());
 fireEvent.click(await screen.findByRole('button',{name:'Entregar mercancía'}));
 const group=screen.getByRole('group',{name:'Entrega de S00005'});
 expect(within(group).getByText('2 × Balata delantera FRT-0057')).toBeTruthy();
 await act(async()=>{fireEvent.click(within(group).getByRole('button',{name:'Dar de recibido la entrega'}));});
 expect(JSON.parse(posted[0])).toMatchObject({saleOperationId:SALE});
 expect(JSON.parse(posted[0])).not.toHaveProperty('signature');
 expect(JSON.parse(posted[0])).not.toHaveProperty('method');
 expect((await within(group).findByRole('alert')).textContent).toContain('ya está en cierre');
});

it('sin datos de cobro (servidor anterior) no muestra acciones; entregada y aplicada queda cerrada',async()=>{
 const legacy={id:'1',name:'S00001',customer:'X',total:10,state:'sale',createdAt:'2026-11-23 22:00:00',lines:[]};
 vi.stubGlobal('fetch',vi.fn(async()=>ok(workspace([legacy,sale({id:'4',name:'S00004',delivered:true,collection:{state:'applied',method:'cash',operationId:'c'}})]))));
 render(view());
 expect(await screen.findByText('Entregada · cobro aplicado por Facturación')).toBeTruthy();
 expect(screen.queryByRole('button',{name:/Cobrar|Entregar/})).toBeNull();
});

it('venta a crédito: se entrega con firma del cliente sin cobro previo',async()=>{
 const posted:string[]=[];
 vi.stubGlobal('fetch',vi.fn(async(url:string,init?:RequestInit)=>{
  if(url==='/portal/seller/deliveries'){posted.push(String(init!.body));return ok({result:{code:'ok'},sales:[sale({paymentMode:'credit',delivered:true})]});}
  return ok(workspace([sale({paymentMode:'credit'})]));}));
 render(view());
 expect(await screen.findByText('Venta a crédito · pendiente de entregar con firma')).toBeTruthy();
 expect(screen.queryByRole('button',{name:/Cobrar/})).toBeNull();
 fireEvent.click(screen.getByRole('button',{name:'Entregar mercancía'}));
 const group=screen.getByRole('group',{name:'Entrega de S00005'});
 const confirm=within(group).getByRole('button',{name:'Confirmar entrega firmada'}) as HTMLButtonElement;
 expect(confirm.disabled).toBe(true);
 sign(group,'Encargado');expect(confirm.disabled).toBe(false);
 await act(async()=>{fireEvent.click(confirm);});
 expect(JSON.parse(posted[0])).toMatchObject({saleOperationId:SALE,signature:{signerName:'Encargado',imageData:'iVBORw0KGgo='}});
 expect(await screen.findByText('Entregada a crédito · Facturación cobra la factura')).toBeTruthy();
});
