import {it,expect} from 'vitest';
import {parseCommercialDiscount} from './commercial-discount';
it.each([['0',0],['27.1',27.1],['7.1234',7.1234],['27,1',27.1]])('acepta porcentaje decimal explícito %s',(input,value)=>expect(parseCommercialDiscount(input as string)).toBe(value));
it.each(['',' ','-1','27.1001','28','1e1','Infinity','NaN','7.12345','10..2','10,2.3'])('rechaza captura vacía/inválida %s',input=>expect(parseCommercialDiscount(input)).toBeNull());
it('triple10 es27.1 y no sustituye el mínimo de venta',()=>{const discount=parseCommercialDiscount('27.1')!;expect(57.30*(1-discount/100)).toBeCloseTo(41.7717,4);expect(57.30*(1-discount/100)).toBeGreaterThan(41.25);});
