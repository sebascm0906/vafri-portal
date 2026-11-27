import React from 'react';
import {act,cleanup,fireEvent,render,screen,waitFor,within} from '@testing-library/react';
import {afterEach,beforeEach,expect,it,vi} from 'vitest';
import {AppShell} from './AppShell';
import {portalNavigation} from './navigation';

const path=vi.hoisted(()=>({value:'/gerencia'}));
vi.mock('next/navigation',()=>({usePathname:()=>path.value}));
const logout=vi.fn();
const view=(role:'management'|'accounting'='management')=>render(<AppShell portalLabel="Gerencia" companyName="Vafri" userName="Gabriel Gutiérrez"
 navigation={portalNavigation(role,{catalog:true})} working={false} error="" onLogout={logout}><p>Contenido</p></AppShell>);
const sidebar=()=>screen.getAllByRole('navigation',{name:'Menú de Gerencia'})[0];
beforeEach(()=>{path.value='/gerencia';window.history.replaceState(null,'','/gerencia');localStorage.clear();logout.mockReset();});
afterEach(cleanup);

it('marca el módulo activo según la ruta y el #, y cambia de sección en la misma página',async()=>{
 view();
 const menu=within(sidebar());
 expect(menu.getByRole('link',{name:'Resumen'}).getAttribute('aria-current')).toBe('page');
 fireEvent.click(menu.getByRole('link',{name:'Ventas'}));
 expect(window.location.hash).toBe('#sales');
 await waitFor(()=>expect(menu.getByRole('link',{name:'Ventas'}).getAttribute('aria-current')).toBe('page'));
 expect(menu.getByRole('link',{name:'Resumen'}).getAttribute('aria-current')).toBeNull();
 expect(menu.getByRole('link',{name:'Clientes'}).getAttribute('href')).toBe('/gerencia/clientes');
 expect(menu.queryByRole('link',{name:/Cobros|Compras|Comisiones|Reportes/})).toBeNull();
});

it('en una subpágina marca su módulo y los # apuntan de regreso al panel',()=>{
 path.value='/gerencia/rutas';window.history.replaceState(null,'','/gerencia/rutas');
 view();
 const menu=within(sidebar());
 expect(menu.getByRole('link',{name:'Armar rutas'}).getAttribute('aria-current')).toBe('page');
 expect(menu.getByRole('link',{name:'Ventas'}).getAttribute('href')).toBe('/gerencia#sales');
});

it('Facturación muestra sus secciones como menú',()=>{
 path.value='/contabilidad';window.history.replaceState(null,'','/contabilidad#invoices');
 view('accounting');
 const menu=within(sidebar());
 expect(menu.getByRole('link',{name:'Facturas borrador'}).getAttribute('aria-current')).toBe('page');
 expect(menu.getByRole('link',{name:'Funciones del portal'}).getAttribute('href')).toBe('/contabilidad/funciones');
});

it('el menú del celular atrapa el foco, cierra con Escape y devuelve el foco',()=>{
 view();
 const open=screen.getByRole('button',{name:'Abrir menú'});
 fireEvent.click(open);
 const dialog=screen.getByRole('dialog',{name:'Menú de Gerencia'});
 expect(dialog.contains(document.activeElement)).toBe(true);
 const items=dialog.querySelectorAll<HTMLElement>('a[href],button');const first=items[0],last=items[items.length-1];
 first.focus();fireEvent.keyDown(dialog,{key:'Tab',shiftKey:true});expect(document.activeElement).toBe(last);
 fireEvent.keyDown(dialog,{key:'Tab'});expect(document.activeElement).toBe(first);
 fireEvent.keyDown(dialog,{key:'Escape'});
 expect(screen.queryByRole('dialog')).toBeNull();
 expect(document.activeElement).toBe(open);
});

it('al elegir un módulo en el celular se cierra el menú',()=>{
 view();
 fireEvent.click(screen.getByRole('button',{name:'Abrir menú'}));
 fireEvent.click(within(screen.getByRole('dialog')).getByRole('link',{name:'Almacén'}));
 expect(screen.queryByRole('dialog')).toBeNull();
 expect(window.location.hash).toBe('#warehouse');
});

it('contraer conserva la navegación accesible y sólo guarda la preferencia',()=>{
 view();
 fireEvent.click(screen.getByRole('button',{name:'Contraer menú'}));
 expect(screen.getByRole('button',{name:'Expandir menú'}).getAttribute('aria-expanded')).toBe('false');
 expect(within(sidebar()).getByRole('link',{name:'Ventas'})).toBeTruthy();
 expect(localStorage.length).toBe(1);
 expect(localStorage.getItem('vafri.shell.collapsed')).toBe('true');
});

it('el menú de cuenta ofrece cambiar acceso y cerrar sesión',()=>{
 view();
 expect(screen.getByRole('link',{name:'Cambiar acceso'}).getAttribute('href')).toBe('/');
 act(()=>{fireEvent.click(screen.getByRole('button',{name:'Cerrar sesión'}));});
 expect(logout).toHaveBeenCalledTimes(1);
 expect(screen.getByText('Vafri',{selector:'strong'})).toBeTruthy();
});

it('en Clientes distingue la lista de las altas por el #',async()=>{
 path.value='/gerencia/clientes';window.history.replaceState(null,'','/gerencia/clientes#altas');
 view();
 const menu=within(sidebar());
 expect(menu.getByRole('link',{name:'Altas de clientes'}).getAttribute('aria-current')).toBe('page');
 expect(menu.getByRole('link',{name:'Clientes'}).getAttribute('aria-current')).toBeNull();
});
