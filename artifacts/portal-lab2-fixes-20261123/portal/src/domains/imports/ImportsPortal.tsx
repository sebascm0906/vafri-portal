'use client';
import {useEffect} from 'react';
import {useRouter} from 'next/navigation';
import Link from 'next/link';
import {PortalGuard} from '@/auth/PortalGuard';
import {usePortalSession} from '@/auth/use-portal-session';
import {canUseImports} from './client';
import {ImportsWorkspace} from './ImportsWorkspace';
export type ImportRole='management'|'submanagement'|'accounting';
export function importsHref(role:string){return ({management:'/gerencia/pedimentos',submanagement:'/subgerencia/pedimentos',accounting:'/contabilidad/pedimentos'} as Record<string,string>)[role]||'/';}
export function ImportsPortal({role}:{role:ImportRole}){return <PortalGuard role={role} hideCompanySelector><ImportsWorkspace embedded/></PortalGuard>;}
/** Old bookmarks retain authorization and continue inside the signed-in portal frame. */
export function ImportsRedirect(){const {session,loading}=usePortalSession();const router=useRouter();const role=session?.activeAccess?.role;const allowed=canUseImports(session);useEffect(()=>{if(!loading&&allowed&&role)router.replace(importsHref(role));},[loading,allowed,role,router]);return <main><h1>Pedimentos</h1><p>{loading||allowed?'Abriendo Pedimentos en tu portal…':'Selecciona un acceso autorizado de Gerencia, Subgerencia o Facturación.'}</p>{!loading&&!allowed&&<Link href="/">Ir al acceso único</Link>}</main>;}
