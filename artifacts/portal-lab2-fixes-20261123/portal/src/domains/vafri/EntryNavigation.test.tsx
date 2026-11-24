import React from 'react';
import {afterEach,beforeEach,expect,it,vi} from 'vitest';
import {cleanup,fireEvent,render,screen,waitFor} from '@testing-library/react';
import {PortalEntry} from '@/auth/PortalAccess';
import type {PortalSession} from '@/auth/portal-api';
const state=vi.hoisted(()=>({session:null as PortalSession|null,loading:false,error:'',api:{select:vi.fn(),login:vi.fn()},setSession:vi.fn(),setError:vi.fn(),busyRef:{current:false}}));
vi.mock('@/auth/use-portal-session',()=>({usePortalSession:()=>state,announceAccessChange:vi.fn()}));
vi.mock('next/navigation',()=>({usePathname:()=>'/',useRouter:()=>({push:vi.fn()})}));
vi.mock('next/image',()=>({default:()=>null}));
const access={id:'synthetic-attention',companyId:'1',companyName:'Vafri',label:'Atención',role:'attention' as const,href:'/atencion',available:true};
const session:PortalSession={identityId:'synthetic',name:'Synthetic',identityKind:'employee',expiresAt:'2099-01-01T00:00:00Z',csrfToken:'synthetic',accesses:[access],activeAccess:access};
afterEach(cleanup);beforeEach(()=>{vi.clearAllMocks();state.session=null;state.busyRef.current=false;state.api.select.mockResolvedValue(session);state.api.login.mockResolvedValue({...session,activeAccess:null});});
it('routes a manually selected native VAFRI access to the hub',async()=>{
 state.session={...session,activeAccess:null};const navigate=vi.fn();render(<PortalEntry navigate={navigate}/>);
 fireEvent.click(screen.getByRole('button',{name:/Vafri · Atención/}));await waitFor(()=>expect(navigate).toHaveBeenCalledWith('/vafri'));expect(state.api.select).toHaveBeenCalledWith(access.id);
});
it('routes single-access login only after native selection',async()=>{
 const navigate=vi.fn();const view=render(<PortalEntry navigate={navigate}/>);
 fireEvent.change(screen.getByLabelText('ID de acceso'),{target:{value:'synthetic'}});fireEvent.change(screen.getByLabelText('NIP'),{target:{value:'synthetic'}});
 fireEvent.submit(view.container.querySelector('form')!);await waitFor(()=>expect(navigate).toHaveBeenCalledWith('/vafri'));expect(state.api.select).toHaveBeenCalledWith(access.id);
});
it('keeps other company routing unchanged',async()=>{
 const other={...access,id:'synthetic-mef',companyId:'2',companyName:'MEF'};state.session={...session,accesses:[other],activeAccess:null};state.api.select.mockResolvedValue({...session,accesses:[other],activeAccess:other});const navigate=vi.fn();render(<PortalEntry navigate={navigate}/>);
 fireEvent.click(screen.getByRole('button',{name:/MEF · Atención/}));await waitFor(()=>expect(navigate).toHaveBeenCalledWith('/atencion'));
});
