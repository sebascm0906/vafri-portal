import React from 'react';
import terminalHTTP from './__fixtures__/backend-pricing-terminal-http.json';
import {act,cleanup,fireEvent,render,screen,within} from '@testing-library/react';
import {afterEach,beforeEach,expect,it,vi} from 'vitest';
import {PortalScopeContext} from '@/auth/PortalGuard';
import {PortalWorkspaceContext} from '@/auth/portal-workspace-context';
import type {PortalSession} from '@/auth/portal-api';
import {SellerSales} from './SellerSales';
import {savePending,readPending,commercialPending} from './pending';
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
 fireEvent.change(screen.getByLabelText('Descuento de la nota'),{target:{value:'5'}});
 const expected=lineCents(125,5,3)+lineCents(10.5,5,3);
 expect(expected).toBe(35625+2993);
 fireEvent.click(screen.getByRole('button',{name:'Revisar y confirmar'}));
 await act(async()=>{fireEvent.click(screen.getByRole('button',{name:'Confirmar venta'}));});
 expect(await screen.findByRole('alert')).toBeTruthy();
 expect(JSON.parse(posted)).toMatchObject({customerId:'partner:1',expectedTotalCents:expected,
  lines:[{productId:'p1',quantity:3,discount:5},{productId:'p2',quantity:3,discount:5}]});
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
 fireEvent.change(screen.getByLabelText('Cantidad de Pasta clutch VFC'),{target:{value:'1'}});
 const select=screen.getByLabelText('Descuento de la nota') as HTMLSelectElement;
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
 fireEvent.change(screen.getByLabelText('Cantidad de Artículo adicional'),{target:{value:'1'}});
 expect((screen.getByLabelText('Descuento de la nota') as HTMLSelectElement).options.length).toBe(4);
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
 fireEvent.click(await screen.findByRole('button',{name:/Cliente sintético/}));fireEvent.change(screen.getByLabelText('Cantidad de Artículo adicional'),{target:{value:'1'}});expect((screen.getByLabelText('Descuento de la nota') as HTMLSelectElement).options.length).toBe(6);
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

it('ofrece comprobante después de venta confirmada con el UUID padre',async()=>{
 vi.stubGlobal('fetch',vi.fn(async(url:string,init?:RequestInit)=>url==='/portal/seller/sales'?ok({result:{code:'ok',status:'confirmed',operationId:JSON.parse(String(init!.body)).operationId,orderNames:['S1','S2']},sales:[]}):ok(workspace())));
 render(view());fireEvent.click(await screen.findByRole('button',{name:/Refaccionaria Méndez/}));
 fireEvent.change(screen.getByLabelText('Cantidad de Tacón 9'),{target:{value:'1'}});
 fireEvent.click(screen.getByRole('button',{name:'Revisar y confirmar'}));fireEvent.click(screen.getByRole('button',{name:'Confirmar venta'}));
 expect(await screen.findByRole('button',{name:'Descargar comprobante'})).toBeTruthy();
 expect(screen.getByRole('status').textContent).toContain('S1, S2');
});
it('ofrece comprobante al recuperar una venta confirmada',async()=>{
 const id='11111111-1111-4111-8111-111111111111';
 savePending(scope,JSON.stringify({operationId:id,createdAt:'2026-11-30T12:00:00Z',customerId:'partner:1',lines:[{productId:'p1',quantity:1,discount:0}],expectedTotalCents:12500,invoiceRequested:false,catalogRevision:'a'.repeat(64)}));
 vi.stubGlobal('fetch',vi.fn(async(url:string)=>url==='/portal/seller/sales'?ok({result:{code:'ok',status:'confirmed',operationId:id,orderNames:['S1']}}):ok(workspace())));
 render(view());fireEvent.click(screen.getByRole('button',{name:'Reintentar misma venta'}));
 expect(await screen.findByRole('button',{name:'Descargar comprobante'})).toBeTruthy();
});
it('ofrece comprobante de cada pedido en historial de ventas',async()=>{
 window.history.replaceState(null,'','/vendedor/ventas#ventas');
 vi.stubGlobal('fetch',vi.fn(async()=>ok(workspace({sales:[{id:'1',name:'S1',customer:'Cliente',total:100,state:'sale',createdAt:'2026-11-30 12:00:00',lines:[],operationId:'11111111-1111-4111-8111-111111111111',totalCents:10000,delivered:false,collection:null}]}))));
 render(view());expect(await screen.findByRole('button',{name:'Descargar comprobante'})).toBeTruthy();
});

const quotedWorkspace=()=>miniWorkspace({pricingContract:'seller-invoice-price/2',pricingRequired:true});
const quoteFor=(request:{invoiceRequested:boolean;lines:{productId:string;quantity:number;discount:number}[]})=>({contract:'seller-invoice-price/2',quoteId:'22222222-2222-4222-8222-222222222222',expiresAt:new Date(Date.now()+600000).toISOString(),customerId:'partner:1',catalogRevision:'a'.repeat(64),currency:'MXN',invoiceRequested:request.invoiceRequested,invoiceEffective:request.invoiceRequested,lines:request.lines.map(l=>({...l,commercialUnitPrice:'100',minimumCommercial:'95',baseCents:10000,taxCents:request.invoiceRequested?1600:0,totalCents:request.invoiceRequested?11600:10000,invoiceEffective:request.invoiceRequested,taxes:request.invoiceRequested?[{id:'1',rate:'16'}]:[]})),baseCents:10000,taxCents:request.invoiceRequested?1600:0,totalCents:request.invoiceRequested?11600:10000});
it('cotiza el importe autoritativo y conserva el mismo payload v2 tras timeout',async()=>{
 const posts:string[]=[];
 vi.stubGlobal('fetch',vi.fn(async(url:string,init?:RequestInit)=>{
  if(url.endsWith('/quote'))return ok(quoteFor(JSON.parse(String(init?.body))));
  if(url==='/portal/seller/pricing/v2/sales'){posts.push(String(init?.body));if(posts.length===1)throw Error('timeout');return ok({result:{code:'ok',status:'confirmed',operationId:JSON.parse(posts[0]).operationId,orderNames:['S116']},sales:[]});}
  return ok(quotedWorkspace());
 }));render(view());fireEvent.click(await screen.findByRole('button',{name:/Cliente sintético/}));
 fireEvent.change(screen.getByLabelText('Cantidad de Artículo adicional'),{target:{value:'1'}});fireEvent.click(screen.getByLabelText(/Con factura/));
 fireEvent.click(screen.getByRole('button',{name:'Revisar y confirmar'}));
 expect(await screen.findByText('IVA adicional por factura')).toBeTruthy();expect(screen.getByRole('region',{name:'Desglose de la venta'}).textContent).toContain('$116.00');
 fireEvent.click(screen.getByRole('button',{name:'Confirmar venta'}));await screen.findByRole('alert');
 fireEvent.click(screen.getByRole('button',{name:'Reintentar misma venta'}));await screen.findByText(/S116/);
 expect(posts).toHaveLength(2);expect(posts[0]).toBe(posts[1]);
 expect(JSON.parse(posts[0])).toEqual({operationId:expect.any(String),createdAt:expect.any(String),quoteId:'22222222-2222-4222-8222-222222222222',expectedTotalCents:11600});
});
it('no usa precio legacy ni permite confirmar si falla la cotización',async()=>{
 vi.stubGlobal('fetch',vi.fn(async(url:string)=>url.endsWith('/quote')?{ok:false,status:503,json:async()=>({code:'unavailable'})}:ok(quotedWorkspace())));
 render(view());fireEvent.click(await screen.findByRole('button',{name:/Cliente sintético/}));fireEvent.change(screen.getByLabelText('Cantidad de Artículo adicional'),{target:{value:'1'}});
 fireEvent.click(screen.getByRole('button',{name:'Revisar y confirmar'}));await screen.findByRole('alert');expect(screen.queryByRole('button',{name:'Confirmar venta'})).toBeNull();
});
it('cambiar factura invalida la cotización anterior',async()=>{
 vi.stubGlobal('fetch',vi.fn(async(url:string,init?:RequestInit)=>url.endsWith('/quote')?ok(quoteFor(JSON.parse(String(init?.body)))):ok(quotedWorkspace())));
 render(view());fireEvent.click(await screen.findByRole('button',{name:/Cliente sintético/}));fireEvent.change(screen.getByLabelText('Cantidad de Artículo adicional'),{target:{value:'1'}});
 fireEvent.click(screen.getByRole('button',{name:'Revisar y confirmar'}));await screen.findByRole('region',{name:'Desglose de la venta'});
 fireEvent.click(screen.getByLabelText(/Con factura/));expect(screen.queryByRole('button',{name:'Confirmar venta'})).toBeNull();expect(screen.queryByRole('region',{name:'Desglose de la venta'})).toBeNull();
});
it('recupera el payload pricing v2 desde storage sin depender de cotización vigente',async()=>{
 const id='11111111-1111-4111-8111-111111111111';const payload=JSON.stringify({operationId:id,createdAt:'2026-11-30T12:00:00Z',quoteId:'22222222-2222-4222-8222-222222222222',expectedTotalCents:11600});savePending(scope,payload);
 const fetcher=vi.fn(async(url:string,init?:RequestInit)=>{
  if(url.includes('/pricing/v2/operations/'))return {ok:false,status:404,json:async()=>({operationId:id,code:'operation_not_found',executionUnknown:true})};
  if(url==='/portal/seller/pricing/v2/sales'){expect(init?.body).toBe(payload);return ok({result:{code:'ok',status:'confirmed',operationId:id,orderNames:['S116']}});}
  return {ok:false,status:503,json:async()=>({})};});vi.stubGlobal('fetch',fetcher);
 render(view());fireEvent.click(screen.getByRole('button',{name:'Reintentar misma venta'}));await screen.findByRole('button',{name:'Descargar comprobante'});
 expect(fetcher.mock.calls.some(([url])=>url==='/portal/seller/sales'||url.endsWith('/quote'))).toBe(false);
});
it('una respuesta v2 de otro UUID conserva el pendiente para reintentar',async()=>{
 const id='11111111-1111-4111-8111-111111111111';const payload=JSON.stringify({operationId:id,createdAt:'2026-11-30T12:00:00Z',quoteId:'22222222-2222-4222-8222-222222222222',expectedTotalCents:11600});savePending(scope,payload);
 vi.stubGlobal('fetch',vi.fn(async()=>ok({result:{code:'ok',status:'confirmed',operationId:'33333333-3333-4333-8333-333333333333',orderNames:['OTHER']}})));
 render(view());fireEvent.click(screen.getByRole('button',{name:'Reintentar misma venta'}));await screen.findByRole('alert');expect(localStorage.getItem('vafri.seller.pending:'+JSON.stringify(['e','seller:9','2']))).toBe(payload);expect(screen.queryByRole('button',{name:'Descargar comprobante'})).toBeNull();
});
it('bloquea confirmar una cotización vencida aunque el temporizador de pantalla se retrase',async()=>{
 let sales=0;vi.stubGlobal('fetch',vi.fn(async(url:string,init?:RequestInit)=>{
  if(url.endsWith('/quote'))return ok(quoteFor(JSON.parse(String(init?.body))));
  if(url.endsWith('/sales')){sales++;throw Error('must not send');}return ok(quotedWorkspace());
 }));render(view());fireEvent.click(await screen.findByRole('button',{name:/Cliente sintético/}));fireEvent.change(screen.getByLabelText('Cantidad de Artículo adicional'),{target:{value:'1'}});fireEvent.click(screen.getByRole('button',{name:'Revisar y confirmar'}));await screen.findByRole('region',{name:'Desglose de la venta'});
 const later=Date.now()+700000;const clock=vi.spyOn(Date,'now').mockReturnValue(later);
 try{fireEvent.click(screen.getByRole('button',{name:'Confirmar venta'}));expect(screen.getByText(/cotización venció/)).toBeTruthy();expect(sales).toBe(0);}finally{clock.mockRestore();}
});
it('descarta cotización tardía cuando se desmonta el formulario por otro acceso',async()=>{
 let finish!:(v:ReturnType<typeof ok>)=>void;let request:Parameters<typeof quoteFor>[0]|undefined;
 vi.stubGlobal('fetch',vi.fn(async(url:string,init?:RequestInit)=>{
  if(url.endsWith('/quote')){request=JSON.parse(String(init?.body));return new Promise<ReturnType<typeof ok>>(resolve=>{finish=resolve;});}return ok(quotedWorkspace());
 }));const mounted=render(view());fireEvent.click(await screen.findByRole('button',{name:/Cliente sintético/}));fireEvent.change(screen.getByLabelText('Cantidad de Artículo adicional'),{target:{value:'1'}});await act(async()=>{fireEvent.click(screen.getByRole('button',{name:'Revisar y confirmar'}));});
 mounted.rerender(<PortalScopeContext.Provider value={{...scope,identityId:'other'}}><SellerSales/></PortalScopeContext.Provider>);
 await act(async()=>finish(ok(quoteFor(request!))));expect(screen.queryByRole('region',{name:'Desglose de la venta'})).toBeNull();expect(screen.queryByRole('button',{name:'Confirmar venta'})).toBeNull();
});

it.each([true,false])('GET terminal HTTP correlacionado=%s no reenvía ni genera UUID',async correlated=>{
 // HTTP response is unchanged from isolated backend; persisted command is synthetic.
 const body=terminalHTTP.lookup[1] as {result:{operationId:string;status:string;code:string}};
 const operationId=correlated?body.result.operationId:'11111111-1111-4111-8111-111111111111';
 const payload=JSON.stringify({operationId,createdAt:'2026-11-30T18:37:00Z',quoteId:'22222222-2222-4222-8222-222222222222',expectedTotalCents:11600});savePending(scope,payload);
 const uuid=vi.spyOn(crypto,'randomUUID');
 const fetcher=vi.fn(async(url:string,init?:RequestInit)=>{
  if(init?.method==='POST')throw Error('Unexpected POST after terminal GET');
  return url.includes('/pricing/v2/operations/')?ok(body):ok(quotedWorkspace());
 });vi.stubGlobal('fetch',fetcher);
 try{
  render(view());fireEvent.click(screen.getByRole('button',{name:'Reintentar misma venta'}));await screen.findByRole('alert');
  const stored=localStorage.getItem('vafri.seller.pending:'+JSON.stringify(['e','seller:9','2']));expect(stored).toBe(correlated?null:payload);
  expect(fetcher.mock.calls.filter(([url])=>url.includes('/pricing/v2/operations/'))).toHaveLength(1);
  expect(fetcher.mock.calls.some(([,init])=>init?.method==='POST')).toBe(false);expect(uuid).not.toHaveBeenCalled();
  expect(screen.queryByRole('button',{name:'Descargar comprobante'})).toBeNull();
  if(correlated)expect(screen.getByRole('button',{name:'Continuar'})).toBeTruthy();else expect(screen.getByRole('button',{name:'Reintentar misma venta'})).toBeTruthy();
 }finally{uuid.mockRestore();}
});

it('conserva el descuento elegido y bloquea al agregar un producto más restrictivo',async()=>{
 vi.stubGlobal('fetch',vi.fn(async()=>ok(workspace())));render(view());
 fireEvent.click(await screen.findByRole('button',{name:/Refaccionaria Méndez/}));
 const select=screen.getByLabelText('Descuento de la nota') as HTMLSelectElement;
 expect(select.disabled).toBe(true);
 fireEvent.change(screen.getByLabelText('Cantidad de Tacón 9'),{target:{value:'1'}});
 fireEvent.change(select,{target:{value:'14'}});
 fireEvent.change(screen.getByLabelText('Cantidad de Pasta clutch VFC'),{target:{value:'1'}});
 expect(select.value).toBe('14');expect(screen.getByRole('alert').textContent).toContain('11%');
 expect((screen.getByRole('button',{name:'Revisar y confirmar'}) as HTMLButtonElement).disabled).toBe(true);
 fireEvent.change(select,{target:{value:'7'}});
 expect(screen.queryByRole('alert')).toBeNull();
 fireEvent.change(screen.getByLabelText('Cantidad de Pasta clutch VFC'),{target:{value:'0'}});
 expect(select.value).toBe('7');
 expect(screen.queryByLabelText('Descuento de Tacón 9')).toBeNull();
});
it('cambiar descuento uniforme o cantidades invalida la cotización',async()=>{
 const bodies:unknown[]=[];
 vi.stubGlobal('fetch',vi.fn(async(url:string,init?:RequestInit)=>{if(url.endsWith('/quote')){const body=JSON.parse(String(init?.body));bodies.push(body);return ok(quoteFor(body));}return ok(quotedWorkspace());}));
 render(view());fireEvent.click(await screen.findByRole('button',{name:/Cliente sintético/}));
 fireEvent.change(screen.getByLabelText('Cantidad de Artículo adicional'),{target:{value:'1'}});
 fireEvent.click(screen.getByRole('button',{name:'Revisar y confirmar'}));await screen.findByRole('region',{name:'Desglose de la venta'});
 fireEvent.change(screen.getByLabelText('Descuento de la nota'),{target:{value:'2'}});
 expect(screen.queryByRole('region',{name:'Desglose de la venta'})).toBeNull();expect(screen.queryByRole('button',{name:'Confirmar venta'})).toBeNull();
 fireEvent.click(screen.getByRole('button',{name:'Revisar y confirmar'}));await screen.findByRole('region',{name:'Desglose de la venta'});
 expect(bodies[1]).toMatchObject({lines:[{productId:'offer-A',quantity:1,discount:2}]});
 fireEvent.change(screen.getByLabelText('Cantidad de Artículo adicional'),{target:{value:'2'}});
 expect(screen.queryByRole('region',{name:'Desglose de la venta'})).toBeNull();
});
it('recupera notas históricas con descuentos distintos sin normalizar cuerpo ni UUID',async()=>{
 const id='11111111-1111-4111-8111-111111111111';
 const payload=JSON.stringify({operationId:id,createdAt:'2026-11-30T12:00:00Z',customerId:'partner:1',lines:[{productId:'offer-A',quantity:1,discount:2},{productId:'offer-B',quantity:1,discount:7}],expectedTotalCents:19100,invoiceRequested:false,catalogRevision:'a'.repeat(64)});
 savePending(scope,payload);const bodies:string[]=[];
 vi.stubGlobal('fetch',vi.fn(async(url:string,init?:RequestInit)=>{if(url==='/portal/seller/sales'){bodies.push(String(init?.body));return ok({result:{code:'ok',status:'confirmed',operationId:id,orderNames:['HISTORICA']},sales:[]});}return ok(miniWorkspace());}));
 render(view());fireEvent.click(screen.getByRole('button',{name:'Reintentar misma venta'}));await screen.findByRole('button',{name:'Descargar comprobante'});
 expect(bodies).toEqual([payload]);expect(localStorage.length).toBe(0);
});
it('un cliente sin descuentos conserva cero como único porcentaje',async()=>{
 let body:Record<string,unknown>|undefined;
 vi.stubGlobal('fetch',vi.fn(async(url:string,init?:RequestInit)=>{if(url==='/portal/seller/sales'){body=JSON.parse(String(init?.body));throw Error('timeout');}return ok(workspace({customers:[customer('partner:1','Sin descuentos',{discountsAllowed:false})]}));}));
 render(view());fireEvent.click(await screen.findByRole('button',{name:/Sin descuentos/}));
 fireEvent.change(screen.getByLabelText('Cantidad de Pasta clutch VFC'),{target:{value:'1'}});
 const select=screen.getByLabelText('Descuento de la nota') as HTMLSelectElement;expect(select.disabled).toBe(true);expect(select.value).toBe('0');
 fireEvent.click(screen.getByRole('button',{name:'Revisar y confirmar'}));fireEvent.click(screen.getByRole('button',{name:'Confirmar venta'}));await screen.findByRole('alert');
 expect(body).toMatchObject({lines:[{productId:'p1',quantity:1,discount:0}]});
});
it('máximos 19/7 limitan toda la nota a 7 y envían el mismo porcentaje',async()=>{
 let posted='';const data=miniWorkspace({products:[{id:'offer-A',sku:'A',name:'Producto A',loaded:10,available:10,uom:{id:'1',name:'Pieza',rounding:1,step:1},sellable:true,blockedReason:null},{id:'offer-B',sku:'B',name:'Producto B',loaded:10,available:10,uom:{id:'1',name:'Pieza',rounding:1,step:1},sellable:true,blockedReason:null}],customers:[customer('partner:1','Cliente sintético',{prices:[{productId:'offer-A',unitPrice:100,minimumGross:'81',maxDiscount:19},{productId:'offer-B',unitPrice:100,minimumGross:'93',maxDiscount:7}]})]});
 vi.stubGlobal('fetch',vi.fn(async(url:string,init?:RequestInit)=>{if(url==='/portal/seller/sales'){posted=String(init?.body);throw Error('timeout');}return ok(data);}));render(view());
 fireEvent.click(await screen.findByRole('button',{name:/Cliente sintético/}));fireEvent.change(screen.getByLabelText('Cantidad de Producto A'),{target:{value:'1'}});
 const select=screen.getByLabelText('Descuento de la nota') as HTMLSelectElement;fireEvent.change(select,{target:{value:'8'}});fireEvent.change(screen.getByLabelText('Cantidad de Producto B'),{target:{value:'2'}});
 expect(screen.queryByText(/Descuento hasta 19%/)).toBeNull();expect(select.value).toBe('8');expect(screen.getByRole('alert').textContent).toContain('7%');expect((screen.getByRole('button',{name:'Revisar y confirmar'}) as HTMLButtonElement).disabled).toBe(true);
 fireEvent.change(select,{target:{value:'7'}});fireEvent.click(screen.getByRole('button',{name:'Revisar y confirmar'}));fireEvent.click(screen.getByRole('button',{name:'Confirmar venta'}));await screen.findByRole('alert');
 expect(JSON.parse(posted).lines).toEqual([{productId:'offer-A',quantity:1,discount:7},{productId:'offer-B',quantity:2,discount:7}]);
});
it('muestra nombre sin prefijo SKU duplicado y mantiene búsqueda y código',async()=>{
 vi.stubGlobal('fetch',vi.fn(async()=>ok(workspace({products:[{id:'p1',sku:'VFC-1',name:'[VFC-1] Pasta clutch VFC',loaded:10,available:3}]}))));render(view());
 fireEvent.click(await screen.findByRole('button',{name:/Refaccionaria Méndez/}));
 expect(screen.getByText('Pasta clutch VFC')).toBeTruthy();expect(screen.getByText('VFC-1')).toBeTruthy();expect(screen.queryByText('[VFC-1] Pasta clutch VFC')).toBeNull();
 fireEvent.change(screen.getByPlaceholderText('Nombre o clave'),{target:{value:'VFC-1'}});expect(screen.getByText('Pasta clutch VFC')).toBeTruthy();
 fireEvent.change(screen.getByLabelText('Cantidad de Pasta clutch VFC'),{target:{value:'1'}});expect(screen.getByText('1 × Pasta clutch VFC')).toBeTruthy();
});


it.each([false,true])('recupera protocolo comercial fijo pese a discovery enabled=%s y remount tras timeout/auth',async enabled=>{
 const id='11111111-1111-4111-8111-111111111111';
 const exact='{ "operationId":"'+id+'", "createdAt":"2026-12-01T12:00:00Z", "quoteId":"22222222-2222-4222-8222-222222222222", "expectedTotalCents":4177 }';
 const journal=commercialPending(exact);savePending(scope,journal);
 let attempt=0;const posts:string[]=[];
 const fetcher=vi.fn(async(url:string,init?:RequestInit)=>{
  if(url.includes('/commercial/v1/operations/')){
   attempt++;if(attempt===2)return {ok:false,status:401,json:async()=>({code:'unauthenticated'})};
   return {ok:false,status:404,json:async()=>({operationId:id,code:'operation_not_found',executionUnknown:true})};
  }
  if(url==='/portal/seller/commercial/v1/sales'){
   posts.push(String(init?.body));if(posts.length===1)throw Error('timeout');
   return ok({result:{code:'ok',status:'confirmed',operationId:id,orderNames:['FOLIO']}});
  }
  if(url==='/portal/seller/workspace')return ok(workspace(enabled?{commercialPolicyContract:'commercial-policy/1',commercialPolicyRequired:true}:{}));
  throw Error('Unexpected route '+url);
 });
 vi.stubGlobal('fetch',fetcher);let mounted=render(view());
 await act(async()=>{fireEvent.click(screen.getByRole('button',{name:'Reintentar misma venta'}));});
 expect(readPending(scope)).toBe(journal);mounted.unmount();
 window.history.replaceState(null,'','/vendedor/ventas#ventas');mounted=render(view());
 await act(async()=>{fireEvent.click(screen.getByRole('button',{name:'Reintentar misma venta'}));});
 expect(readPending(scope)).toBe(journal);expect(posts).toEqual([exact]);mounted.unmount();
 render(view());await act(async()=>{fireEvent.click(screen.getByRole('button',{name:'Reintentar misma venta'}));});
 expect(await screen.findByText(/Venta registrada/)).toBeTruthy();expect(posts).toEqual([exact,exact]);expect(readPending(scope)).toBeNull();
 expect(fetcher.mock.calls.some(([url])=>url.includes('/pricing/v2/'))).toBe(false);
});

it('venta a crédito: exige factura, respeta el disponible y envía paymentMode',async()=>{
 let posted='';
 const credit={allowed:true,reason:'authorized',availableCents:30000,limitCents:100000,termDays:90,requiresInvoice:true};
 const fetcher=vi.fn(async(url:string,init?:RequestInit)=>{
  if(url==='/portal/seller/sales'){posted=String(init!.body);return ok({result:{code:'ok',status:'confirmed',orderName:'S00050'},sales:[]});}
  return ok(workspace({customers:[customer('partner:1','Refaccionaria Méndez',{credit})]}));});
 vi.stubGlobal('fetch',fetcher);render(view());
 fireEvent.click(await screen.findByRole('button',{name:/Refaccionaria Méndez/}));
 const pay=screen.getByRole('group',{name:'Forma de pago'});
 fireEvent.click(within(pay).getByLabelText(/Crédito/));
 const invoice=screen.getByLabelText(/Con factura/) as HTMLInputElement;
 expect(invoice.checked).toBe(true);expect(invoice.disabled).toBe(true);
 fireEvent.change(screen.getByLabelText('Cantidad de Pasta clutch VFC'),{target:{value:'3'}});
 expect(screen.getByRole('alert').textContent).toContain('supera el crédito disponible');
 fireEvent.change(screen.getByLabelText('Cantidad de Pasta clutch VFC'),{target:{value:'2'}});
 expect(screen.queryByRole('alert')).toBeNull();
 fireEvent.click(screen.getByRole('button',{name:'Revisar y confirmar'}));
 expect(screen.getByText(/Confirmas la venta a crédito/)).toBeTruthy();
 await act(async()=>{fireEvent.click(screen.getByRole('button',{name:'Confirmar venta'}));});
 expect((await screen.findByRole('status')).textContent).toContain('a crédito');
 expect(JSON.parse(posted)).toMatchObject({customerId:'partner:1',paymentMode:'credit',invoiceRequested:true});
});

it('sin crédito del servidor no ofrece forma de pago',async()=>{
 vi.stubGlobal('fetch',vi.fn(async()=>ok(workspace())));render(view());
 fireEvent.click(await screen.findByRole('button',{name:/Refaccionaria Méndez/}));
 expect(screen.queryByRole('group',{name:'Forma de pago'})).toBeNull();
});

it('cobra en ruta una factura a crédito por el saldo completo, sin firma',async()=>{
 let posted='';
 const credit={allowed:false,reason:'overdue_balance',availableCents:null,limitCents:100000,termDays:90,requiresInvoice:true,
  openInvoices:[{invoiceId:77,name:'FV/2026/00077',issueDate:'2026-08-20',ageDays:103,residualCents:50000,collectionPending:false}]};
 vi.stubGlobal('fetch',vi.fn(async(url:string,init?:RequestInit)=>{
  if(url==='/portal/seller/credit-collections'){posted=String(init!.body);return ok({result:{code:'ok',collection:{state:'pending'}}});}
  return ok(workspace({customers:[customer('partner:2','Taller Moroso',{cashAllowed:false,cashReason:'overdue_balance',credit})]}));}));
 render(view());
 const blocked=await screen.findByRole('button',{name:/Taller Moroso/});
 expect((blocked as HTMLButtonElement).disabled).toBe(false);
 fireEvent.click(blocked);
 const section=screen.getByRole('region',{name:'Facturas a crédito'});
 expect(section.textContent).toContain('103 días desde emisión');
 fireEvent.click(within(section).getByRole('button',{name:'Cobrar $500.00'}));
 const group=screen.getByRole('group',{name:'Cobro de FV/2026/00077'});
 expect(within(group).queryByRole('img',{name:/Firma/})).toBeNull();
 await act(async()=>{fireEvent.click(within(group).getByRole('button',{name:'Dar de recibido el cobro'}));});
 expect(JSON.parse(posted)).toMatchObject({invoiceId:77,expectedResidualCents:50000,method:'cash'});
 expect(await screen.findByText(/Cobro registrado/)).toBeTruthy();
});
