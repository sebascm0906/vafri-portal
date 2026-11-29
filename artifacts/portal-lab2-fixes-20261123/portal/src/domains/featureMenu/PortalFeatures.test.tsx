import {afterEach,expect,it} from 'vitest';
import {cleanup,render,screen} from '@testing-library/react';
import {PortalFeatures} from './PortalFeatures';
afterEach(cleanup);
it('keeps distributor features external and never exposes internal purchases or commissions',()=>{
 render(<PortalFeatures role="distributor"/>);
 expect(screen.getByText('Mis solicitudes')).toBeTruthy();
 expect(screen.queryByText('Doble captura de pedimentos')).toBeNull();
 expect(screen.queryByText('Comisiones')).toBeNull();
 expect(screen.getAllByRole('link').every(a=>a.getAttribute('href')==='/distribuidores')).toBe(true);
});
it('does not offer execution or navigation for unfinished fiscal operations',()=>{
 render(<PortalFeatures role="accounting"/>);
 const detail=screen.getByText('CFDI y complementos').closest('details')!;
 expect(detail.textContent).toContain('En preparación');
 expect(detail.querySelector('a,button,input')).toBeNull();
 expect(screen.getByText('Descuento Mercado Libre').closest('details')?.textContent).toContain('configuración');
});
it('links warehouse to its existing load and weekly close views only',()=>{
 render(<PortalFeatures role="warehouse"/>);
 const links=screen.getAllByRole('link').map(a=>a.getAttribute('href'));
 expect(links).toContain('/almacen-operativo/index.html');
 expect(links).toContain('/almacen/cierre');
 expect(screen.queryByText('CFDI y complementos')).toBeNull();
});
it('shows attention onboarding while keeping planned customer edits informational',()=>{
 render(<PortalFeatures role="attention"/>);
 expect(screen.getByText('Altas y correcciones')).toBeTruthy();
 expect(screen.getByText('Edición de clientes').closest('details')?.querySelector('a,button,input')).toBeNull();
});
it('links accounting pedimentos to the scoped restored workspace',()=>{
 render(<PortalFeatures role="accounting"/>);const detail=screen.getByText('Doble captura de pedimentos').closest('details')!;
 expect(detail.querySelector('a')?.getAttribute('href')).toBe('/contabilidad/pedimentos');
});
