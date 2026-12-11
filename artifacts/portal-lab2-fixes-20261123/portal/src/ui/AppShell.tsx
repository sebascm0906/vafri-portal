'use client';
import {useEffect,useRef,useState,useSyncExternalStore,type ReactNode} from 'react';
import Link from 'next/link';
import {usePathname} from 'next/navigation';
import {CompanyBrand} from '@/auth/CompanyBrand';
import {activeItem,type NavGroup} from './navigation';
import {InShell} from './shell-context';
import s from './AppShell.module.css';

const ICONS:Record<string,string>={
 overview:'M3 3h7v7H3z M14 3h7v7h-7z M3 14h7v7H3z M14 14h7v7h-7z',
 customers:'M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2 M9 11a4 4 0 1 0 0-8 4 4 0 0 0 0 8 M17 4a4 4 0 0 1 0 8 M22 21v-2a4 4 0 0 0-3-4',
 plan:'M9 4H5a1 1 0 0 0-1 1v15a1 1 0 0 0 1 1h14a1 1 0 0 0 1-1V5a1 1 0 0 0-1-1h-4 M9 3h6v3H9z M8 11h8 M8 15h5',
 routes:'M4 4h6v6H4z M14 14h6v6h-6z M7 10v7h7 M10 7h7v7',
 sales:'M3 4h2l3 12h11l2-9H6 M9 20h1 M17 20h1',
 collections:'M3 5h18v14H3z M3 10h18 M7 15h3',
 bank:'M3 10l9-6 9 6 M5 10v8 M9.5 10v8 M14.5 10v8 M19 10v8 M3 21h18',
 warehouse:'M3 10l9-7 9 7v11H3z M8 21V11h8v10',
 boxes:'M3 7l9-4 9 4-9 4z M3 7v10l9 4 9-4V7 M12 11v10',
 truck:'M2 6h12v10H2z M14 10h4l3 3v3h-7 M6 19a2 2 0 1 0 0-4 2 2 0 0 0 0 4 M17 19a2 2 0 1 0 0-4 2 2 0 0 0 0 4',
 catalog:'M4 4h7v7H4z M13 4h7v7h-7z M4 13h7v7H4z M16.5 13v7 M13 16.5h7',
 productAdd:'M3 7l9-4 9 4-9 4z M3 7v10l9 4 3-1.3 M21 7v6 M12 11v10 M19 16v6 M16 19h6',
 purchasing:'M6 2l-3 4v14a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2V6l-3-4z M3 6h18 M16 10a4 4 0 0 1-8 0',
 invoice:'M6 2h9l5 5v15H6z M14 2v6h6 M9 13h8 M9 17h6',
 commissions:'M12 2v20 M17 6H9.5a3.5 3.5 0 0 0 0 7h5a3.5 3.5 0 0 1 0 7H6',
 closing:'M4 4h16v16H4z M4 9h16 M9 4v5 M8 14l3 3 5-5',
 assignments:'M12 12a4 4 0 1 0 0-8 4 4 0 0 0 0 8 M4 21v-1a7 7 0 0 1 11-5.7 M17 15l2 2 4-4',
 shield:'M12 2l8 4v6c0 5-3.5 8.5-8 10-4.5-1.5-8-5-8-10V6z M9 12l2 2 4-4',
 reports:'M4 20V10 M10 20V4 M16 20v-7 M22 20H2',
 notes:'M5 3h14v18l-3-2-2 2-2-2-2 2-2-2-3 2z M9 8h6 M9 12h6',
 percent:'M19 5L5 19 M7 9a2 2 0 1 0 0-4 2 2 0 0 0 0 4 M17 19a2 2 0 1 0 0-4 2 2 0 0 0 0 4',
 inbox:'M22 12h-6l-2 3h-4l-2-3H2 M5.5 5h13L22 12v7H2v-7z',
 movements:'M7 4v16 M3 8l4-4 4 4 M17 20V4 M13 16l4 4 4-4',
 help:'M12 22a10 10 0 1 0 0-20 10 10 0 0 0 0 20 M9.1 9a3 3 0 0 1 5.8 1c0 2-3 3-3 3 M12 17h.01',
};
function Icon({id}:{id:string}){return <svg aria-hidden="true" width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round"><path d={ICONS[id]??ICONS.overview}/></svg>;}

const subscribeHash=(cb:()=>void)=>{window.addEventListener('hashchange',cb);return()=>window.removeEventListener('hashchange',cb);};
const readHash=()=>window.location.hash.slice(1);
// Collapsed menu is a per-viewer preference; storage may be unavailable (private mode).
const COLLAPSED='vafri.shell.collapsed',COLLAPSE_EVENT='vafri-shell-collapsed';
const subscribeCollapsed=(cb:()=>void)=>{window.addEventListener(COLLAPSE_EVENT,cb);return()=>window.removeEventListener(COLLAPSE_EVENT,cb);};
const readCollapsed=()=>{try{return localStorage.getItem(COLLAPSED)==='true';}catch{return false;}};
function storeCollapsed(value:boolean){try{localStorage.setItem(COLLAPSED,String(value));}catch{/* optional */}window.dispatchEvent(new Event(COLLAPSE_EVENT));}

export type ShellProps={portalLabel:string;companyName:string;brandName?:string;userName:string;navigation:NavGroup[];
 working:boolean;navigationBlocked?:boolean;error:string;onLogout:()=>void;children:ReactNode};

/** The single frame for every signed-in portal: header, side menu (drawer on phones) and content. */
export function AppShell({portalLabel,companyName,brandName=companyName,userName,navigation,working,navigationBlocked=false,error,onLogout,children}:ShellProps){
 const path=usePathname();
 const hash=useSyncExternalStore(subscribeHash,readHash,()=>'');
 const collapsed=useSyncExternalStore(subscribeCollapsed,readCollapsed,()=>false);
 const [open,setOpen]=useState(false);
 const opener=useRef<HTMLButtonElement>(null),drawer=useRef<HTMLDivElement>(null);
 useEffect(()=>{if(!open)return;const previous=document.activeElement as HTMLElement|null;const old=document.body.style.overflow;document.body.style.overflow='hidden';
  drawer.current?.querySelector<HTMLElement>('a,button')?.focus();return()=>{document.body.style.overflow=old;previous?.focus();};},[open]);
 const close=()=>{setOpen(false);opener.current?.focus();};
 const all=navigation.flatMap(g=>g.items);
 const current=activeItem(all,path,hash);
 function menu(mobile:boolean){
  return <nav aria-label={`Menú de ${portalLabel}`}>{navigation.filter(g=>g.items.length).map(g=><div className={s.group} key={g.label}>
   <p className={s.groupLabel}>{g.label}</p>
   {g.items.map(i=><Link key={i.id} href={i.href} className={s.item} aria-current={current?.id===i.id?'page':undefined}
     aria-disabled={navigationBlocked||undefined} aria-label={i.label+(i.pending?' · Pendiente de conexión':'')} onClick={e=>{
     if(navigationBlocked){e.preventDefault();return;}
     // Same-page sections: set the hash directly so pages listening to hashchange update.
     const [itemPath,itemHash]=i.href.split('#');
     if(itemHash&&itemPath===path){e.preventDefault();if(window.location.hash!=='#'+itemHash)window.location.hash=itemHash;}
     if(mobile)close();}}>
    <Icon id={i.icon}/><span className={s.itemLabel}>{i.label}</span>{i.pending&&<span className={s.pendingDot} aria-hidden="true"/>}
    <span className={s.tooltip} role="tooltip">{i.label}{i.pending?' · Pendiente':''}</span></Link>)}
  </div>)}{all.some(i=>i.pending)&&<p className={s.legend}><span className={s.pendingDot}/> Pendiente de conexión</p>}</nav>;
 }
 const hasMenu=all.length>0;
 return <div className={s.app}>
  <header className={s.header}>
   {hasMenu&&<button ref={opener} type="button" className={s.menuButton} aria-label="Abrir menú" aria-expanded={open} onClick={()=>setOpen(true)}>
    <svg aria-hidden="true" width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round"><path d="M4 6h16M4 12h16M4 18h16"/></svg></button>}
   <Link className={s.brand} href="/" onClick={e=>{if(navigationBlocked)e.preventDefault();}} aria-disabled={navigationBlocked||undefined}><CompanyBrand companyName={brandName} fallback={companyName===''?null:'Vafri'}/><span>{portalLabel}</span></Link>
   {companyName&&<strong className={s.company}>{companyName}</strong>}
   <details className={s.account}><summary aria-label={`Cuenta de ${userName}`}><span className={s.userName}>{userName}</span>
    <span className={s.initials} aria-hidden="true">{userName.split(/\s+/).filter(Boolean).slice(0,2).map(w=>w[0]).join('').toUpperCase()}</span></summary><div>
    <Link href="/" onClick={e=>{if(navigationBlocked)e.preventDefault();}} aria-disabled={navigationBlocked||undefined}>Cambiar acceso</Link>
    <button type="button" disabled={working} onClick={onLogout}>Cerrar sesión</button>
   </div></details>
  </header>
  {error&&<p role="alert" className={s.error}>{error}</p>}
  <div className={`${s.body} ${hasMenu?'':s.noMenu} ${collapsed?s.collapsed:''}`}>
   {hasMenu&&<aside className={s.sidebar}>
    <button type="button" className={s.collapse} aria-label={collapsed?'Expandir menú':'Contraer menú'} aria-expanded={!collapsed}
     onClick={()=>storeCollapsed(!collapsed)}>
     <svg aria-hidden="true" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round"><path d={collapsed?'M9 6l6 6-6 6':'M15 6l-6 6 6 6'}/></svg></button>
    {menu(false)}</aside>}
   <div className={s.content}><InShell.Provider value={true}>{children}</InShell.Provider></div>
  </div>
  {open&&<div className={s.scrim} onClick={e=>{if(e.target===e.currentTarget)close();}}>
   <div ref={drawer} className={s.drawer} role="dialog" aria-modal="true" aria-label={`Menú de ${portalLabel}`} onKeyDown={e=>{
    if(e.key==='Escape'){e.preventDefault();close();}
    if(e.key==='Tab'){const items=drawer.current?.querySelectorAll<HTMLElement>('a[href],button');if(!items?.length)return;const first=items[0],last=items[items.length-1];
     if(e.shiftKey&&document.activeElement===first){e.preventDefault();last.focus();}else if(!e.shiftKey&&document.activeElement===last){e.preventDefault();first.focus();}}}}>
    <div className={s.drawerTitle}><strong>{portalLabel}</strong><button type="button" aria-label="Cerrar menú" onClick={close}>×</button></div>
    {menu(true)}
   </div></div>}
 </div>;
}
