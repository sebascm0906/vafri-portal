import {it,expect} from 'vitest';
import fixture from './contract-example.json';
import {parseSellerMini} from './contract';
it('accepts the frozen backend example without adapting quantities',()=>{
 const scope={identityId:'29',accessId:'supply:2',assignmentId:2,companyIds:['1'],expiresAt:Date.parse('2099-01-01')};
 const result=parseSellerMini(fixture,scope,0);expect(result.rows[0]).toMatchObject({quantity:12,reserved:3,available:9,linkId:1});
});
import httpFixture from './http-fixture.json';
it('accepts exact Odoo HTTP response from isolated cookie session',()=>{
 const scope={identityId:'16',accessId:'supply:15',assignmentId:15,companyIds:['1'],expiresAt:Date.parse('2099-01-01')};
 expect(parseSellerMini(httpFixture,scope,0).rows[0]).toMatchObject({quantId:38,linkId:19,quantity:12,reserved:3,available:9});
});
