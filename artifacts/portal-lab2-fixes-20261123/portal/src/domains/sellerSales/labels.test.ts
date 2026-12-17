import {expect,it} from 'vitest';
import {listLabel,routeLabel} from './contract';
it('sellers see the route and week, not internal codes or companies (owner 2026-11-29)',()=>{
 expect(routeLabel('week:MORELIA:2026-11-30','2026-11-30')).toBe('Ruta Morelia · recorrido desde el 30/11');
 expect(routeLabel('week:COSTA–BAJÍO:2026-12-07','2026-12-07')).toBe('Ruta Costa–Bajío · recorrido desde el 07/12');
 expect(listLabel('Lista A — Vafri (bruto)')).toBe('Lista A');
 expect(listLabel('Lista A – Fricciones Valladolid (bruto)')).toBe('Lista A');
 expect(listLabel('Especial')).toBe('Especial');
});

it('shows pieces as «pzas», never Odoo «Units» (17/12, Morelia)',async()=>{
 const {unitLabel}=await import('@/lib/pieces');
 expect(unitLabel('Units')).toBe('pzas');expect(unitLabel('Juego')).toBe('Juego');
});
