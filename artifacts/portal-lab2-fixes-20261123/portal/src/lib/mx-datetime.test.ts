import {expect,it} from 'vitest';
import {mxDateTime} from './mx-datetime';

it('muestra instantes UTC de Odoo en hora de México dd/mm/aaaa hh:mm',()=>{
 expect(mxDateTime('2026-11-27T18:36:48.000Z')).toBe('27/11/2026 12:36');
 expect(mxDateTime('2026-11-28T03:05:00Z')).toBe('27/11/2026 21:05');
 expect(mxDateTime('2026-11-27 18:36:48')).toBe('27/11/2026 12:36');
});
it('fechas sin hora y textos no reconocidos',()=>{
 expect(mxDateTime('2026-11-23')).toBe('23/11/2026');
 expect(mxDateTime('ayer')).toBe('ayer');
});
