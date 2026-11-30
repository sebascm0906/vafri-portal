import {afterEach,expect,it,vi} from 'vitest';
import {recoverSaleResponse} from './recovery';
const id='11111111-1111-4111-8111-111111111111';
const payload=JSON.stringify({operationId:id,createdAt:'2026-11-30T12:00:00Z',quoteId:'22222222-2222-4222-8222-222222222222',expectedTotalCents:11600});
const headers={'X-Vafri-CSRF':'synthetic'};
afterEach(()=>vi.unstubAllGlobals());
it('returns existing receipt via GET without submitting again',async()=>{
 const f=vi.fn<typeof fetch>(async()=>new Response(JSON.stringify({result:{code:'ok',operationId:id}})));vi.stubGlobal('fetch',f);
 const response=await recoverSaleResponse(payload,headers);expect((await response.json()).result.operationId).toBe(id);expect(f).toHaveBeenCalledOnce();expect(f.mock.calls[0][0]).toBe('/portal/seller/pricing/v2/operations/'+id);
});
it('retries same UUID body only after correlated executionUnknown404',async()=>{
 const f=vi.fn().mockResolvedValueOnce(new Response(JSON.stringify({operationId:id,code:'operation_not_found',executionUnknown:true}),{status:404})).mockResolvedValueOnce(new Response('{}'));vi.stubGlobal('fetch',f);
 await recoverSaleResponse(payload,headers);expect(f.mock.calls[1][0]).toBe('/portal/seller/pricing/v2/sales');expect(f.mock.calls[1][1].body).toBe(payload);
});
it.each([401,403,503])('does not POST after lookup HTTP%s',async status=>{
 const f=vi.fn<typeof fetch>(async()=>new Response('{}',{status}));vi.stubGlobal('fetch',f);await expect(recoverSaleResponse(payload,headers)).rejects.toThrow();expect(f).toHaveBeenCalledOnce();
});
it('rejects another operation lookup miss without POST',async()=>{
 const f=vi.fn<typeof fetch>(async()=>new Response(JSON.stringify({operationId:'other',code:'operation_not_found',executionUnknown:true}),{status:404}));vi.stubGlobal('fetch',f);await expect(recoverSaleResponse(payload,headers)).rejects.toThrow();expect(f).toHaveBeenCalledOnce();
});
