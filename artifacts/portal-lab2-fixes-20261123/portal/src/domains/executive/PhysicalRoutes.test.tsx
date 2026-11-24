import {afterEach,expect,it,vi} from 'vitest';
import {act,cleanup,fireEvent,render,screen} from '@testing-library/react';
import {PortalScopeContext} from '@/auth/PortalGuard';
import {ExecutiveReal} from './ExecutiveReal';
import {validWorkspace} from './workspace';
import management from './__fixtures__/physical-management.json';
import submanagement from './__fixtures__/physical-submanagement.json';
vi.mock('next/navigation',()=>({usePathname:()=>'/',useRouter:()=>({})}));
afterEach(()=>{cleanup();vi.unstubAllGlobals();});
for(const [role,data,count,visible,hidden] of [
 ['management',management,2,'Centro','Costa–Bajío'],
 ['submanagement',submanagement,1,'Costa–Bajío','Centro'],
] as const){
 it(`renders actual Odoo ${role} catalog separately from operational scope`,async()=>{
  expect(validWorkspace(data)).toBe(true);
  window.history.replaceState(null,'','/gerencia#routes');
  vi.stubGlobal('fetch',vi.fn().mockResolvedValue({ok:true,json:async()=>data}));
  render(<PortalScopeContext.Provider value={data.scope}><ExecutiveReal role={role}/></PortalScopeContext.Provider>);
  fireEvent.click(await screen.findByRole('button',{name:'Rutas físicas en preparación'}));
  expect(await screen.findByText(visible)).toBeTruthy();expect(screen.queryByText(hidden)).toBeNull();
  expect(screen.getByText('0 rutas operativas asignadas a tu acceso')).toBeTruthy();
  expect(screen.getByText(`Catálogo físico: ${count} ${count===1?'ruta':'rutas'} en preparación`)).toBeTruthy();
  // Module navigation lives in the shared portal menu (#hash links).
  act(()=>{window.history.replaceState(null,'','/gerencia#assignments');fireEvent(window,new HashChangeEvent('hashchange'));});
  fireEvent.click(await screen.findByRole('button',{name:'Responsables previstos de rutas físicas'}));
  expect(await screen.findByText(visible)).toBeTruthy();
  if(role==='management')expect(screen.getByText(hidden)).toBeTruthy();
  else expect(screen.queryByText(hidden)).toBeNull();
 });
}
it('does not render an Odoo response belonging to another selected company',async()=>{
 window.history.replaceState(null,'','/gerencia#routes');
 vi.stubGlobal('fetch',vi.fn().mockResolvedValue({ok:true,json:async()=>management}));
 render(<PortalScopeContext.Provider value={{...management.scope,companyId:'999'}}><ExecutiveReal role="management"/></PortalScopeContext.Provider>);
 await screen.findByRole('alert');expect(screen.queryByText('Centro')).toBeNull();
});
