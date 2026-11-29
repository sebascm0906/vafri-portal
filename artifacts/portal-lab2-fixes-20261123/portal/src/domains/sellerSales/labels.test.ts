import {expect,it} from 'vitest';
import {listLabel,routeLabel} from './contract';
it('sellers see the route and week, not internal codes or companies (owner 2026-11-29)',()=>{
 expect(routeLabel('week:MORELIA:2026-11-30','2026-11-30')).toBe('Ruta Morelia · semana del 30/11');
 expect(routeLabel('week:COSTA–BAJÍO:2026-12-07','2026-12-07')).toBe('Ruta Costa–Bajío · semana del 07/12');
 expect(listLabel('Lista A — Vafri (bruto)')).toBe('Lista A');
 expect(listLabel('Lista A – Fricciones Valladolid (bruto)')).toBe('Lista A');
 expect(listLabel('Especial')).toBe('Especial');
});
