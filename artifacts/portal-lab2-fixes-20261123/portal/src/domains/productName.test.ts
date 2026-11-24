import {expect,it} from 'vitest';
import {productName} from './productName';
it('quita la referencia interna inicial y conserva el nombre',()=>{
 expect(productName('[CAT-MEF-10-FORTRO-0057] 0057 · PALANCA DE EMBRAGUE 57')).toBe('0057 · PALANCA DE EMBRAGUE 57');
 expect(productName('Pasta sin referencia')).toBe('Pasta sin referencia');
 expect(productName('[SOLO]')).toBe('[SOLO]');
});
