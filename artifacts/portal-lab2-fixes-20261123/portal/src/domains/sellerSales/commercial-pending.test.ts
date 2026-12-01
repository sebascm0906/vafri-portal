import {afterEach,it,expect,vi} from 'vitest';
import {savePending,readPending,clearPending,saleEndpoint,commercialPending,pendingBody,matchesPending} from './pending';
import {recoverSaleResponse} from './recovery';
const scope={identityId:'1',accessId:'seller:all',companyId:'2'};
const id='11111111-1111-4111-8111-111111111111';
const body=JSON.stringify({operationId:id,createdAt:'2026-12-01T12:00:00Z',quoteId:'22222222-2222-4222-8222-222222222222',expectedTotalCents:4177});
afterEach(()=>{localStorage.clear();vi.unstubAllGlobals();});
it('conserva protocolo y cuerpo exacto tras recarga sin depender de discovery',()=>{
 const journal=commercialPending(body);savePending(scope,journal);expect(readPending(scope)).toBe(journal);expect(pendingBody(journal)).toBe(body);expect(saleEndpoint(journal)).toBe('/portal/seller/commercial/v1/sales');expect(saleEndpoint(body)).toBe('/portal/seller/pricing/v2/sales');expect(matchesPending(journal,{operationId:id})).toBe(true);expect(matchesPending(journal,{operationId:'other'})).toBe(false);
});
it('un único pendiente bloquea protocolos alternos y no aparece a otra identidad',()=>{
 savePending(scope,body);expect(()=>savePending(scope,commercialPending(body))).toThrow('pending_sale');clearPending(scope,body);const journal=commercialPending(body);savePending(scope,journal);expect(()=>savePending(scope,body)).toThrow('pending_sale');expect(readPending({...scope,identityId:'other'})).toBeNull();
});
it('rechaza protocolos desconocidos y no guarda tokens ni envelopes anidados',()=>{
 expect(()=>savePending(scope,JSON.stringify({protocol:'evil',bodyExacto:body}))).toThrow();expect(()=>commercialPending(commercialPending(body))).toThrow();expect(()=>savePending(scope,JSON.stringify({protocol:'commercial/v1',bodyExacto:body,token:'forbidden'}))).toThrow();
});
it('reintenta commercial en su ruta original tras404correlacionado sin enviar metadata',async()=>{
 const fetcher=vi.fn().mockResolvedValueOnce(new Response(JSON.stringify({operationId:id,code:'operation_not_found',executionUnknown:true}),{status:404})).mockResolvedValueOnce(new Response('{}'));vi.stubGlobal('fetch',fetcher);
 await recoverSaleResponse(commercialPending(body),{});expect(fetcher.mock.calls[0][0]).toBe('/portal/seller/commercial/v1/operations/'+id+'?kind=sale');expect(fetcher.mock.calls[1][0]).toBe('/portal/seller/commercial/v1/sales');expect(fetcher.mock.calls[1][1].body).toBe(body);
});
it.each([401,403,503])('no borra ni reenvía al perder acceso HTTP%s',async status=>{
 const journal=commercialPending(body);savePending(scope,journal);const f=vi.fn(async()=>new Response('{}',{status}));vi.stubGlobal('fetch',f);await expect(recoverSaleResponse(journal,{})).rejects.toThrow();expect(f).toHaveBeenCalledOnce();expect(readPending(scope)).toBe(journal);
});
