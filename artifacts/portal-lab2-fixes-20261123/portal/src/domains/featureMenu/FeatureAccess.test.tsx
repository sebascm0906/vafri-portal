import {afterEach,beforeEach,expect,it,vi} from 'vitest';
import {cleanup,render,screen} from '@testing-library/react';
import {PortalGuard} from '@/auth/PortalGuard';
import {PortalFeatures} from './PortalFeatures';
const state=vi.hoisted(()=>({session:null as unknown}));
vi.mock('next/navigation',()=>({usePathname:()=>'/',useRouter:()=>({push:vi.fn()})}));
vi.mock('@/auth/use-portal-session',()=>({usePortalSession:()=>({api:{},session:state.session,loading:false,busyRef:{current:false}}),announceAccessChange:vi.fn()}));
afterEach(cleanup);beforeEach(()=>{state.session=null;});
it('hides catalog and navigation on a direct unauthenticated URL',()=>{
 render(<PortalGuard role="accounting"><PortalFeatures role="accounting"/></PortalGuard>);
 expect(screen.getByText('Selecciona un acceso autorizado')).toBeTruthy();
 expect(screen.queryByText('CFDI y complementos')).toBeNull();
 expect(screen.queryByRole('link',{name:'Funciones del portal'})).toBeNull();
});
it('does not expose accounting functions to a distributor session',()=>{
 state.session={identityId:'1',name:'Demo',activeAccess:{id:'d1',role:'distributor',companyId:'1',companyName:'MEF'}};
 render(<PortalGuard role="accounting"><PortalFeatures role="accounting"/></PortalGuard>);
 expect(screen.queryByText('Doble captura de pedimentos')).toBeNull();
});
it('shows the role-specific entry only after matching authorization',()=>{
 state.session={identityId:'1',name:'Demo',activeAccess:{id:'a1',role:'attention',companyId:'1',companyName:'MEF'}};
 const view=render(<PortalGuard role="attention"><PortalFeatures role="attention"/></PortalGuard>);
 expect(screen.getByRole('link',{name:'Funciones del portal'}).getAttribute('href')).toBe('/atencion/funciones');
 state.session=null;view.rerender(<PortalGuard role="attention"><PortalFeatures role="attention"/></PortalGuard>);
 expect(screen.queryByText('Altas y correcciones')).toBeNull();
});
