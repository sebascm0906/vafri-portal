import {describe,it,expect} from 'vitest';
import {validateCount,stockQuery} from './adjustment';
describe('warehouse adjustments',()=>{
 it('filters beyond current page',()=>expect(stockQuery('2',50,{q:'FMSI 4',brand:'HEREMEX',categoryId:'8',availability:'positive'})).toContain('q=FMSI+4'));
 it('rejects invalid counts, reservations and precision',()=>{for(const value of ['', '-1','NaN','Infinity','1.5'])expect(validateCount(value,2,1,'Conteo')).toBe(false);expect(validateCount('3',2,1,'  ')).toBe(false);expect(validateCount('3',2,1,'Conteo físico')).toBe(true);});
});

it('limits reason to server maximum',()=>{expect(validateCount('3',0,1,'a'.repeat(1001))).toBe(false);expect(validateCount('3',0,1,'a'.repeat(1000))).toBe(true);});

it('no manda filtros cuando no hay bodega elegida',()=>{expect(stockQuery(null,0,{q:'',categoryId:'',brand:'',availability:'positive'})).toBe('');});
