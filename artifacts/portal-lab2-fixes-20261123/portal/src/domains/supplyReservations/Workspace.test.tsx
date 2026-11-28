import React from 'react';
import {afterEach,expect,it,vi} from 'vitest';
import {cleanup,render,screen,waitFor} from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import {ReservationWorkspace} from './Workspace';
import {sellerScope,warehouseScope,requestFixture} from './fixtures';
vi.mock('./client',async()=>{const actual=await vi.importActual('./client');return {...actual,reservationRequest:vi.fn()};});
import {reservationRequest} from './client';
const mock=vi.mocked(reservationRequest);
afterEach(()=>{cleanup();vi.resetAllMocks();localStorage.clear();});
function response(scope= sellerScope){return {version:2,contractVersion:'2.0.0',scope:scope.role==='seller'?{identityId:41,assignmentId:51,portalAccessId:'supply:51'}:{identityId:42,companyId:1,portalAccessId:'wh:1'},identityId:scope.identityId,portalAccessId:scope.accessId,...(scope.role==='seller'?{assignmentId:51,routeId:61,routeName:'Ruta'}:{companyId:1})};}
it('requires server capability and does not expose legacy writing when disabled',async()=>{
 mock.mockResolvedValue({...response(),enabled:false,capabilities:[]});
 render(<ReservationWorkspace scope={sellerScope} legacy={<p>Consulta anterior</p>}/>);
 await screen.findByText('Consulta anterior');expect(screen.queryByRole('button',{name:'Reservar solicitud completa'})).toBeNull();
});
it('seller chooses purpose, no acceptance action',async()=>{
 mock.mockImplementation(async(_s,path)=>path==='workspace'?{...response(),enabled:true,capabilities:['supply.reserve','supply.read','supply.cancel-own']}:{...response(),items:path==='requests'?[requestFixture]:[],nextCursor:null});
 render(<ReservationWorkspace scope={sellerScope}/>);await screen.findByText('Reservar solicitud completa');
 expect(screen.queryByRole('button',{name:/aceptar/i})).toBeNull();expect(screen.getByRole('radiogroup',{name:'Tipo de solicitud'})).toBeTruthy();await userEvent.click(screen.getByRole('radio',{name:'Para un cliente'}));expect(screen.getByRole('radiogroup',{name:'Modalidad'})).toBeTruthy();expect(screen.getByRole('radio',{name:'En mi camioneta'})).toHaveProperty('checked',true);
});
it('warehouse shows explicit block and never claims customer delivery',async()=>{
 const fraction={...requestFixture.fractions[0],state:'preparing',canDraft:true,blockingReason:'draft_configuration_required',destination:null};
 const r={...requestFixture,canCancel:false,scope:response(warehouseScope).scope,fractions:[fraction]};
 mock.mockImplementation(async(_s,path)=>path==='warehouse/workspace'?{...response(warehouseScope),enabled:true,capabilities:['supply.start','supply.draft','supply.confirm']}:{...response(warehouseScope),items:[r],nextCursor:null});
 render(<ReservationWorkspace scope={warehouseScope}/>);await screen.findByText(/Falta configuración/);expect(screen.getByRole('button',{name:'Revisar confirmación final'})).toHaveProperty('disabled',true);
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
 render(<ReservationWorkspace scope={sellerScope}/>);await userEvent.click(await screen.findByRole('combobox',{name:'Buscar por nombre o clave'}));await screen.findByRole('option',{name:/P.*Unidades/});await userEvent.tab();await userEvent.type(screen.getByLabelText('Cantidad de P'),'2');await userEvent.click(screen.getByText('Reservar solicitud completa'));
 await screen.findByText('Resultado por confirmar');await userEvent.click(screen.getByText('Reintentar mismo folio'));await waitFor(()=>expect(bodies).toHaveLength(2));expect(bodies[0]).toEqual(bodies[1]);
});
it('saving draft sends explicit zero with reason and never confirms movement',async()=>{
 Object.defineProperty(navigator,'locks',{configurable:true,value:{request:async(_k:string,work:()=>unknown)=>work()}});
 const fraction={...requestFixture.fractions[0],state:'preparing',canDraft:true,canConfirm:true};
 const r={...requestFixture,state:'preparing',canCancel:false,scope:response(warehouseScope).scope,fractions:[fraction]};
 mock.mockImplementation(async(_s,path,body)=>{if(body)throw Error('Resultado incierto');return path==='warehouse/workspace'?{...response(warehouseScope),enabled:true,capabilities:['supply.draft','supply.confirm']}:{...response(warehouseScope),items:path.startsWith('warehouse/products')?[]:[r],nextCursor:null};});
 render(<ReservationWorkspace scope={warehouseScope}/>);const qty=await screen.findByLabelText('Producto · Unidades');await userEvent.clear(qty);await userEvent.type(qty,'0');await userEvent.type(screen.getByLabelText('Motivo de ajuste de Producto'),'Retirar de esta entrega');await userEvent.click(screen.getByText('Guardar borrador sin movimiento'));
 await screen.findByText('Resultado por confirmar');const writes=mock.mock.calls.filter(([, ,b])=>b);expect(writes).toHaveLength(1);expect(writes[0][1]).toBe('warehouse/draft');expect(writes[0][2]).toMatchObject({revision:0,lines:[{productId:81,quantity:0,reason:'Retirar de esta entrega'}]});
});
it('warehouse requires explicit review before final confirmation and sends saved revision',async()=>{
 Object.defineProperty(navigator,'locks',{configurable:true,value:{request:async(_k:string,work:()=>unknown)=>work()}});
 const fraction={...requestFixture.fractions[0],revision:3,state:'preparing',canDraft:true,canConfirm:true};
 const r={...requestFixture,state:'preparing',canCancel:false,scope:response(warehouseScope).scope,fractions:[fraction]};
 mock.mockImplementation(async(_s,path,body)=>{if(body)throw Error('Resultado incierto');return path==='warehouse/workspace'?{...response(warehouseScope),enabled:true,capabilities:['supply.draft','supply.confirm']}:{...response(warehouseScope),items:path.startsWith('warehouse/products')?[]:[r],nextCursor:null};});
 render(<ReservationWorkspace scope={warehouseScope}/>);await screen.findByText('Revisar confirmación final');expect(screen.queryByText('Confirmar y mover mercancía')).toBeNull();await userEvent.click(screen.getByText('Revisar confirmación final'));expect(mock.mock.calls.filter(([, ,b])=>b)).toHaveLength(0);await userEvent.click(screen.getByText('Confirmar y mover mercancía'));await screen.findByText('Resultado por confirmar');expect(mock.mock.calls.find(([,path,b])=>path==='warehouse/confirm'&&b)?.[2]).toMatchObject({revision:3,linkId:91,requestId:requestFixture.requestId});
});
it('keeps successful receipt until explicit continue so another tab cannot silently start a new UUID',async()=>{
 Object.defineProperty(navigator,'locks',{configurable:true,value:{request:async(_k:string,work:()=>unknown)=>work()}});
 mock.mockImplementation(async(_s,path,body)=>body?{...requestFixture,requestId:body.requestId}:path==='workspace'?{...response(),enabled:true,capabilities:['supply.reserve','supply.read']}:{...response(),items:path.startsWith('products')?[{id:81,name:'P',code:'P',uom:'Unidades',rounding:1,companyId:1}]:[],nextCursor:null});
 render(<ReservationWorkspace scope={sellerScope}/>);await userEvent.click(await screen.findByRole('combobox',{name:'Buscar por nombre o clave'}));await screen.findByRole('option',{name:/P.*Unidades/});await userEvent.tab();await userEvent.type(screen.getByLabelText('Cantidad de P'),'12');await userEvent.click(screen.getByText('Reservar solicitud completa'));
 await screen.findByText('Solicitud enviada a Almacén');expect(screen.getByText('Reservar solicitud completa').closest('fieldset')).toHaveProperty('disabled',true);
});
it('rejects warehouse receipt with matching UUID but another assignment',async()=>{
 Object.defineProperty(navigator,'locks',{configurable:true,value:{request:async(_k:string,work:()=>unknown)=>work()}});
 const r={...requestFixture,canCancel:false,scope:response(warehouseScope).scope,fractions:[{...requestFixture.fractions[0],canStart:true}]};
 mock.mockImplementation(async(_s,path,body)=>body?{...r,assignmentId:52}:path==='warehouse/workspace'?{...response(warehouseScope),enabled:true,capabilities:['supply.start']}:{...response(warehouseScope),items:[r],nextCursor:null});
 render(<ReservationWorkspace scope={warehouseScope}/>);await userEvent.click(await screen.findByText('Comenzar preparación'));
 await screen.findByText('Resultado por confirmar');expect(screen.queryByText('Solicitud enviada a Almacén')).toBeNull();
});
it('failed refresh after confirmed receipt keeps the original journal blocking further writes',async()=>{
 Object.defineProperty(navigator,'locks',{configurable:true,value:{request:async(_k:string,work:()=>unknown)=>work()}});
 let failRefresh=false;mock.mockImplementation(async(_s,path,body)=>{
  if(body)return {...requestFixture,requestId:body.requestId};if(failRefresh)throw Error('Consulta no disponible');
  return path==='workspace'?{...response(),enabled:true,capabilities:['supply.reserve','supply.read']}:{...response(),items:path.startsWith('products')?[{id:81,name:'P',code:'P',uom:'Unidades',rounding:1,companyId:1}]:[],nextCursor:null};
 });
 render(<ReservationWorkspace scope={sellerScope}/>);await userEvent.click(await screen.findByRole('combobox',{name:'Buscar por nombre o clave'}));await screen.findByRole('option',{name:/P.*Unidades/});await userEvent.tab();await userEvent.type(screen.getByLabelText('Cantidad de P'),'12');await userEvent.click(screen.getByText('Reservar solicitud completa'));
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
