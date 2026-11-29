import React,{useRef,useState} from 'react';
import {afterEach,expect,it,vi} from 'vitest';
import {cleanup,fireEvent,render,screen,waitFor,within} from '@testing-library/react';
import type {PortalSession} from '@/auth/portal-api';
import {SellerMiniPage} from './SellerMiniPage';
import {sellerSession} from './fixtures';
const mocks=vi.hoisted(()=>({initial:null as PortalSession|null,select:vi.fn(),logout:vi.fn(),seen:[] as string[]}));
vi.mock('next/navigation',()=>({usePathname:()=>'/vendedor/minialmacen'}));
vi.mock('@/auth/use-portal-session',()=>({announceAccessChange:vi.fn(),usePortalSession:()=>{
 const [session,setSession]=useState(mocks.initial);const busyRef=useRef(false);
 return {session,setSession,busyRef,loading:false,error:'',api:{select:mocks.select,logout:mocks.logout}};
}}));
vi.mock('./SellerMini',()=>({SellerMini:()=>{mocks.seen.push('mounted');return <p>Consulta protegida</p>;}}));
afterEach(()=>{cleanup();vi.clearAllMocks();mocks.seen=[];localStorage.clear();});
function combined():PortalSession{const session=sellerSession();const seller={...session.activeAccess!,id:'seller:all',role:'seller' as const,companyId:'1',assignmentId:undefined};return {...session,accesses:[seller,...session.accesses],activeAccess:seller};}
it('waits for the existing route access before mounting inventory and keeps desktop/mobile menu active',async()=>{
 mocks.initial=combined();let resolve!:(value:PortalSession)=>void;
 mocks.select.mockImplementation(()=>new Promise<PortalSession>(r=>{resolve=r;}));
 render(<SellerMiniPage/>);
 expect(screen.getByRole('status').textContent).toBe('Verificando acceso…');expect(mocks.seen).toHaveLength(0);
 expect(mocks.select).toHaveBeenCalledWith('supply:7');
 resolve({...mocks.initial,activeAccess:mocks.initial.accesses[1]});
 await screen.findByText('Consulta protegida');
 const link=screen.getByRole('link',{name:'Minialmacén'});
 expect(link.getAttribute('href')).toBe('/vendedor/minialmacen');expect(link.getAttribute('aria-current')).toBe('page');
 fireEvent.click(screen.getByRole('button',{name:'Abrir menú'}));
 const mobile=within(screen.getByRole('dialog'));
 expect(mobile.getByRole('link',{name:'Minialmacén'}).getAttribute('aria-current')).toBe('page');
 fireEvent.click(mobile.getByRole('link',{name:'Minialmacén'}));expect(screen.queryByRole('dialog')).toBeNull();
});
it('does not select or grant a route access when the seller lacks it',()=>{
 const session=combined();mocks.initial={...session,accesses:[session.activeAccess!]};render(<SellerMiniPage/>);
 expect(mocks.select).not.toHaveBeenCalled();expect(screen.queryByRole('link',{name:'Minialmacén'})).toBeNull();
});
it('falls back to the existing protected screen after selection is denied, without retrying',async()=>{
 mocks.initial=combined();mocks.select.mockRejectedValue(new Error('403'));render(<SellerMiniPage/>);
 await screen.findByText('Consulta protegida');expect(mocks.select).toHaveBeenCalledTimes(1);
 expect(screen.queryByRole('navigation')).toBeNull();
});
it('retains standalone route access without selecting another access',()=>{
 mocks.initial=sellerSession();render(<SellerMiniPage/>);expect(mocks.select).not.toHaveBeenCalled();expect(screen.getByText('Consulta protegida')).toBeTruthy();
});
it('reports a failed logout without navigating away',async()=>{
 const session=combined();mocks.initial={...session,activeAccess:session.accesses[1]};mocks.logout.mockRejectedValue(new Error('network'));
 render(<SellerMiniPage/>);fireEvent.click(screen.getByRole('button',{name:'Cerrar sesión'}));
 await waitFor(()=>expect(screen.getByRole('alert').textContent).toContain('No se pudo confirmar'));
 expect(screen.getByText('Consulta protegida')).toBeTruthy();
});
