import React,{useContext,useEffect} from 'react';
import {act,cleanup,render,screen} from '@testing-library/react';
import {afterEach,beforeEach,expect,it,vi} from 'vitest';
import {PortalGuard,PortalScopeContext} from './PortalGuard';

vi.mock('next/navigation',()=>({usePathname:()=>'/',useRouter:()=>({push:vi.fn()})}));
import {portalRoles} from './portal-api';
const access={id:'grant:5',role:'submanagement',companyId:'1',companyName:'Vafri',label:'Subgerencia',available:true,href:portalRoles.submanagement.href};
const session={identityId:'7',identityKind:'employee',name:'Mario Cardoso',csrfToken:'c',expiresAt:new Date(Date.now()+3600_000).toISOString(),
 activeAccess:access,accesses:[access]};
let mounts=0,scopes=0;
function Child(){const scope=useContext(PortalScopeContext);useEffect(()=>{mounts++;},[]);useEffect(()=>{scopes++;},[scope]);return <p>Contenido de trabajo</p>;}
const json=(status:number,body:unknown)=>({ok:status<400,status,json:async()=>body});
beforeEach(()=>{mounts=0;scopes=0;vi.useFakeTimers({shouldAdvanceTime:true});});
afterEach(()=>{cleanup();vi.useRealTimers();vi.unstubAllGlobals();});

async function mount(fetcher:ReturnType<typeof vi.fn>){
 vi.stubGlobal('fetch',fetcher);
 render(<PortalGuard role="submanagement"><Child/></PortalGuard>);
 await screen.findByText('Contenido de trabajo');
}
const tick=async()=>{await act(async()=>{vi.advanceTimersByTime(15000);await Promise.resolve();});await act(async()=>{await Promise.resolve();});};

it('una falla temporal en la verificación de fondo no desmonta ni recarga la pantalla',async()=>{
 let call=0;
 const fetcher=vi.fn(async()=>{call++;if(call===2)throw new TypeError('network');if(call===3)return {ok:false,status:502,json:async()=>{throw new SyntaxError('html');}};return json(200,session);});
 await mount(fetcher);
 for(let i=0;i<4;i++)await tick();
 expect(call).toBeGreaterThanOrEqual(4);
 expect(screen.getByText('Contenido de trabajo')).toBeTruthy();
 expect(screen.queryByText('Verificando acceso…')).toBeNull();
 expect(mounts).toBe(1);
 expect(scopes).toBe(1);
});

it('una sesión vencida (401) sí cierra la pantalla',async()=>{
 let call=0;
 await mount(vi.fn(async()=>{call++;return call===1?json(200,session):json(401,{code:'unauthenticated'});}));
 await tick();
 expect(await screen.findByText('Selecciona un acceso autorizado')).toBeTruthy();
 expect(screen.queryByText('Contenido de trabajo')).toBeNull();
});

it('un cambio de acceso en otra pestaña verifica en segundo plano sin pantalla de carga',async()=>{
 await mount(vi.fn(async()=>json(200,session)));
 await act(async()=>{window.dispatchEvent(new Event('vafri-access-changed'));await Promise.resolve();});
 expect(screen.queryByText('Verificando acceso…')).toBeNull();
 expect(screen.getByText('Contenido de trabajo')).toBeTruthy();
 expect(mounts).toBe(1);
});
