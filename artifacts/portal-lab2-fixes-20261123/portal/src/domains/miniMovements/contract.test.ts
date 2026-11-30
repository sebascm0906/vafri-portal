import {expect,it} from 'vitest';
import {parseMovements} from './contract';
import {fixture,scope} from './synthetic-fixture';
it('parses authorized physical facts without totals',()=>{expect(parseMovements(fixture(),scope).rows[0].quantity).toBe(5);});
it.each([{contract:'future'},{scope:{...scope,identityId:'other',key:'a'.repeat(64)}},{scope:{...scope,key:'x'}},{scannedCount:101},{asOf:'yesterday'}])('rejects invalid root %j',patch=>expect(()=>parseMovements({...fixture(),...patch},scope)).toThrow());
it.each([{source:'ledger'},{type:'unknown'},{stockEffect:'unknown'},{quantity:-1},{actor:{id:'1',name:'Creator',evidence:'create_uid'}},{source:'vafri.load.audit',stockEffect:'in'},{source:'vafri.load.audit',stockEffect:'none',quantity:5},{source:'stock.move',stockEffect:'none'},{occurredAt:'2026-11-30'}])('rejects unsafe row %j',patch=>{const f=fixture();Object.assign(f.rows[0],patch);expect(()=>parseMovements(f,scope)).toThrow();});
it('permits empty page with a continuation cursor',()=>{const f=fixture();f.rows=[];f.nextCursor='opaque';expect(parseMovements(f,scope).nextCursor).toBe('opaque');});
it('rejects coverage that claims reservations move physical stock',()=>{const f=fixture();Object.assign(f.coverage,{reservationsAffectPhysicalStock:true});expect(()=>parseMovements(f,scope)).toThrow();});
it('rejects physical rows labeled as reservations and events labeled physical',()=>{for(const patch of [{type:'reservation'},{source:'vafri.load.audit',eventId:'vafri.load.audit:9',quantity:null,stockEffect:'none',type:'entry'}]){const f=fixture();Object.assign(f.rows[0],patch);expect(()=>parseMovements(f,scope)).toThrow();}});
