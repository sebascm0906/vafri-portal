'use client';
import {useState} from 'react';
import Link from 'next/link';
import {usePortalSession} from '@/auth/use-portal-session';
import {portalRoles, type PortalSession} from '@/auth/portal-api';
import {isVafriEntry} from './entry';
import s from './VafriEntry.module.css';
import {BillingConnected} from './BillingConnected';
import {importsHref} from '@/domains/imports/ImportsPortal';
import {canUseImports} from '@/domains/imports/client';
const sections=[
 {id:'clients',title:'Clientes',status:'Consulta existente',description:'Comercializadoras, RIF internos, distribuidores y demás figuras fiscales. La clasificación y el número definitivo de RIF están pendientes de conciliación.'},
 {id:'imports',title:'Pedimentos',status:'Expedientes y doble captura',description:'Documentos originales, capturas independientes y resolución de diferencias. Recepción física y costeo pendientes.'},
 {id:'inventory',title:'Inventario VAFRI (Internacional)',status:'Pendiente de conexión',description:'Consulta del inventario internacional de VAFRI. Este apartado todavía no tiene una consulta conectada.'},
 {id:'billing-inventory',title:'Inventario Facturación',status:'Conexión pendiente',description:'Inventario Facturación está en preparación. La creación de borradores todavía no está habilitada.'},
 {id:'billing',title:'Facturación',status:'Vista existente',description:'Acceso a la pantalla actual de Facturación con los permisos de tu acceso vigente.'},
] as const;
function Menu({session}:{session:PortalSession}) {
 const [selected,setSelected]=useState<string|null>(null);
 const section=sections.find(item=>item.id===selected);
 const access=session.activeAccess!;
 const href=access.available && section?.id==='clients' && access.role==='attention'?'/atencion#clientes':access.available && section?.id==='billing' && access.role==='accounting'?'/contabilidad':null;
 return <main className={s.page}>
  <header className={s.header}><div><p className={s.eyebrow}>VAFRI</p><h1>Tu operación en VAFRI</h1></div><Link href="/">Cambiar acceso o cerrar sesión</Link></header>
  {access.available&&<p><Link href={portalRoles[access.role].href}>Ir a mi operación</Link></p>}
  <div className={s.layout}><nav className={s.menu} aria-label="Menú VAFRI">{sections.map(item=><button key={item.id} aria-expanded={selected===item.id} aria-controls="vafri-section" className={selected===item.id?s.selected:undefined} onClick={()=>setSelected(item.id)}>{item.title}</button>)}</nav>
  <section id="vafri-section" className={s.panel} aria-live="polite">
   {section?<><p className={s.status}>{section.status}</p><h2>{section.title}</h2><p>{section.description}</p>
    {section.id==='imports'&&(canUseImports(session)?<Link className={s.open} href={importsHref(access.role)}>Abrir Pedimentos</Link>:<p>Pedimentos requiere un acceso autorizado de Gerencia, Subgerencia o Facturación.</p>)}
    {section.id==='billing-inventory'&&<BillingConnected session={session} enabled={false}/>}
    {section.id==='clients'&&<p>El directorio actual conserva su alcance autorizado; todavía no es una lista separada de las figuras fiscales de VAFRI.</p>}
    {href?<Link className={s.open} href={href}>{section.id==='clients'?'Abrir directorio de clientes':'Abrir Facturación'}</Link>:(section.id==='clients'||section.id==='billing')&&<p>Esta consulta no está habilitada para el acceso activo. Puedes cambiar a otro acceso que ya tengas autorizado.</p>}
   </>:<><h2>Selecciona una opción</h2><p>Consulta las funciones de VAFRI y el estado de cada apartado.</p></>}
  </section></div>
 </main>;
}
export function VafriEntry() {
 const {session,loading,error}=usePortalSession();
 const [openedAt]=useState(()=>Date.now());
 if(loading)return <main className={s.page}><p role="status">Verificando acceso…</p></main>;
 if(!isVafriEntry(session)||!session||!Number.isFinite(Date.parse(session.expiresAt))||Date.parse(session.expiresAt)<=openedAt)return <main className={s.page}><h1>Selecciona un acceso autorizado de VAFRI</h1><p>{error||'Ingresa desde el portal para continuar.'}</p><Link href="/">Ir al acceso único</Link></main>;
 return <Menu key={`${session.identityId}:${session.activeAccess!.id}:${session.activeAccess!.companyId}`} session={session}/>;
}
