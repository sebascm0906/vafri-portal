import {expect,it} from 'vitest';
import {productDisplayName} from './product-display';
it.each(['[4V187P] TACÓN PREMIUM','(4V187P) TACÓN PREMIUM','{4V187P} TACÓN PREMIUM'])('quita sólo SKU prefijado y confirmado: %s',name=>expect(productDisplayName(name,'4V187P')).toBe('TACÓN PREMIUM'));
it.each([
 ['[PREMIUM] TACÓN','4V187P'],['TACÓN 4V187P','4V187P'],['TACÓN [4V187P]','4V187P'],['[4V187P] TACÓN',undefined],['[4v187p] TACÓN','4V187P'],['[4V187P]','4V187P'],['[4V187P) TACÓN','4V187P']
])('conserva texto sin prefijo SKU duplicado %s',(name,sku)=>expect(productDisplayName(name!,sku)).toBe(name));
it('conserva sufijo y otros delimitadores legítimos',()=>expect(productDisplayName('[4V187P] TACÓN [PREMIUM] 4V187P','4V187P')).toBe('TACÓN [PREMIUM] 4V187P'));
