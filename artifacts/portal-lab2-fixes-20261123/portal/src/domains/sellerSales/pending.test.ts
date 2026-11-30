import {beforeEach,expect,it} from 'vitest';
import {clearPending,knownRejection,matchesPending,readPending,saleEndpoint,savePending} from './pending';
const scope={identityId:'i',accessId:'seller:1',companyId:'1'};
const operationId='b38409af-46ea-407e-916a-f328981d2926';
const quoteId='c38409af-46ea-407e-916a-f328981d2926';
const v2=()=>({operationId,createdAt:'2026-11-30T12:00:00.000Z',quoteId,expectedTotalCents:11600});
const legacy=()=>({operationId,createdAt:'2026-11-30T12:00:00.000Z',customerId:'1',lines:[{productId:'offer',quantity:1,discount:0}],expectedTotalCents:10000,invoiceRequested:false});
beforeEach(()=>localStorage.clear());
it('persists and recovers the exact quoted payload across retry and routes it to v2',()=>{
 const payload=JSON.stringify(v2());savePending(scope,payload);expect(readPending(scope)).toBe(payload);savePending(scope,payload);expect(saleEndpoint(payload)).toBe('/portal/seller/pricing/v2/sales');expect(readPending({...scope,identityId:'other'})).toBeNull();
 clearPending(scope,JSON.stringify({...v2(),operationId:quoteId}));expect(readPending(scope)).toBe(payload);clearPending(scope,payload);expect(readPending(scope)).toBeNull();
});
it('retains legacy payloads and endpoints',()=>{const payload=JSON.stringify(legacy());savePending(scope,payload);expect(readPending(scope)).toBe(payload);expect(saleEndpoint(payload)).toBe('/portal/seller/sales');});
it.each([{quoteId:'not-uuid'},{operationId:'------------------------------------'},{createdAt:'tomorrow'},{createdAt:'2026-11-30'},{expectedTotalCents:1.1},{expectedTotalCents:-1},{expectedTotalCents:Number.MAX_SAFE_INTEGER+1},{customerId:'mixed'},{lines:[]},{invoiceRequested:true},{catalogRevision:'a'.repeat(64)},{unknown:1}])('rejects malformed or mixed quoted payload %j',patch=>{const payload=JSON.stringify({...v2(),...patch});expect(()=>savePending(scope,payload)).toThrow();expect(()=>saleEndpoint(payload)).toThrow();expect(readPending(scope)).toBeNull();});
it('correlates v2 operation even without catalogRevision and retains unknown results',()=>{const payload=JSON.stringify(v2());expect(matchesPending(payload,{operationId})).toBe(true);expect(matchesPending(payload,{operationId:quoteId})).toBe(false);expect(matchesPending(payload,undefined)).toBe(false);
 for(const code of ['forbidden','unauthenticated','idempotency_conflict','unknown','quote_expired'])expect(knownRejection({operationId,status:'rejected',code},payload)).toBe(false);
 expect(knownRejection({operationId:quoteId,status:'rejected',code:'stock_insufficient'},payload)).toBe(false);
 expect(knownRejection({operationId,status:'rejected',code:'stock_insufficient'},payload)).toBe(true);
});
it('only clears v2 pricing rejections with correlated UUID and terminal status',()=>{
 const payload=JSON.stringify({operationId:'11111111-1111-4111-8111-111111111111',createdAt:'2026-11-30T12:00:00Z',quoteId:'22222222-2222-4222-8222-222222222222',expectedTotalCents:11600});
 for(const code of ['pricing_quote_expired','pricing_routing_incomplete','pricing_tax_unsupported','pricing_rounding_unsupported']){
  expect(knownRejection({code,status:'rejected',operationId:JSON.parse(payload).operationId},payload)).toBe(true);
  expect(knownRejection({code,status:'rejected',operationId:'other'},payload)).toBe(false);
 }
 for(const code of ['forbidden','idempotency_conflict','pricing_version_required'])expect(knownRejection({code,status:'rejected',operationId:JSON.parse(payload).operationId},payload)).toBe(false);
});
