import React from 'react';
import {afterEach, beforeEach, describe, expect, it, vi} from 'vitest';
import {cleanup, fireEvent, render, screen, within} from '@testing-library/react';
import type {PortalSession} from '@/auth/portal-api';
import {VafriEntry} from './VafriEntry';
import {entryDestination} from './entry';
const state=vi.hoisted(()=>({session:null as PortalSession|null,loading:false,error:''}));
vi.mock('@/auth/use-portal-session',()=>({usePortalSession:()=>state}));
vi.mock('next/link',()=>({default:({children,...props}:React.ComponentProps<'a'>)=><a {...props}>{children}</a>}));
function session(role:'attention'|'accounting'|'management'|'submanagement'|'warehouse'|'warehouse_view'|'distributor'='attention',companyId='1'):PortalSession {
 const access={id:'access-'+companyId,companyId,companyName:companyId==='1'?'Vafri':'MEF',role,label:role,href:role==='attention'?'/atencion':role==='accounting'?'/contabilidad':role==='management'?'/gerencia':'/distribuidores',available:true};
 return {identityId:'synthetic',name:'Synthetic',identityKind:role==='distributor'?'distributor':'employee',expiresAt:'2099-01-01T00:00:00Z',csrfToken:'synthetic',accesses:[access],activeAccess:access};
}
afterEach(cleanup);beforeEach(()=>{state.session=session();state.loading=false;state.error='';});
describe('Entrada VAFRI',()=>{
 it('shows exactly the five requested options in order',()=>{
  render(<VafriEntry/>);
  expect(within(screen.getByRole('navigation',{name:'Menú VAFRI'})).getAllByRole('button').map(x=>x.textContent)).toEqual(['Clientes','Pedimentos','Inventario VAFRI (Internacional)','Inventario Facturación','Facturación']);
  expect(screen.queryByText('Factura adelantada')).toBeNull();
 });
 it('opens the existing client directory only for the current authorized role',()=>{
  render(<VafriEntry/>);fireEvent.click(screen.getByRole('button',{name:'Clientes'}));
  expect(screen.getByRole('link',{name:'Abrir directorio de clientes'}).getAttribute('href')).toBe('/atencion#clientes');
 });
 it('does not turn management access into attention or accounting permission',()=>{
  state.session=session('management');render(<VafriEntry/>);
  fireEvent.click(screen.getByRole('button',{name:'Clientes'}));expect(screen.queryByRole('link',{name:'Abrir directorio de clientes'})).toBeNull();
  fireEvent.click(screen.getByRole('button',{name:'Facturación'}));expect(screen.queryByRole('link',{name:'Abrir Facturación'})).toBeNull();
 });
 it('does not grant billing operation to attention',()=>{
  render(<VafriEntry/>);fireEvent.click(screen.getByRole('button',{name:'Inventario Facturación'}));
  expect(screen.getByText('Conexión pendiente')).toBeTruthy();expect((screen.getByRole('button',{name:'Crear borrador y reservar'}) as HTMLButtonElement).disabled).toBe(true);expect(screen.queryByRole('button',{name:'Consultar receptores'})).toBeNull();
 });
 it('opens accounting only with its current available access',()=>{
  state.session=session('accounting');const view=render(<VafriEntry/>);fireEvent.click(screen.getByRole('button',{name:'Facturación'}));
  expect(screen.getByRole('link',{name:'Abrir Facturación'}).getAttribute('href')).toBe('/contabilidad');
  state.session={...state.session,activeAccess:{...state.session.activeAccess!,available:false}};view.rerender(<VafriEntry/>);expect(screen.queryByRole('link',{name:'Abrir Facturación'})).toBeNull();
 });
 it.each(['unauthenticated','expired','otherCompany','distributor','loading'])('hides the menu for %s',kind=>{
  if(kind==='unauthenticated')state.session=null;
  if(kind==='expired')state.session!.expiresAt='2000-01-01T00:00:00Z';
  if(kind==='otherCompany')state.session=session('attention','2');
  if(kind==='distributor')state.session=session('distributor');
  if(kind==='loading')state.loading=true;
  render(<VafriEntry/>);expect(screen.queryByRole('navigation',{name:'Menú VAFRI'})).toBeNull();
 });
 it('removes selected panel immediately on company change',()=>{
  const view=render(<VafriEntry/>);fireEvent.click(screen.getByRole('button',{name:'Clientes'}));state.session=session('attention','2');view.rerender(<VafriEntry/>);expect(screen.queryByRole('link',{name:'Abrir directorio de clientes'})).toBeNull();
 });
 it('changes only the employee VAFRI entry destination',()=>{
  expect(entryDestination(session())).toBe('/vafri');expect(entryDestination(session('warehouse_view'))).toBe('/bodegas');expect(entryDestination(session('management'))).toBe('/gerencia');expect(entryDestination(session('submanagement'))).toBe('/subgerencia');expect(entryDestination(session('attention','2'))).toBe('/atencion');expect(entryDestination(session('distributor'))).toBe('/distribuidores');
  const s=session();s.activeAccess={id:'supply:1',role:'supply',companyId:null,companyIds:['1','2'],assignmentId:1,companyName:'',label:'Synthetic',href:'/vendedor/solicitudes',available:true};expect(entryDestination(s)).toBe('/vendedor/solicitudes');
 });
});

it.each([['management','/gerencia'],['submanagement','/subgerencia'],['warehouse','/almacen-operativo/index.html'],['warehouse_view','/bodegas']] as const)('preserves native operation for %s', (role,href)=>{state.session=session(role);const view=render(<VafriEntry/>);expect(screen.getByRole('link',{name:'Ir a mi operación'}).getAttribute('href')).toBe(href);expect(within(screen.getByRole('navigation',{name:'Menú VAFRI'})).getAllByRole('button')).toHaveLength(5);state.session={...state.session,activeAccess:{...state.session.activeAccess!,available:false}};view.rerender(<VafriEntry/>);expect(screen.queryByRole('link',{name:'Ir a mi operación'})).toBeNull();});
