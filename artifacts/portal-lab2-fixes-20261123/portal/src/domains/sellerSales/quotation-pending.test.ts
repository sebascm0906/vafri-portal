import {it,expect,afterEach,vi} from 'vitest';
import {commercialPending,pendingBody,saleEndpoint,savePending,readPending,pendingKind,pendingQuotationScope} from './pending';
import {recoverSaleResponse} from './recovery';
const scope={identityId:'1',accessId:'seller:2',companyId:'3'},qs={identityId:'1',journeyId:'2',companyIds:['3','4']};
const body=JSON.stringify({operationId:'11111111-1111-4111-8111-111111111111',createdAt:'2026-12-01T12:00:00Z',quoteId:'22222222-2222-4222-8222-222222222222',expectedTotalCents:100});
afterEach(()=>{localStorage.clear();vi.unstubAllGlobals();});
it('persists kind and original journey scope with exact quotation command',()=>{
 const journal=commercialPending(body,'quotation',qs);savePending(scope,journal);
 expect(readPending(scope)).toBe(journal);expect(pendingBody(journal)).toBe(body);expect(pendingKind(journal)).toBe('quotation');expect(pendingQuotationScope(journal)).toEqual(qs);expect(saleEndpoint(journal)).toBe('/portal/seller/commercial/v1/quotations');
 expect(()=>savePending({...scope,identityId:'other'},journal)).toThrow();expect(()=>savePending({...scope,companyId:'99'},journal)).toThrow();
});
it('keeps sale and quotation in one pending slot without reinterpreting old journals',()=>{
 const old=JSON.stringify({protocol:'commercial/v1',bodyExacto:body});savePending(scope,old);expect(pendingKind(old)).toBe('sale');expect(pendingBody(old)).toBe(body);expect(()=>savePending(scope,commercialPending(body,'quotation',qs))).toThrow('pending_sale');
});
it('requires quotation scope and rejects unknown kind or empty company scope',()=>{
 expect(()=>commercialPending(body,'quotation')).toThrow();
 expect(()=>commercialPending(body,'quotation',{...qs,companyIds:[]})).toThrow();
 expect(()=>savePending(scope,JSON.stringify({protocol:'commercial/v1',bodyExacto:body,kind:'other'}))).toThrow();
});
it('recovers typed quotation lookup then exact replay without posting a sale',async()=>{
 const fetcher=vi.fn().mockResolvedValueOnce(new Response(JSON.stringify({operationId:JSON.parse(body).operationId,code:'operation_not_found',executionUnknown:true}),{status:404})).mockResolvedValueOnce(new Response('{}'));vi.stubGlobal('fetch',fetcher);
 await recoverSaleResponse(commercialPending(body,'quotation',qs),{});
 expect(fetcher.mock.calls[0][0]).toBe('/portal/seller/commercial/v1/operations/'+JSON.parse(body).operationId+'?kind=quotation');
 expect(fetcher.mock.calls[1][0]).toBe('/portal/seller/commercial/v1/quotations');expect(fetcher.mock.calls[1][1].body).toBe(body);
});
