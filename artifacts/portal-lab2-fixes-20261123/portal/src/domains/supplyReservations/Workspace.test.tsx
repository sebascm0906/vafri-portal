import React from 'react';
import {afterEach,expect,it,vi} from 'vitest';
import {cleanup,render,screen,waitFor} from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import {ReservationWorkspace} from './Workspace';
import {sellerScope,warehouseScope,requestFixture} from './fixtures';
vi.mock('./client',async()=>{const actual=await vi.importActual('./client');return {...actual,reservationRequest:vi.fn()};});
import {reservationRequest,ReservationRequestError,WAREHOUSE_ACTION_TIMEOUT_MS} from './client';
const mock=vi.mocked(reservationRequest);
afterEach(()=>{cleanup();vi.resetAllMocks();localStorage.clear();});
function response(scope= sellerScope){return {version:2,contractVersion:'2.0.0',scope:scope.role==='seller'?{identityId:41,assignmentId:51,portalAccessId:'supply:51'}:{identityId:42,companyId:1,portalAccessId:'wh:1'},identityId:scope.identityId,portalAccessId:scope.accessId,...(scope.role==='seller'?{assignmentId:51,routeId:61,routeName:'Ruta'}:{companyId:1})};}
it('requires server capability and does not expose legacy writing when disabled',async()=>{
 mock.mockResolvedValue({...response(),enabled:false,capabilities:[]});
 render(<ReservationWorkspace scope={sellerScope} legacy={<p>Consulta anterior</p>}/>);
 await screen.findByText('Consulta anterior');expect(screen.queryByRole('button',{name:'Reservar solicitud completa'})).toBeNull();
});
it('seller chooses purpose, no acceptance action',async()=>{
 mock.mockImplementation(async(_s,path)=>path==='workspace'?{...response(),enabled:true,capabilities:['supply.reserve','supply.read','supply.cancel-own']}:{...response(),items:path.startsWith('requests?')?[requestFixture]:[],nextCursor:null});
 render(<ReservationWorkspace scope={sellerScope}/>);await screen.findByText('Reservar solicitud completa');
 expect(screen.queryByRole('button',{name:/aceptar/i})).toBeNull();expect(screen.getByRole('radiogroup',{name:'Tipo de solicitud'})).toBeTruthy();await userEvent.click(screen.getByRole('radio',{name:'Para un cliente'}));expect(screen.getByRole('radiogroup',{name:'Modalidad'})).toBeTruthy();expect(screen.getByRole('radio',{name:'En mi camioneta'})).toHaveProperty('checked',true);
});
it('warehouse shows explicit block and never claims customer delivery',async()=>{
 const fraction={...requestFixture.fractions[0],state:'preparing',canDraft:true,blockingReason:'draft_configuration_required',destination:null};
 const r={...requestFixture,canCancel:false,scope:response(warehouseScope).scope,fractions:[fraction]};
 mock.mockImplementation(async(_s,path)=>path==='warehouse/workspace'?{...response(warehouseScope),enabled:true,capabilities:['supply.start','supply.draft','supply.confirm']}:path==='warehouse/summary'?{...response(warehouseScope),received:0,preparing:1,done:0,doneDays:7}:{...response(warehouseScope),items:String(path).includes('stage=preparing')?[r]:[],nextCursor:null});
 render(<ReservationWorkspace scope={warehouseScope}/>);await userEvent.click(await screen.findByRole('tab',{name:/En preparación/}));await userEvent.click(await screen.findByRole('button',{name:/Ruta/}));
 await screen.findByText(/Falta configuración/);expect(screen.getByRole('button',{name:'Terminar solicitud'})).toHaveProperty('disabled',true);
});
it('selecting product with Tab focuses quantity without creating a request',async()=>{
 mock.mockImplementation(async(_s,path)=>path==='workspace'?{...response(),enabled:true,capabilities:['supply.reserve','supply.read']}:{...response(),items:path.startsWith('products')?[{id:81,name:'Sin stock',code:'ZERO',uom:'Unidades',rounding:1,companyId:1,available:0}]:[],nextCursor:null});
 render(<ReservationWorkspace scope={sellerScope}/>);const search=await screen.findByRole('combobox',{name:'Buscar por nombre o clave'});await userEvent.click(search);await screen.findByRole('option',{name:/Sin stock/});await userEvent.tab();
 expect(document.activeElement).toBe(screen.getByLabelText('Cantidad de Sin stock'));expect(mock.mock.calls.every(([, ,body])=>body===undefined)).toBe(true);
 await userEvent.click(search);await userEvent.tab();expect(screen.getAllByLabelText('Cantidad de Sin stock')).toHaveLength(1);
});
it('uncertain request preserves UUID on explicit retry and never submits from selection',async()=>{
 Object.defineProperty(navigator,'locks',{configurable:true,value:{request:async(_key:string,work:()=>unknown)=>work()}});
 const bodies:Record<string,unknown>[]=[];
 mock.mockImplementation(async(_s,path,body)=>{
  if(body){bodies.push(body);throw Error('Conexión interrumpida');}
  return path==='workspace'?{...response(),enabled:true,capabilities:['supply.reserve','supply.read']}:{...response(),items:path.startsWith('products')?[{id:81,name:'P',code:'P',uom:'Unidades',rounding:1,companyId:1}]:[],nextCursor:null};
 });
 render(<ReservationWorkspace scope={sellerScope}/>);await userEvent.click(await screen.findByRole('combobox',{name:'Buscar por nombre o clave'}));await screen.findByRole('option',{name:/P.*pzas/});await userEvent.tab();await userEvent.type(screen.getByLabelText('Cantidad de P'),'2');await userEvent.click(screen.getByText('Reservar solicitud completa'));
 await screen.findByText('Resultado por confirmar');await userEvent.click(screen.getByText('Reintentar mismo folio'));await waitFor(()=>expect(bodies).toHaveLength(2));expect(bodies[0]).toEqual(bodies[1]);
});
function preparingFixture(revision=0){
 const fraction={...requestFixture.fractions[0],revision,state:'preparing',canDraft:true,canConfirm:true,availability:{'81':12}};
 return {...requestFixture,state:'preparing',canCancel:false,scope:response(warehouseScope).scope,fractions:[fraction]};
}
it('«Terminar solicitud» waits for every «Listo», shows a review and sends one finish with the saved revision',async()=>{
 Object.defineProperty(navigator,'locks',{configurable:true,value:{request:async(_k:string,work:()=>unknown)=>work()}});
 const r=preparingFixture(3);
 mock.mockImplementation(async(_s,path,body)=>{if(body)throw Error('Resultado incierto');return path==='warehouse/workspace'?{...response(warehouseScope),enabled:true,capabilities:['supply.start','supply.draft','supply.confirm']}:path==='warehouse/summary'?{...response(warehouseScope),received:0,preparing:1,done:0,doneDays:7}:{...response(warehouseScope),items:String(path).includes('stage=preparing')?[r]:[],nextCursor:null};});
 render(<ReservationWorkspace scope={warehouseScope}/>);await userEvent.click(await screen.findByRole('tab',{name:/En preparación/}));await userEvent.click(await screen.findByRole('button',{name:/Ruta/}));
 const finish=await screen.findByRole('button',{name:'Terminar solicitud'});expect(finish).toHaveProperty('disabled',true);
 await userEvent.click(screen.getByRole('button',{name:'Listo'}));expect(finish).toHaveProperty('disabled',false);
 await userEvent.click(finish);expect(mock.mock.calls.filter(([, ,b])=>b)).toHaveLength(0);
 await userEvent.click(screen.getByText('Confirmar y mover mercancía'));await screen.findByText('Resultado por confirmar');
 const writes=mock.mock.calls.filter(([, ,b])=>b);expect(writes).toHaveLength(1);expect(writes[0][1]).toBe('warehouse/finish');
 expect(writes[0][2]).toMatchObject({revision:3,linkId:91,requestId:requestFixture.requestId,lines:[{productId:81,quantity:12,reason:''}]});
});
it('Surtir above Disponible shows a message and goes back to the default; a shortage starts at Disponible with «Faltante»',async()=>{
 const r=preparingFixture();r.fractions[0].availability={'81':8};
 mock.mockImplementation(async(_s,path)=>path==='warehouse/workspace'?{...response(warehouseScope),enabled:true,capabilities:['supply.draft','supply.confirm']}:path==='warehouse/summary'?{...response(warehouseScope),received:0,preparing:1,done:0,doneDays:7}:{...response(warehouseScope),items:String(path).includes('stage=preparing')?[r]:[],nextCursor:null});
 render(<ReservationWorkspace scope={warehouseScope}/>);await userEvent.click(await screen.findByRole('tab',{name:/En preparación/}));await userEvent.click(await screen.findByRole('button',{name:/Ruta/}));
 const input=await screen.findByLabelText('Surtir Producto');expect(input).toHaveProperty('value','8');expect(screen.getAllByText('Faltante').length).toBeGreaterThan(0);
 expect(screen.getByLabelText('Motivo')).toHaveProperty('value','Sin existencia suficiente');
 await userEvent.clear(input);await userEvent.type(input,'9');
 expect(await screen.findByText(/No puedes surtir más de lo disponible: hay 8 Unidades/)).toBeTruthy();expect(input).toHaveProperty('value','8');
});
it('keeps successful receipt until explicit continue so another tab cannot silently start a new UUID',async()=>{
 Object.defineProperty(navigator,'locks',{configurable:true,value:{request:async(_k:string,work:()=>unknown)=>work()}});
 mock.mockImplementation(async(_s,path,body)=>body?{...requestFixture,requestId:body.requestId}:path==='workspace'?{...response(),enabled:true,capabilities:['supply.reserve','supply.read']}:{...response(),items:path.startsWith('products')?[{id:81,name:'P',code:'P',uom:'Unidades',rounding:1,companyId:1}]:[],nextCursor:null});
 render(<ReservationWorkspace scope={sellerScope}/>);await userEvent.click(await screen.findByRole('combobox',{name:'Buscar por nombre o clave'}));await screen.findByRole('option',{name:/P.*pzas/});await userEvent.tab();await userEvent.type(screen.getByLabelText('Cantidad de P'),'12');await userEvent.click(screen.getByText('Reservar solicitud completa'));
 await screen.findByText('Solicitud enviada a Almacén');expect(screen.getByText('Reservar solicitud completa').closest('fieldset')).toHaveProperty('disabled',true);
});
it('rejects warehouse receipt with matching UUID but another assignment',async()=>{
 Object.defineProperty(navigator,'locks',{configurable:true,value:{request:async(_k:string,work:()=>unknown)=>work()}});
 const r={...requestFixture,canCancel:false,scope:response(warehouseScope).scope,fractions:[{...requestFixture.fractions[0],canStart:true}]};
 mock.mockImplementation(async(_s,path,body)=>body?{...r,assignmentId:52}:path==='warehouse/workspace'?{...response(warehouseScope),enabled:true,capabilities:['supply.start']}:path==='warehouse/summary'?{...response(warehouseScope),received:1,preparing:0,done:0,doneDays:7}:{...response(warehouseScope),items:[r],nextCursor:null});
 render(<ReservationWorkspace scope={warehouseScope}/>);await userEvent.click(await screen.findByRole('button',{name:/Ruta/}));await userEvent.click(await screen.findByText('Comenzar preparación'));
 await screen.findByText('Resultado por confirmar');expect(screen.queryByText('Solicitud enviada a Almacén')).toBeNull();
});
it('failed refresh after confirmed receipt keeps the original journal blocking further writes',async()=>{
 Object.defineProperty(navigator,'locks',{configurable:true,value:{request:async(_k:string,work:()=>unknown)=>work()}});
 let failRefresh=false;mock.mockImplementation(async(_s,path,body)=>{
  if(body)return {...requestFixture,requestId:body.requestId};if(failRefresh)throw Error('Consulta no disponible');
  return path==='workspace'?{...response(),enabled:true,capabilities:['supply.reserve','supply.read']}:{...response(),items:path.startsWith('products')?[{id:81,name:'P',code:'P',uom:'Unidades',rounding:1,companyId:1}]:[],nextCursor:null};
 });
 render(<ReservationWorkspace scope={sellerScope}/>);await userEvent.click(await screen.findByRole('combobox',{name:'Buscar por nombre o clave'}));await screen.findByRole('option',{name:/P.*pzas/});await userEvent.tab();await userEvent.type(screen.getByLabelText('Cantidad de P'),'12');await userEvent.click(screen.getByText('Reservar solicitud completa'));
 await screen.findByText('Solicitud enviada a Almacén');await waitFor(()=>expect(screen.getByText('Continuar')).toHaveProperty('disabled',false));failRefresh=true;await userEvent.click(screen.getByText('Continuar'));await screen.findByRole('alert');
 expect(screen.getByText('Solicitud enviada a Almacén')).toBeTruthy();const {readAttempt}=await import('./journal');expect(readAttempt(localStorage,sellerScope)?.status).toBe('confirmed');
});
it('serializes catalog pagination while preserving cart',async()=>{
 let pages=0;mock.mockImplementation(async(_s,path)=>{
  if(path.includes('products?after=50')){pages++;return new Promise(()=>{});}
  return path==='workspace'?{...response(),enabled:true,capabilities:['supply.reserve','supply.read']}:{...response(),items:[],nextCursor:path.startsWith('products')?50:null};
 });
 render(<ReservationWorkspace scope={sellerScope}/>);await screen.findByText('Más productos');await userEvent.dblClick(screen.getByText('Más productos'));expect(pages).toBe(1);
});
it('a renewed session expiry does not reload the product list while the seller types (owner 2026-11-28)',async()=>{
 mock.mockImplementation(async(_s,path)=>path==='workspace'?{...response(),enabled:true,capabilities:['supply.reserve','supply.read','supply.cancel-own']}:{...response(),items:[],nextCursor:null});
 const view=render(<ReservationWorkspace scope={sellerScope}/>);await screen.findByText('Reservar solicitud completa');
 await waitFor(()=>expect(mock.mock.calls.some(c=>String(c[1]).startsWith('products'))).toBe(true));
 const before=mock.mock.calls.length;
 view.rerender(<ReservationWorkspace scope={{...sellerScope,expiresAt:sellerScope.expiresAt+60_000}}/>);
 view.rerender(<ReservationWorkspace scope={{...sellerScope,expiresAt:sellerScope.expiresAt+120_000}}/>);
 await new Promise(r=>setTimeout(r,400));
 expect(mock.mock.calls.length).toBe(before);
});
it('solicita nuevas primero en todas las páginas, deduplica y reinicia al actualizar',async()=>{
 const row=(n:number)=>({...requestFixture,requestId:`11111111-1111-4111-8111-${String(n).padStart(12,'0')}`,folio:`SOL${n}`});let fresh=0;
 mock.mockImplementation(async(_s,path)=>{
  if(path==='workspace')return {...response(),enabled:true,capabilities:['supply.read']};
  if(path==='requests?order=newest'){fresh++;return {...response(),items:fresh===1?[row(30),row(20)]:[row(99),row(30)],nextCursor:20};}
  if(path==='requests?order=newest&after=20&limit=50')return {...response(),items:[row(20),row(10)],nextCursor:10};
  if(path==='requests?order=newest&after=10&limit=50')return {...response(),items:[row(5)],nextCursor:null};
  return {...response(),items:[],nextCursor:null};
 });
 render(<ReservationWorkspace scope={sellerScope}/>);await screen.findByText('Folio SOL30');
 await userEvent.click(screen.getByRole('button',{name:'Ver más solicitudes'}));await screen.findByText('Folio SOL10');
 expect(screen.getAllByText(/^Folio SOL/).map(x=>x.textContent)).toEqual(['Folio SOL30','Folio SOL20','Folio SOL10']);
 await userEvent.click(screen.getByRole('button',{name:'Ver más solicitudes'}));await screen.findByText('Folio SOL5');expect(screen.queryByRole('button',{name:'Ver más solicitudes'})).toBeNull();
 await userEvent.click(screen.getByRole('button',{name:'Actualizar'}));await screen.findByText('Folio SOL99');expect(screen.queryByText('Folio SOL5')).toBeNull();
 expect(mock.mock.calls.filter(([,p])=>p.startsWith('requests')).every(([,p])=>p.includes('order=newest'))).toBe(true);
});

it('quick capture: Enter after a quantity returns to an empty search and the newest line is on top',async()=>{
 const items=[{id:81,name:'[A1] A1 · Disco',code:'A1',uom:'Unidades',rounding:1,companyId:1},{id:82,name:'[B2] B2 · Balata',code:'B2',uom:'Unidades',rounding:1,companyId:1}];
 mock.mockImplementation(async(_s,path)=>path==='workspace'?{...response(),enabled:true,capabilities:['supply.reserve','supply.read']}:{...response(),items:path.startsWith('products')?items.filter(i=>!/q=B/.test(path)||i.code==='B2'):[],nextCursor:null});
 render(<ReservationWorkspace scope={sellerScope}/>);const search=await screen.findByRole('combobox',{name:'Buscar por nombre o clave'});
 await userEvent.click(search);await screen.findByRole('option',{name:/A1/});await userEvent.keyboard('{Enter}');
 await userEvent.type(screen.getByLabelText('Cantidad de [A1] A1 · Disco'),'5{Enter}');
 expect(document.activeElement).toBe(search);
 await userEvent.type(search,'B');await screen.findByRole('option',{name:/B2/});await waitFor(()=>expect(screen.getAllByRole('option')).toHaveLength(1));await userEvent.keyboard('{Enter}');
 await userEvent.type(screen.getByLabelText('Cantidad de [B2] B2 · Balata'),'3{Enter}');
 expect(document.activeElement).toBe(search);expect((search as HTMLInputElement).value).toBe('');
 expect(screen.getAllByRole('spinbutton').map(i=>i.getAttribute('aria-label'))).toEqual(['Cantidad de [B2] B2 · Balata','Cantidad de [A1] A1 · Disco']);
 expect(mock.mock.calls.every(([, ,body])=>body===undefined)).toBe(true);
});
it('quick capture: a pasted list adds exact claves, asks about doubtful ones and lists what was not found',async()=>{
 const catalog=[{id:81,name:'[CAT-1] 736V · NISSAN',code:'CAT-1',uom:'Unidades',rounding:1,companyId:1},{id:82,name:'[CAT-2] 750P · COMBI FR',code:'CAT-2',uom:'Unidades',rounding:1,companyId:1},{id:83,name:'[CAT-3] 750P · COMBI TL',code:'CAT-3',uom:'Unidades',rounding:1,companyId:1}];
 mock.mockImplementation(async(_s,path)=>{if(path==='workspace')return {...response(),enabled:true,capabilities:['supply.reserve','supply.read']};
  const q=decodeURIComponent(/q=([^&]*)/.exec(path)?.[1]??'').toUpperCase();return {...response(),items:path.startsWith('products')?catalog.filter(c=>c.name.toUpperCase().includes(q)):[],nextCursor:null};});
 render(<ReservationWorkspace scope={sellerScope}/>);await screen.findByText('Reservar solicitud completa');
 await userEvent.click(screen.getByText('Pegar o subir una lista de claves'));
 const box=screen.getByLabelText('Lista de claves y cantidades');await userEvent.click(box);await userEvent.paste('736V\t20\n736v 5\n750P 12\n999X 4\n8048');
 await userEvent.click(screen.getByText('Buscar y agregar'));
 await screen.findByText(/Agregamos 1 clave \(25 piezas\)/);
 expect((screen.getByLabelText('Cantidad de [CAT-1] 736V · NISSAN') as HTMLInputElement).value).toBe('25');
 expect(screen.getByRole('region',{name:'Claves no encontradas'}).textContent).toContain('999X 4');
 expect(screen.getByRole('region',{name:'Claves no encontradas'}).textContent).toContain('Falta la cantidad');
 await userEvent.click(screen.getByRole('button',{name:/750P COMBI TL · 12/}));
 expect((screen.getByLabelText('Cantidad de [CAT-3] 750P · COMBI TL') as HTMLInputElement).value).toBe('12');
 expect((box as HTMLTextAreaElement).value).toBe('999X 4\n8048');
 expect(mock.mock.calls.every(([, ,body])=>body===undefined)).toBe(true);
});
it('production 03/12: whole-piece stepper, rows with prices go to errors and the send names the failing product',async()=>{
 const catalog=[{id:81,name:'[CAT-1] 736V · NISSAN',code:'CAT-1',uom:'Units',rounding:0.01,companyId:1},{id:82,name:'[CAT-2] 8013EP · FORD',code:'CAT-2',uom:'Units',rounding:0.01,companyId:1}];
 mock.mockImplementation(async(_s,path)=>{if(path==='workspace')return {...response(),enabled:true,capabilities:['supply.reserve','supply.read']};
  const q=decodeURIComponent(/q=([^&]*)/.exec(path)?.[1]??'').toUpperCase();return {...response(),items:path.startsWith('products')?catalog.filter(c=>c.name.toUpperCase().includes(q)):[],nextCursor:null};});
 render(<ReservationWorkspace scope={sellerScope}/>);await screen.findByText('Reservar solicitud completa');
 await userEvent.click(screen.getByText('Pegar o subir una lista de claves'));
 const box=screen.getByLabelText('Lista de claves y cantidades');await userEvent.click(box);await userEvent.paste('736V\t10\n8013EP\tFORD BALATA\t10.98\n8013EP\t12\t9.99');
 await userEvent.click(screen.getByText('Buscar y agregar'));
 await screen.findByText(/Agregamos 1 clave \(10 piezas\)/);
 const region=screen.getByRole('region',{name:'Claves no encontradas'});
 expect(region.textContent).toContain('trae decimales');expect(region.textContent).toContain('Trae dos números');
 expect(screen.queryByLabelText('Cantidad de [CAT-2] 8013EP · FORD')).toBeNull();
 const input=screen.getByLabelText('Cantidad de [CAT-1] 736V · NISSAN') as HTMLInputElement;
 await userEvent.click(screen.getByRole('button',{name:'Menos [CAT-1] 736V · NISSAN'}));expect(input.value).toBe('9');
 await userEvent.click(screen.getByRole('button',{name:'Más [CAT-1] 736V · NISSAN'}));expect(input.value).toBe('10');
 await userEvent.clear(input);await userEvent.type(input,'9.99');
 await userEvent.click(screen.getByText('Reservar solicitud completa'));
 expect((await screen.findByText(/No se envió/)).textContent).toContain('CAT-1 (NISSAN): La cantidad «9.99» trae decimales');
 expect(mock.mock.calls.every(([, ,body])=>body===undefined)).toBe(true);
});
it('a request Odoo rejected as invalid_request says why and shows its internal code',async()=>{
 const {prepareAttempt,recordRejection}=await import('./journal');
 const a=prepareAttempt(localStorage,sellerScope,'requests',{purpose:'resupply',lines:Array.from({length:301},(_,i)=>({productId:i+1,quantity:i<2?9.99:3}))});
 recordRejection(localStorage,sellerScope,a.id,'invalid_request');
 mock.mockImplementation(async(_s,path)=>path==='workspace'?{...response(),enabled:true,capabilities:['supply.reserve','supply.read']}:{...response(),items:[],nextCursor:null});
 render(<ReservationWorkspace scope={sellerScope}/>);
 const box=(await screen.findByText('No se aplicó')).closest('section') as HTMLElement;
 expect(box.textContent).toContain('Llevaba 301 productos y el máximo es 300 por solicitud.');
 expect(box.textContent).toContain('2 productos llevaban cantidad con decimales');
 expect(box.textContent).toContain('Código interno (para soporte): '+a.id);
});
it('a rejection with Odoo «detail» names the product, also after reload',async()=>{
 const {prepareAttempt,recordRejection}=await import('./journal');
 const a=prepareAttempt(localStorage,sellerScope,'requests',{purpose:'resupply',lines:[{productId:7,quantity:9.99}]});
 recordRejection(localStorage,sellerScope,a.id,'invalid_request',{reason:'quantity_not_whole',productId:7,quantity:9.99,productCode:'VAFRI-8013595',productName:'8013EP · FORD'});
 mock.mockImplementation(async(_s,path)=>path==='workspace'?{...response(),enabled:true,capabilities:['supply.reserve','supply.read']}:{...response(),items:[],nextCursor:null});
 render(<ReservationWorkspace scope={sellerScope}/>);
 const box=(await screen.findByText('No se aplicó')).closest('section') as HTMLElement;
 expect(box.textContent).toContain('VAFRI-8013595 (8013EP · FORD): la cantidad 9.99 trae decimales');
});
it('stock_insufficient names the products and «Ajustar a lo disponible» lowers the slip (production 04/12)',async()=>{
 const {ReservationRequestError}=await vi.importActual<typeof import('./client')>('./client');
 const catalog=[{id:81,name:'[CAT-1] 736V · NISSAN',code:'CAT-1',uom:'Units',rounding:0.01,companyId:1},{id:82,name:'[CAT-2] 750P · COMBI',code:'CAT-2',uom:'Units',rounding:0.01,companyId:1},{id:83,name:'[CAT-3] 1188 · TSURU',code:'CAT-3',uom:'Units',rounding:0.01,companyId:1}];
 const detail={reason:'stock_insufficient',lines:[{productId:81,productCode:'CAT-1',productName:'736V',requested:20,available:8},{productId:83,productCode:'CAT-3',productName:'1188',requested:4,available:0}]};
 mock.mockImplementation(async(_s,path,body)=>{if(path==='workspace')return {...response(),enabled:true,capabilities:['supply.reserve','supply.read']};
  if(body)throw new ReservationRequestError('stock_insufficient',false,detail);
  const q=decodeURIComponent(/q=([^&]*)/.exec(path)?.[1]??'').toUpperCase();return {...response(),items:path.startsWith('products')?catalog.filter(c=>c.name.toUpperCase().includes(q)):[],nextCursor:null};});
 render(<ReservationWorkspace scope={sellerScope}/>);await screen.findByText('Reservar solicitud completa');
 await userEvent.click(screen.getByText('Pegar o subir una lista de claves'));
 const box=screen.getByLabelText('Lista de claves y cantidades');await userEvent.click(box);await userEvent.paste('736V 20\n750P 5\n1188 4');
 await userEvent.click(screen.getByText('Buscar y agregar'));await screen.findByText(/Agregamos 3 claves/);
 await userEvent.click(screen.getByText('Reservar solicitud completa'));
 const notice=(await screen.findByText('No se aplicó')).closest('section') as HTMLElement;
 expect(notice.textContent).toContain('No alcanza la existencia en 2 productos: CAT-1 (pediste 20, hay 8); CAT-3 (pediste 4, hay 0)');
 await userEvent.click(screen.getByRole('button',{name:'Ajustar a lo disponible'}));
 await screen.findByText('Ajustamos 1 producto a lo disponible y quitamos 1 sin existencia. Revisa y vuelve a enviar.');
 expect((screen.getByLabelText('Cantidad de [CAT-1] 736V · NISSAN') as HTMLInputElement).value).toBe('8');
 expect((screen.getByLabelText('Cantidad de [CAT-2] 750P · COMBI') as HTMLInputElement).value).toBe('5');
 expect(screen.queryByLabelText('Cantidad de [CAT-3] 1188 · TSURU')).toBeNull();
 expect(screen.queryByText('No se aplicó')).toBeNull();
});

async function finishWith(fail:(attempt:number)=>Error){
 Object.defineProperty(navigator,'locks',{configurable:true,value:{request:async(_k:string,work:()=>unknown)=>work()}});
 const r=preparingFixture(3);let attempt=0;
 mock.mockImplementation(async(_s,path,body)=>{if(body)throw fail(++attempt);return path==='warehouse/workspace'?{...response(warehouseScope),enabled:true,capabilities:['supply.start','supply.draft','supply.confirm']}:path==='warehouse/summary'?{...response(warehouseScope),received:0,preparing:1,done:0,doneDays:7}:{...response(warehouseScope),items:String(path).includes('stage=preparing')?[r]:[],nextCursor:null};});
 render(<ReservationWorkspace scope={warehouseScope}/>);await userEvent.click(await screen.findByRole('tab',{name:/En preparación/}));await userEvent.click(await screen.findByRole('button',{name:/Ruta/}));
 await userEvent.click(await screen.findByRole('button',{name:'Listo'}));await userEvent.click(screen.getByRole('button',{name:'Terminar solicitud'}));
 await userEvent.click(screen.getByText('Confirmar y mover mercancía'));
 return ()=>mock.mock.calls.filter(([, ,b])=>b);
}
it('production 08/12: Almacén waits 60 s and asks once more with the same folio when the result is unknown',async()=>{
 const writes=await finishWith(()=>new ReservationRequestError('network',true));
 await screen.findByText('Resultado por confirmar');
 expect(writes()).toHaveLength(2);
 expect(writes()[1][2]).toEqual(writes()[0][2]);
 expect(writes().every(([, , ,_signal,timeout])=>timeout===WAREHOUSE_ACTION_TIMEOUT_MS)).toBe(true);
});
it('a definite rejection is not sent again',async()=>{
 const writes=await finishWith(()=>new ReservationRequestError('stock_insufficient',false));
 await waitFor(()=>expect(writes()).toHaveLength(1));
 expect(screen.queryByText('Resultado por confirmar')).toBeNull();
});
it('seller «Solicitar mercancía» keeps the route but drops the duplicated link row inside the portal shell',async()=>{
 const {InShell}=await import('@/ui/shell-context');
 mock.mockImplementation(async(_s,path)=>path==='workspace'?{...response(),enabled:true,capabilities:['supply.reserve','supply.read','supply.cancel-own']}:{...response(),items:[],nextCursor:null});
 render(<ReservationWorkspace scope={sellerScope}/>);await screen.findByText('Reservar solicitud completa');
 expect(screen.getByRole('link',{name:'VAFRI · Cambiar acceso'})).toBeTruthy();
 cleanup();
 render(<InShell.Provider value={true}><ReservationWorkspace scope={sellerScope}/></InShell.Provider>);await screen.findByText('Reservar solicitud completa');
 expect(screen.queryByRole('link',{name:'VAFRI · Cambiar acceso'})).toBeNull();
 expect(screen.queryByRole('link',{name:'Mi minialmacén'})).toBeNull();
 expect(screen.getByRole('heading',{name:'Solicitar mercancía'})).toBeTruthy();
 expect(screen.getByText('Ruta')).toBeTruthy();
});
