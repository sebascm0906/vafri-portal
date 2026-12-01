import {it,expect} from 'vitest';
import fixture from './__fixtures__/commercial-terminal-http.json';
import {knownRejection,commercialPending} from './pending';
it('accepts exact real HTTP legacy gate terminal and commercial quotation-only replay',()=>{
 for(const key of ['legacy','quotation'] as const){const f=fixture[key],raw=JSON.stringify(f.command),payload=key==='quotation'?commercialPending(raw):raw;
  for(const action of ['post','lookup','replay'] as const){expect(f[action].status).toBe(200);expect(knownRejection(f[action].body.result,payload)).toBe(true);}
  expect(knownRejection({...f.post.body.result,operationId:'other'},payload)).toBe(false);
  expect(knownRejection({code:f.post.body.result.code},payload)).toBe(false);
  expect(knownRejection(f.post.body.result,payload,401)).toBe(false);
  expect(knownRejection(f.post.body.result,payload,503)).toBe(false);
  expect(knownRejection({...f.post.body.result,status:'unknown'},payload)).toBe(false);
 }
 expect(fixture.businessAfter).toEqual(fixture.businessBefore);
});
it('does not expand commercial terminal codes to unversioned historical line bodies',()=>{
 const raw=JSON.stringify({operationId:fixture.legacy.command.operationId});
 expect(knownRejection(fixture.legacy.post.body.result,raw)).toBe(false);
 expect(knownRejection({...fixture.quotation.post.body.result,operationId:fixture.legacy.command.operationId},raw)).toBe(false);
});
