import React from 'react';
import {act,cleanup,fireEvent,render,screen,within} from '@testing-library/react';
import {afterEach,beforeEach,expect,it,vi} from 'vitest';
import {AttentionReal} from './AttentionReal';
import {AttentionError} from './real-api';
import {PortalScopeContext} from '@/auth/PortalGuard';
// Synthetic fixtures only. Mock the API boundary to exercise the real UI lifecycle.
// eslint-disable-next-line @typescript-eslint/no-explicit-any
const mock=vi.hoisted(()=>({api:null as any}));
vi.mock('./real-api',async original=>({...await original<typeof import('./real-api')>(),AttentionApi:class {constructor(){return mock.api;}}}));
const session={employeeId:'qa-search',deviceId:'qa-device',employeeNumber:'QA',name:'QA',companyId:'1',role:'attention',expiresAt:'2099-01-01T00:00:00Z',csrfToken:'synthetic'};
const contacts=[{id:'partner:41',name:'QA Homónimo',address:'QA Uno',phone:'000'},{id:'partner:42',name:'QA Homónimo',address:'QA Dos'}];
beforeEach(()=>{
 window.history.replaceState(null,'','/atencion#clientes');
 mock.api={session,restore:vi.fn().mockResolvedValue(session),checkSession:vi.fn().mockResolvedValue(session),applications:vi.fn().mockResolvedValue({applications:[]}),routes:vi.fn().mockResolvedValue({routes:[{id:'route:1',revision:1,name:'QA Ruta',sellerName:'QA',startDate:'2026-11-14',endDate:'2026-11-20',stops:[]}]}),customers:vi.fn().mockResolvedValue({customers:[{id:'partner:21',name:'QA Autorizado',address:'QA'}]}),contacts:vi.fn().mockResolvedValue({contacts}),decide:vi.fn(),visit:vi.fn(),logout:vi.fn().mockResolvedValue(undefined)};
});
afterEach(()=>{cleanup();window.history.replaceState(null,'','/atencion');});
// The authorized list now lives in the shared customer workspace; this section keeps the contact lookup.
async function search(){await screen.findByLabelText('Nombre o teléfono del contacto');fireEvent.change(screen.getByLabelText('Nombre o teléfono del contacto'),{target:{value:'QA'}});fireEvent.click(screen.getByRole('button',{name:'Buscar contactos'}));}
it('keeps two homonymous contact IDs read-only and outside eligible visit options',async()=>{
 render(<AttentionReal/>);await search();const buttons=await screen.findAllByRole('button',{name:'Ver contacto QA Homónimo'});expect(buttons).toHaveLength(2);fireEvent.click(buttons[1]);expect(within(screen.getByRole('region',{name:'Detalle del contacto'})).getByText('partner:42')).toBeTruthy();expect(mock.api.contacts).toHaveBeenCalledWith('QA');fireEvent.click(screen.getByRole('button',{name:'Ir a visitas extraordinarias'}));const select=screen.getByLabelText('Cliente autorizado');expect(within(select).queryByText('QA Homónimo')).toBeNull();expect(within(select).getByText('QA Autorizado')).toBeTruthy();expect(mock.api.decide).not.toHaveBeenCalled();expect(mock.api.visit).not.toHaveBeenCalled();
});
it('clears prior results while loading, on edits, and after failure',async()=>{
 render(<AttentionReal/>);await search();await screen.findAllByRole('button',{name:'Ver contacto QA Homónimo'});mock.api.contacts.mockRejectedValueOnce(new AttentionError('service_unavailable',503));fireEvent.click(screen.getByRole('button',{name:'Buscar contactos'}));expect(screen.queryByText('QA Uno')).toBeNull();await screen.findByText(/No fue posible buscar contactos/);expect(screen.queryByText('QA Uno')).toBeNull();fireEvent.change(screen.getByLabelText('Nombre o teléfono del contacto'),{target:{value:'Q'}});expect(screen.getByRole('button',{name:'Buscar contactos'}).hasAttribute('disabled')).toBe(true);
});
it('discards late responses after scope changes and logout',async()=>{
 let resolve!:(value:{contacts:typeof contacts})=>void;
 mock.api.contacts.mockImplementationOnce(()=>new Promise(r=>{resolve=r;}));
 const view=render(<PortalScopeContext.Provider value={{companyId:'1',identityId:'qa-search',accessId:'qa-access'}}><AttentionReal/></PortalScopeContext.Provider>);await search();
 view.rerender(<PortalScopeContext.Provider value={{companyId:'2',identityId:'qa-search',accessId:'qa-access-2'}}><AttentionReal/></PortalScopeContext.Provider>);
 await act(async()=>resolve({contacts}));expect(screen.queryByText('QA Uno')).toBeNull();
 fireEvent.click(screen.getByRole('button',{name:'Cerrar sesión'}));await screen.findByRole('heading',{name:'Vafri Atención'});expect(screen.queryByText('QA Uno')).toBeNull();
});
it('clears the directory on search session rejection',async()=>{
 render(<AttentionReal unified/>);mock.api.contacts.mockRejectedValueOnce(new AttentionError('unauthenticated',401));await search();await screen.findByRole('link',{name:'Ir al acceso único'});expect(screen.queryByRole('region',{name:'Detalle del contacto'})).toBeNull();
});
it('cancels an in-flight search when cleared or when refresh fails',async()=>{
 let resolve!:(value:{contacts:typeof contacts})=>void;
 mock.api.contacts.mockImplementationOnce(()=>new Promise(r=>{resolve=r;}));
 render(<AttentionReal/>);await search();fireEvent.click(screen.getByRole('button',{name:'Limpiar búsqueda'}));await act(async()=>resolve({contacts}));expect(screen.queryByText('QA Uno')).toBeNull();
 await search();await screen.findAllByRole('button',{name:'Ver contacto QA Homónimo'});mock.api.customers.mockRejectedValueOnce(new AttentionError('service_unavailable',503));fireEvent.click(screen.getByRole('button',{name:'Actualizar'}));expect(screen.queryByText('QA Uno')).toBeNull();await screen.findByText(/No se pudo consultar el directorio/);expect(screen.queryByRole('region',{name:'Consulta de contactos'})).toBeNull();
});
it('discards an in-flight response after logout',async()=>{
 let resolve!:(value:{contacts:typeof contacts})=>void;
 mock.api.contacts.mockImplementationOnce(()=>new Promise(r=>{resolve=r;}));
 render(<AttentionReal/>);await search();fireEvent.click(screen.getByRole('button',{name:'Cerrar sesión'}));await screen.findByRole('heading',{name:'Vafri Atención'});await act(async()=>resolve({contacts}));expect(screen.queryByText('QA Uno')).toBeNull();
});
it('opens an application review without approving or returning the customer',async()=>{
 window.history.replaceState(null,'','/atencion');
 mock.api.applications.mockResolvedValue({applications:[{id:'qa-application',revision:1,state:'received',receivedAt:'2026-11-29T16:00:00Z',payload:{businessName:'Cliente de prueba',contactName:'Contacto',phone:'000',address:'Domicilio sintético',routeNotes:'Visita de prueba'}}]});
 render(<AttentionReal/>);
 const summary=await screen.findByText('Revisar alta');const details=summary.closest('details')!;
 expect(details.open).toBe(false);fireEvent.click(summary);expect(details.open).toBe(true);
 expect(screen.getByLabelText('Motivo de la decisión')).toBeTruthy();expect(mock.api.decide).not.toHaveBeenCalled();expect(mock.api.visit).not.toHaveBeenCalled();
});
