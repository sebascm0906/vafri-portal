import {expect,it} from 'vitest';
import manager from './__fixtures__/backend-manager.json';
import seller from './__fixtures__/backend-seller.json';
import {parseMovements} from './contract';
it('accepts unchanged isolated Odoo manager history and preserves physical chronology',()=>{
 const result=parseMovements(manager,{identityId:manager.scope.identityId,accessId:manager.scope.accessId,role:'management'});
 expect(result.rows.map(r=>r.eventId)).toEqual(manager.rows.map(r=>r.eventId));expect(result.rows).toHaveLength(3);
 for(const row of result.rows)if(row.stockEffect==='none')expect(row.quantity).toBeNull();
});
it('accepts unchanged isolated Odoo seller history with reservation evidence distinct from stock',()=>{
 const result=parseMovements(seller,{identityId:seller.scope.identityId,accessId:seller.scope.accessId,role:'supply'});
 expect(result.rows.map(r=>r.eventId)).toEqual(seller.rows.map(r=>r.eventId));expect(result.rows).toHaveLength(4);
 expect(result.rows.some(r=>r.stockEffect==='none')).toBe(true);
 for(const row of result.rows)if(row.stockEffect==='none')expect(row.quantity).toBeNull();
 expect(()=>parseMovements(seller,{identityId:manager.scope.identityId,accessId:manager.scope.accessId,role:'management'})).toThrow();
});
