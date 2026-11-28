import React from 'react';
import {act,cleanup,fireEvent,render,screen,within} from '@testing-library/react';
import {afterEach,beforeEach,expect,it,vi} from 'vitest';
import {PortalScopeContext} from '@/auth/PortalGuard';
import {SellerSales} from './SellerSales';
import {lineCents,maxDiscount} from './contract';

vi.mock('@/auth/portal-api',()=>({PortalApi:class{async restore(){return{identityId:'e',csrfToken:'csrf',activeAccess:{id:'seller:9',companyId:'2',role:'seller'}};}}}));
const scope={identityId:'e',accessId:'seller:9',companyId:'2'};
const echo={identityId:'e',accessId:'seller:9',companyId:'2',companyName:'MEF',sellerName:'Francisco Méndez'};
const customer=(id:string,name:string,extra={})=>({id,name,address:'Calle 1, Morelia',scheduledDate:'2026-11-23',sequence:1,kind:'scheduled',priceList:'Lista A',accountState:'Al corriente',agingState:'green',
 cashAllowed:true,cashReason:'authorized',discountsAllowed:true,prices:[{productId:'p1',unitPrice:125,minimumGross:'110.001'},{productId:'p2',unitPrice:10.5,minimumGross:'9'}],...extra});
const workspace=(extra={})=>({...echo,state:'ready',load:{id:'L1',routeKey:'CENTRO',routeDate:'2026-11-23',state:'departed'},
 customers:[customer('partner:1','Refaccionaria Méndez'),customer('partner:2','Taller Moroso',{cashAllowed:false,cashReason:'overdue_balance',scheduledDate:'2026-11-24'})],
 products:[{id:'p1',sku:'VFC-1',name:'Pasta clutch VFC',loaded:10,available:3},{id:'p2',sku:'TAC-9',name:'Tacón 9',loaded:5,available:5}],sales:[],...extra});
const ok=(d:unknown)=>({ok:true,status:200,json:async()=>d});
const view=()=><PortalScopeContext.Provider value={scope}><SellerSales/></PortalScopeContext.Provider>;
beforeEach(()=>window.history.replaceState(null,'','/vendedor/ventas'));
afterEach(()=>{cleanup();vi.unstubAllGlobals();});

it('agrupa clientes por día y bloquea a quien no puede comprar de contado',async()=>{
 vi.stubGlobal('fetch',vi.fn(async()=>ok(workspace())));render(view());
 const monday=await screen.findByRole('region',{name:'Lunes 23/11'});
 expect(within(monday).getByRole('button',{name:/Refaccionaria Méndez/})).toBeTruthy();
 const blocked=within(screen.getByRole('region',{name:'Martes 24/11'})).getByRole('button',{name:/Taller Moroso/});
 expect((blocked as HTMLButtonElement).disabled).toBe(true);
 expect(blocked.textContent).toContain('Saldo vencido');
});

it('explica cuando la carga no ha salido y rechaza respuestas de otro acceso',async()=>{
 vi.stubGlobal('fetch',vi.fn(async()=>ok({...echo,state:'not_departed',load:{id:'L1',routeKey:'CENTRO',routeDate:'2026-11-23',state:'preparing'},customers:[],products:[],sales:[]})));
 render(view());expect((await screen.findByText(/todavía no ha salido/)).textContent).toBeTruthy();
 cleanup();vi.stubGlobal('fetch',vi.fn(async()=>ok({...workspace(),accessId:'otro'})));render(view());
 expect((await screen.findByRole('alert')).textContent).toContain('No fue posible');
});

it('arma la venta con el mismo redondeo que el servidor, confirma y reintenta idéntico',async()=>{
 let posted='';let attempts=0;
 const fetcher=vi.fn(async(url:string,init?:RequestInit)=>{
  if(url==='/portal/seller/sales'){attempts++;if(attempts===1){posted=String(init!.body);throw new Error('network');}
   expect(init!.body).toBe(posted);
   expect(init!.headers).toMatchObject({'X-Vafri-CSRF':'csrf','X-Vafri-Identity':'e','X-Vafri-Access':'seller:9','X-Vafri-Company':'2'});
   return ok({result:{code:'ok',status:'confirmed',orderName:'S00042'},sales:[]});}
  return ok(workspace());});
 vi.stubGlobal('fetch',fetcher);render(view());
 fireEvent.click(await screen.findByRole('button',{name:/Refaccionaria Méndez/}));
 fireEvent.change(screen.getByLabelText('Cantidad de Pasta clutch VFC'),{target:{value:'9'}});
 expect((screen.getByLabelText('Cantidad de Pasta clutch VFC') as HTMLInputElement).value).toBe('3');
 fireEvent.change(screen.getByLabelText('Cantidad de Tacón 9'),{target:{value:'3'}});
 fireEvent.change(screen.getByLabelText('Descuento de Tacón 9'),{target:{value:'5'}});
 const expected=lineCents(125,0,3)+lineCents(10.5,5,3);
 expect(expected).toBe(37500+2993);
 fireEvent.click(screen.getByRole('button',{name:'Revisar y confirmar'}));
 await act(async()=>{fireEvent.click(screen.getByRole('button',{name:'Confirmar venta'}));});
 expect(await screen.findByRole('alert')).toBeTruthy();
 expect(JSON.parse(posted)).toMatchObject({customerId:'partner:1',expectedTotalCents:expected,
  lines:[{productId:'p1',quantity:3,discount:0},{productId:'p2',quantity:3,discount:5}]});
 await act(async()=>{fireEvent.click(screen.getByRole('button',{name:'Reintentar misma venta'}));});
 expect((await screen.findByRole('status')).textContent).toContain('S00042');
});

it('muestra el motivo cuando el servidor rechaza la venta',async()=>{
 const fetcher=vi.fn(async(url:string)=>url==='/portal/seller/sales'?ok({result:{code:'stock_insufficient',status:'requires_review'},sales:null}):ok(workspace()));
 vi.stubGlobal('fetch',fetcher);render(view());
 fireEvent.click(await screen.findByRole('button',{name:/Refaccionaria Méndez/}));
 fireEvent.change(screen.getByLabelText('Cantidad de Tacón 9'),{target:{value:'1'}});
 fireEvent.click(screen.getByRole('button',{name:'Revisar y confirmar'}));
 await act(async()=>{fireEvent.click(screen.getByRole('button',{name:'Confirmar venta'}));});
 expect((await screen.findByRole('alert')).textContent).toContain('No hay suficiente mercancía');
});

it('explica por qué no se pueden mezclar clutch y miscelánea en la misma venta',async()=>{
 const fetcher=vi.fn(async(url:string)=>url==='/portal/seller/sales'?ok({result:{code:'mixed_request_classes',status:'requires_review'},sales:null}):ok(workspace()));
 vi.stubGlobal('fetch',fetcher);render(view());
 fireEvent.click(await screen.findByRole('button',{name:/Refaccionaria Méndez/}));
 fireEvent.change(screen.getByLabelText('Cantidad de Pasta clutch VFC'),{target:{value:'1'}});
 fireEvent.change(screen.getByLabelText('Cantidad de Tacón 9'),{target:{value:'1'}});
 fireEvent.click(screen.getByRole('button',{name:'Revisar y confirmar'}));
 await act(async()=>{fireEvent.click(screen.getByRole('button',{name:'Confirmar venta'}));});
 const alert=(await screen.findByRole('alert')).textContent;
 expect(alert).toContain('No se pueden mezclar');
 expect(alert).not.toContain('Puedes reintentar');
});

it('solo ofrece descuentos que respetan el precio mínimo',async()=>{
 expect(maxDiscount(100,'85')).toBe(15);expect(maxDiscount(125,'110.001')).toBe(11);expect(maxDiscount(10.5,'9')).toBe(14);expect(maxDiscount(100,'120')).toBe(0);expect(maxDiscount(100,'')).toBe(19);
 vi.stubGlobal('fetch',vi.fn(async()=>ok(workspace())));render(view());
 fireEvent.click(await screen.findByRole('button',{name:/Refaccionaria Méndez/}));
 const select=screen.getByLabelText('Descuento de Pasta clutch VFC') as HTMLSelectElement;
 expect(Array.from(select.options).map(o=>o.value).at(-1)).toBe('11');
 expect(screen.getByText('Máx. 11% por precio mínimo')).toBeTruthy();
});

it('lista las ventas de la carga',async()=>{
 window.history.replaceState(null,'','/vendedor/ventas#ventas');
 vi.stubGlobal('fetch',vi.fn(async()=>ok(workspace({sales:[{id:'1',name:'S00042',customer:'Refaccionaria Méndez',total:405.93,state:'sale',createdAt:'2026-11-23 15:00:00',lines:[{product:'Pasta clutch VFC',quantity:3,total:375}]}]}))));
 render(view());
 expect((await screen.findByText('S00042')).closest('li')!.textContent).toContain('3 × Pasta clutch VFC');
});

it('envía con o sin factura (por omisión la del cliente) y muestra el documento de cada venta',async()=>{
 let posted='';
 const sale={id:'7',name:'S00007',customer:'Refaccionaria Méndez',total:125,state:'sale',createdAt:'2026-11-23 10:00:00',lines:[{product:'Pasta clutch VFC',quantity:1,total:125}],
  document:{kind:'rif_note',label:'Nota de venta del RIF',invoiceRequested:false,issuer:'Julio César Correa Calvillo',pendingCode:null}};
 const pending={...sale,id:'8',name:'S00008',document:{kind:'pending',label:'Documento pendiente',invoiceRequested:true,issuer:null,pendingCode:'commercial_configuration_invalid'}};
 vi.stubGlobal('fetch',vi.fn(async(url:string,init?:RequestInit)=>{
  if(url==='/portal/seller/sales'){posted=String(init!.body);return ok({result:{code:'ok',status:'confirmed',orderName:'S00009'},sales:[]});}
  return ok(workspace({customers:[customer('partner:1','Refaccionaria Méndez',{invoiceDefault:true})],sales:[sale,pending]}));}));
 render(view());
 fireEvent.click(await screen.findByRole('button',{name:/Refaccionaria Méndez/}));
 const box=screen.getByLabelText(/Con factura/) as HTMLInputElement;
 expect(box.checked).toBe(true);
 fireEvent.change(screen.getByLabelText('Cantidad de Pasta clutch VFC'),{target:{value:'1'}});
 fireEvent.click(box);
 fireEvent.click(screen.getByRole('button',{name:'Revisar y confirmar'}));
 expect(screen.getByText(/sin factura/)).toBeTruthy();
 await act(async()=>{fireEvent.click(screen.getByRole('button',{name:'Confirmar venta'}));});
 expect(JSON.parse(posted).invoiceRequested).toBe(false);
 cleanup();window.history.replaceState(null,'','/vendedor/ventas#ventas');render(view());
 // The seller sees only con/sin factura; the document and its issuer stay in the back (owner 2026-11-28).
 expect((await screen.findByText('S00007')).closest('li')!.textContent).toContain('Sin factura');
 expect(screen.getByText('S00008').closest('li')!.textContent).toContain('Con factura — Facturación lo revisa');
 expect(document.body.textContent).not.toMatch(/RIF|Julio César|Fricciones|Vafri/);
});
