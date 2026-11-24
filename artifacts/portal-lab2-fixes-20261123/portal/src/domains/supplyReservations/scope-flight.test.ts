import {expect,it} from 'vitest';
import {ScopeFlight} from './scope-flight';
it('discards prior requests after selection change or refresh',()=>{
 const flight=new ScopeFlight();const a=flight.begin('A');expect(a.current()).toBe(true);
 const b=flight.begin('B');expect(a.current()).toBe(false);expect(a.signal.aborted).toBe(true);expect(b.current()).toBe(true);
 flight.close();expect(b.current()).toBe(false);expect(b.signal.aborted).toBe(true);
});
it('never lets stale denial invalidate a newer selected scope',()=>{
 const flight=new ScopeFlight();const a=flight.begin('A');const b=flight.begin('B');
 expect(a.deny()).toBe(false);expect(b.current()).toBe(true);expect(b.deny()).toBe(true);expect(b.current()).toBe(false);
 expect(()=>flight.begin('B')).toThrow();expect(flight.begin('C').current()).toBe(true);
});
