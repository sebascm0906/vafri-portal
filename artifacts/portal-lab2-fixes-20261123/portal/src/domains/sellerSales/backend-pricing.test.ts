import {afterEach,expect,it,vi} from 'vitest';
import fixture from './__fixtures__/backend-invoice-pricing.json';
import {parseInvoiceQuote} from './pricing';
import {parseSales} from './contract';
import {matchesPending} from './pending';
import {recoverSaleResponse} from './recovery';
afterEach(()=>vi.unstubAllGlobals());
it('accepts exact isolated Odoo batch pricing fixture without reinterpreting tax',()=>{
 const q=fixture.quote;const request={customerId:q.customerId,catalogRevision:q.catalogRevision,invoiceRequested:q.invoiceRequested,lines:q.lines.map(({productId,quantity,discount})=>({productId,quantity,discount}))};
 const parsed=parseInvoiceQuote(q,request,Date.parse(q.expiresAt)-1000);expect(parsed.totalCents).toBe(23200);expect(parsed.baseCents).toBe(20000);expect(parsed.taxCents).toBe(3200);
 const sales=parseSales(fixture.reply.sales);expect(sales).toHaveLength(2);expect(sales.map(s=>s.settlement?.totalCents)).toEqual([11600,11600]);
});
it('recovers exact isolated Odoo receipt via GET with matching parent and both orders',async()=>{
 const payload=JSON.stringify({operationId:fixture.reply.result.operationId,createdAt:'2026-11-30T18:30:00Z',quoteId:fixture.quote.quoteId,expectedTotalCents:23200});
 const f=vi.fn<typeof fetch>(async()=>new Response(JSON.stringify(fixture.lookup)));vi.stubGlobal('fetch',f);
 const body=await (await recoverSaleResponse(payload,{})).json();expect(matchesPending(payload,body.result)).toBe(true);expect(body.result.orderIds).toEqual(fixture.reply.result.orderIds);expect(body.result.orderIds).toHaveLength(2);expect(f).toHaveBeenCalledOnce();
});
