import {expect,it} from 'vitest';
import fixture from './__fixtures__/synthetic.json';
import {validMovements} from './contract';
it('accepts current capability and valued movement wire',()=>{expect(validMovements(fixture,fixture.scope)).toBe(true);});
it.each(['identityId','accessId','companyId'])('rejects another %s',key=>{expect(validMovements({...fixture,scope:{...fixture.scope,[key]:'other'}},fixture.scope)).toBe(false);});
it.each([
 {canRecord:'true'}, {recordWarehouses:[{id:'',label:'B'}]}, {rows:[{...fixture.rows[0],unitCost:NaN}]},
 {rows:[{...fixture.rows[0],recorded:'false'}]}, {nextOffset:-1}, {totals:{...fixture.totals,count:1.5}},
 {role:'seller'}, {currency:''}, {places:[{id:'1',kind:'unknown',label:'B'}]},
])('rejects malformed workspace %#',delta=>{expect(validMovements({...fixture,...delta},fixture.scope)).toBe(false);});
it('accepts consult-only capability without granting capture',()=>{expect(validMovements({...fixture,canRecord:false,recordWarehouses:[]},fixture.scope)).toBe(true);});
