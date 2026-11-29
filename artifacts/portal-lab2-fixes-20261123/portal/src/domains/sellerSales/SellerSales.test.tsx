import React from 'react';
import {act,cleanup,fireEvent,render,screen,within} from '@testing-library/react';
import {afterEach,beforeEach,expect,it,vi} from 'vitest';
import {PortalScopeContext} from '@/auth/PortalGuard';
import {PortalWorkspaceContext} from '@/auth/portal-workspace-context';
import type {PortalSession} from '@/auth/portal-api';
import {SellerSales} from './SellerSales';
import {savePending} from './pending';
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
beforeEach(()=>{window.history.replaceState(null,'','/vendedor/ventas');Object.defineProperty(navigator,'locks',{configurable:true,value:{request:async(_key:string,run:()=>Promise<unknown>)=>run()}});});
afterEach(()=>{cleanup();localStorage.clear();vi.unstubAllGlobals();});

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

const miniWorkspace=(extra={})=>workspace({contract:'seller-mini/2',catalogRevision:'a'.repeat(64),
 products:[{id:'offer-A',sku:'SYN-A',name:'Artículo adicional',loaded:100,available:100,uom:{id:'1',name:'Pieza',rounding:1,step:1},sellable:true,blockedReason:null},{id:'offer-B',sku:'SYN-B',name:'Artículo sin precio',loaded:10,available:10,uom:{id:'1',name:'Pieza',rounding:1,step:1},sellable:true,blockedReason:null},{id:'offer-C',sku:'SYN-C',name:'Artículo sin origen',loaded:5,available:5,uom:{id:'1',name:'Pieza',rounding:1,step:1},sellable:false,blockedReason:'origin_unavailable'}],
 customers:[customer('partner:1','Cliente sintético',{prices:[{productId:'offer-A',unitPrice:100,minimumGross:'95',maxDiscount:3}]})],...extra});
it('muestra todo el catálogo del minialmacén y explica ofertas bloqueadas sin selector empresarial',async()=>{
 vi.stubGlobal('fetch',vi.fn(async()=>ok(miniWorkspace({load:null}))));render(view());
 fireEvent.click(await screen.findByRole('button',{name:/Cliente sintético/}));
 expect(screen.getByText('Artículo adicional')).toBeTruthy();expect(screen.getByText('Artículo sin precio')).toBeTruthy();expect(screen.getByText('Artículo sin origen')).toBeTruthy();
 expect((screen.getByLabelText('Cantidad de Artículo sin precio') as HTMLInputElement).disabled).toBe(true);
 expect((screen.getByLabelText('Cantidad de Artículo sin origen') as HTMLInputElement).disabled).toBe(true);
 expect(screen.getByText(/Sin precio autorizado/)).toBeTruthy();expect(screen.getByText(/Sin origen autorizado/)).toBeTruthy();
 expect((screen.getByLabelText('Cantidad de Artículo adicional') as HTMLInputElement).max).toBe('100');
 expect(screen.getByText(/100 Pieza/)).toBeTruthy();
 expect((screen.getByLabelText('Descuento de Artículo adicional') as HTMLSelectElement).options.length).toBe(4);
});
it('envía revisión y oferta opaca; conserva el mismo payload tras timeout y muestra todos los pedidos',async()=>{
 const bodies:string[]=[];vi.stubGlobal('fetch',vi.fn(async(url:string,init?:RequestInit)=>{
  if(url==='/portal/seller/sales'){bodies.push(String(init!.body));if(bodies.length===1)throw Error('network');return ok({result:{code:'ok',status:'confirmed',operationId:JSON.parse(String(init!.body)).operationId,orderIds:['101','102'],orderNames:['S00101','S00102']},sales:[]});}
  return ok(miniWorkspace());}));render(view());
 fireEvent.click(await screen.findByRole('button',{name:/Cliente sintético/}));fireEvent.change(screen.getByLabelText('Cantidad de Artículo adicional'),{target:{value:'2'}});
 fireEvent.click(screen.getByRole('button',{name:'Revisar y confirmar'}));await act(async()=>{fireEvent.click(screen.getByRole('button',{name:'Confirmar venta'}));});
 expect(JSON.parse(bodies[0])).toMatchObject({catalogRevision:'a'.repeat(64),lines:[{productId:'offer-A',quantity:2,discount:0}],invoiceRequested:false});
 expect((screen.getByRole('button',{name:'Volver'}) as HTMLButtonElement).disabled).toBe(true);
 await act(async()=>{fireEvent.click(screen.getByRole('button',{name:'Reintentar misma venta'}));});expect(bodies[1]).toBe(bodies[0]);
 expect(screen.getByRole('status').textContent).toContain('S00101');expect(screen.getByRole('status').textContent).toContain('S00102');
});
it('rechaza el mínimo ausente y un máximo de descuento superior al mínimo',async()=>{
 vi.stubGlobal('fetch',vi.fn(async()=>ok(miniWorkspace({customers:[customer('partner:1','Cliente sintético',{prices:[{productId:'offer-A',unitPrice:100,minimumGross:'',maxDiscount:19}]})]}))));render(view());
 fireEvent.click(await screen.findByRole('button',{name:/Cliente sintético/}));expect((screen.getByLabelText('Cantidad de Artículo adicional') as HTMLInputElement).disabled).toBe(true);
 cleanup();vi.stubGlobal('fetch',vi.fn(async()=>ok(miniWorkspace({customers:[customer('partner:1','Cliente sintético',{prices:[{productId:'offer-A',unitPrice:100,minimumGross:'95',maxDiscount:19}]})]}))));render(view());
 fireEvent.click(await screen.findByRole('button',{name:/Cliente sintético/}));expect((screen.getByLabelText('Descuento de Artículo adicional') as HTMLSelectElement).options.length).toBe(6);
});
it('exige recargar y revisar si cambió la revisión del catálogo',async()=>{
 vi.stubGlobal('fetch',vi.fn(async(url:string,init?:RequestInit)=>url==='/portal/seller/sales'?ok({result:{code:'version_conflict',status:'requires_review',operationId:JSON.parse(String(init!.body)).operationId}}):ok(miniWorkspace())));render(view());
 fireEvent.click(await screen.findByRole('button',{name:/Cliente sintético/}));fireEvent.change(screen.getByLabelText('Cantidad de Artículo adicional'),{target:{value:'1'}});
 fireEvent.click(screen.getByRole('button',{name:'Revisar y confirmar'}));await act(async()=>{fireEvent.click(screen.getByRole('button',{name:'Confirmar venta'}));});
 expect((screen.getByRole('button',{name:'Confirmar venta'}) as HTMLButtonElement).disabled).toBe(true);
 fireEvent.click(screen.getByRole('button',{name:'Actualizar'}));await screen.findByLabelText('Cantidad de Artículo adicional');
 expect((screen.getByLabelText('Cantidad de Artículo adicional') as HTMLInputElement).value).toBe('0');
});

it('mantiene la navegación del portal bloqueada mientras una venta tiene resultado incierto',async()=>{
 const mark=vi.fn();vi.stubGlobal('fetch',vi.fn(async(url:string)=>{if(url==='/portal/seller/sales')throw Error('network');return ok(miniWorkspace());}));
 render(<PortalWorkspaceContext.Provider value={{session:{} as PortalSession,setPending:mark}}>{view()}</PortalWorkspaceContext.Provider>);
 fireEvent.click(await screen.findByRole('button',{name:/Cliente sintético/}));fireEvent.change(screen.getByLabelText('Cantidad de Artículo adicional'),{target:{value:'1'}});
 fireEvent.click(screen.getByRole('button',{name:'Revisar y confirmar'}));await act(async()=>{fireEvent.click(screen.getByRole('button',{name:'Confirmar venta'}));});
 expect(mark).toHaveBeenLastCalledWith(true);
});

it('recupera el UUID tras timeout, cambio de sección, remount y 401 al reintentar',async()=>{
 const bodies:string[]=[];vi.stubGlobal('fetch',vi.fn(async(url:string,init?:RequestInit)=>{
 if(url==='/portal/seller/sales'){bodies.push(String(init!.body));if(bodies.length===1)throw Error('network');if(bodies.length===2)return {ok:false,status:401,json:async()=>({code:'session_expired'})};return ok({result:{code:'ok',status:'confirmed',operationId:JSON.parse(String(init!.body)).operationId,orderIds:['10']},sales:[]});}
 return ok(miniWorkspace());}));render(view());
 fireEvent.click(await screen.findByRole('button',{name:/Cliente sintético/}));fireEvent.change(screen.getByLabelText('Cantidad de Artículo adicional'),{target:{value:'1'}});
 fireEvent.click(screen.getByRole('button',{name:'Revisar y confirmar'}));await act(async()=>{fireEvent.click(screen.getByRole('button',{name:'Confirmar venta'}));});
 await act(async()=>{window.location.hash='ventas';window.dispatchEvent(new HashChangeEvent('hashchange'));});
 await act(async()=>{window.location.hash='vender';window.dispatchEvent(new HashChangeEvent('hashchange'));});
 expect(screen.getByRole('button',{name:'Reintentar misma venta'})).toBeTruthy();
 cleanup();render(view());
 await act(async()=>{fireEvent.click(await screen.findByRole('button',{name:'Reintentar misma venta'}));});
 expect(screen.getByRole('button',{name:'Reintentar misma venta'})).toBeTruthy();
 cleanup();render(view());await act(async()=>{fireEvent.click(await screen.findByRole('button',{name:'Reintentar misma venta'}));});
 expect(bodies).toHaveLength(3);expect(new Set(bodies).size).toBe(1);expect(localStorage.length).toBe(0);
});

it('no revela ni reenvía una operación durable desde otra identidad',async()=>{
 vi.stubGlobal('fetch',vi.fn(async(url:string)=>{if(url==='/portal/seller/sales')throw Error('network');return ok(miniWorkspace());}));render(view());
 fireEvent.click(await screen.findByRole('button',{name:/Cliente sintético/}));fireEvent.change(screen.getByLabelText('Cantidad de Artículo adicional'),{target:{value:'1'}});
 fireEvent.click(screen.getByRole('button',{name:'Revisar y confirmar'}));await act(async()=>{fireEvent.click(screen.getByRole('button',{name:'Confirmar venta'}));});
 expect(localStorage.length).toBe(1);cleanup();const fetcher=vi.fn(async(url:string)=>{expect(url).toBe('/portal/seller/workspace');return ok({...miniWorkspace(),identityId:'other'});});vi.stubGlobal('fetch',fetcher);
 render(<PortalScopeContext.Provider value={{...scope,identityId:'other'}}><SellerSales/></PortalScopeContext.Provider>);
 await screen.findByRole('button',{name:/Cliente sintético/});expect(screen.queryByRole('button',{name:'Reintentar misma venta'})).toBeNull();
 expect(fetcher.mock.calls.every(c=>String(c[0])!=='/portal/seller/sales')).toBe(true);
});

it('no envía una venta nueva si no puede conservar el UUID en almacenamiento durable',async()=>{
 const fetcher=vi.fn(async()=>ok(miniWorkspace()));vi.stubGlobal('fetch',fetcher);render(view());
 fireEvent.click(await screen.findByRole('button',{name:/Cliente sintético/}));fireEvent.change(screen.getByLabelText('Cantidad de Artículo adicional'),{target:{value:'1'}});
 const storage=vi.spyOn(Storage.prototype,'setItem').mockImplementation(()=>{throw new Error('pending_storage');});
 fireEvent.click(screen.getByRole('button',{name:'Revisar y confirmar'}));await act(async()=>{fireEvent.click(screen.getByRole('button',{name:'Confirmar venta'}));});
 expect(fetcher).toHaveBeenCalledTimes(1);expect(screen.getByRole('alert').textContent).toContain('No se envió');storage.mockRestore();
});

it('no libera el UUID pendiente si el éxito pertenece a otra operación',async()=>{
 vi.stubGlobal('fetch',vi.fn(async(url:string)=>url==='/portal/seller/sales'?ok({result:{code:'ok',status:'confirmed',operationId:'other-operation',orderIds:['wrong']},sales:[]}):ok(miniWorkspace())));render(view());
 fireEvent.click(await screen.findByRole('button',{name:/Cliente sintético/}));fireEvent.change(screen.getByLabelText('Cantidad de Artículo adicional'),{target:{value:'1'}});
 fireEvent.click(screen.getByRole('button',{name:'Revisar y confirmar'}));await act(async()=>{fireEvent.click(screen.getByRole('button',{name:'Confirmar venta'}));});
 expect(localStorage.length).toBe(1);expect(screen.getByRole('button',{name:'Reintentar misma venta'})).toBeTruthy();expect(screen.queryByText('Venta registrada')).toBeNull();
});

it('permite consultar productos bloqueados aunque el cliente no tenga ofertas vendibles',async()=>{
 vi.stubGlobal('fetch',vi.fn(async()=>ok(miniWorkspace({customers:[customer('partner:1','Cliente sin precio',{cashAllowed:false,cashReason:'price_unavailable',prices:[]})]}))));render(view());
 fireEvent.click(await screen.findByRole('button',{name:/Cliente sin precio/}));expect(screen.getByText('Artículo adicional')).toBeTruthy();
 expect((screen.getByLabelText('Cantidad de Artículo adicional') as HTMLInputElement).disabled).toBe(true);
 expect((screen.getByRole('button',{name:'Revisar y confirmar'}) as HTMLButtonElement).disabled).toBe(true);
});

it('ignora el éxito tardío de una recuperación anterior después de cambiar identidad',async()=>{
 const payload=(id:string)=>JSON.stringify({operationId:id,createdAt:'2026-11-29T00:00:00.000Z',customerId:'partner:1',lines:[{productId:'offer-A',quantity:1,discount:0}],expectedTotalCents:10000,invoiceRequested:false,catalogRevision:'a'.repeat(64)});
 const oldId=crypto.randomUUID(),newId=crypto.randomUUID();const other={...scope,identityId:'other'};
 savePending(scope,payload(oldId));savePending(other,payload(newId));let resolve!:(value:unknown)=>void;
 vi.stubGlobal('fetch',vi.fn(async(url:string)=>url==='/portal/seller/sales'?new Promise(r=>{resolve=r;}):ok(miniWorkspace())));
 const mounted=render(view());await act(async()=>{fireEvent.click(screen.getByRole('button',{name:'Reintentar misma venta'}));});
 mounted.rerender(<PortalScopeContext.Provider value={other}><SellerSales/></PortalScopeContext.Provider>);
 await act(async()=>{resolve(ok({result:{code:'ok',status:'confirmed',operationId:oldId,orderIds:['11']},sales:[]}));});
 expect(screen.getByRole('heading',{name:'Venta pendiente de confirmar'})).toBeTruthy();expect(screen.queryByText('Resultado de la venta')).toBeNull();
 expect(localStorage.length).toBe(1);
});
