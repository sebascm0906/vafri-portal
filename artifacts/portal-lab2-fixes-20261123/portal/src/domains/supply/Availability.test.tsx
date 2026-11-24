import React from 'react';
import {afterEach,expect,it,vi} from 'vitest';
import {cleanup,render,screen} from '@testing-library/react';
import SellerPage from '@/app/(portals)/vendedor/solicitudes/page';
import WarehousePage from '@/app/(portals)/bodegas/solicitudes/page';
vi.mock('next/navigation',()=>({usePathname:()=>'/',notFound:()=>{throw Error('404');}}));
afterEach(()=>{cleanup();vi.unstubAllEnvs();});
it.each([['vendedor',SellerPage],['almacén',WarehousePage]])('%s keeps a useful page while activation is pending',(_name,Page)=>{
 vi.stubEnv('NEXT_PUBLIC_ROUTE_SUPPLY','0');
 render(<Page/>);
 expect(screen.getByRole('heading',{name:'Solicitudes de mercancía'})).toBeTruthy();
 expect(screen.getByRole('link',{name:'Volver al acceso único'}).getAttribute('href')).toBe('/');
 expect(screen.queryByText('Enviar solicitud')).toBeNull();
});
