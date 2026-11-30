import {expect,it} from 'vitest';
import raw from './__fixtures__/backend-invoice-http.json';
import {parseInvoiceQuote,type InvoiceQuote} from './pricing';
import {knownRejection,matchesPending} from './pending';
import {parseSales} from './contract';
type Result={operationId:string;code:string;status:string;orderIds:string[];pricing:InvoiceQuote};
type Body={result:Result;sales:unknown[]|null};
const f=raw as unknown as {quote:[number,InvoiceQuote];'same-uuid':[number,Body][];lookup:[number,Body];'stock-race':[number,Body][];'altered-replay':[number,{code:string}];unknown:[number,{operationId:string;code:string;executionUnknown:boolean}]};
const payload=(r:Result)=>JSON.stringify({operationId:r.operationId,createdAt:'2026-11-30T18:37:00Z',quoteId:r.pricing?.quoteId??f.quote[1].quoteId,expectedTotalCents:r.pricing?.totalCents??f.quote[1].totalCents});
it('accepts exact HTTP quote and both concurrent responses for the same UUID',()=>{
 const q=f.quote[1];const result=parseInvoiceQuote(q,q,Date.parse(q.expiresAt)-1000);expect(result.totalCents).toBe(23200);
 const [first,second]=f['same-uuid'];expect(first[0]).toBe(200);expect(second[0]).toBe(200);expect(first[1].result.orderIds).toEqual(second[1].result.orderIds);
 for(const [,body] of f['same-uuid']){expect(matchesPending(payload(first[1].result),body.result)).toBe(true);if(body.sales!==null)expect(parseSales(body.sales).length).toBeGreaterThanOrEqual(2);}
 expect(matchesPending(payload(first[1].result),f.lookup[1].result)).toBe(true);
});
it('treats the real stock-race rejection as terminal only for its own operation',()=>{
 const rejected=f['stock-race'].find(([,b])=>b.result.code!=='ok')!;expect(rejected).toBeTruthy();
 expect(knownRejection(rejected[1].result,payload(rejected[1].result))).toBe(true);
 expect(knownRejection(rejected[1].result,payload(f['same-uuid'][0][1].result))).toBe(false);
});
it('does not classify real conflict or lookup404 as safe to clear a pending sale',()=>{
 const p=payload(f['same-uuid'][0][1].result);expect(knownRejection(f['altered-replay'][1],p)).toBe(false);expect(knownRejection(f.unknown[1],p)).toBe(false);expect(f.unknown[1].executionUnknown).toBe(true);
});
