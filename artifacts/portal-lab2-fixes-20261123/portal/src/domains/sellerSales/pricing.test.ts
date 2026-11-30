import {afterEach,describe,expect,it,vi} from 'vitest';
import {PortalApi} from '@/auth/portal-api';
import {parseInvoiceQuote,requestInvoiceQuote,type InvoiceQuoteRequest} from './pricing';
const now=Date.parse('2026-11-30T12:00:00Z');
const request:InvoiceQuoteRequest={customerId:'c1',catalogRevision:'a'.repeat(64),invoiceRequested:false,lines:[{productId:'opaque',quantity:2,discount:1.5}]};
// Synthetic candidate-wire fixture; not an exported backend response.
const fixture=()=>({contract:'seller-invoice-price/2',quoteId:'b38409af-46ea-407e-916a-f328981d2926',expiresAt:'2026-11-30T12:05:00Z',...structuredClone(request),currency:'MXN',invoiceEffective:true,lines:[{...request.lines[0],commercialUnitPrice:'100.123',minimumCommercial:'80.001',baseCents:19724,taxCents:3156,totalCents:22880,invoiceEffective:true,taxes:[{id:'t1',rate:'16'}]}],baseCents:19724,taxCents:3156,totalCents:22880});
afterEach(()=>{vi.restoreAllMocks();vi.unstubAllGlobals();vi.useRealTimers();});
describe('strict authoritative quote',()=>{
 it('preserves decimals and forced invoice without recalculating amounts',()=>{const value=parseInvoiceQuote(fixture(),request,now);expect(value.totalCents).toBe(22880);expect(value.lines[0].commercialUnitPrice).toBe('100.123');expect(value.invoiceEffective).toBe(true);});
 it('accepts configured zero tax',()=>{const f=fixture();f.taxCents=0;f.totalCents=f.baseCents;f.lines[0].taxCents=0;f.lines[0].totalCents=f.baseCents;f.lines[0].taxes[0].rate='0';expect(parseInvoiceQuote(f,request,now).taxCents).toBe(0);});
 it.each(['customerId','catalogRevision','invoiceRequested'] as const)('rejects mismatched %s',key=>{const f=fixture();Object.assign(f,{[key]:key==='invoiceRequested'?true:'other'});expect(()=>parseInvoiceQuote(f,request,now)).toThrow();});
 it.each(['productId','quantity','discount'])('rejects altered line %s',key=>{const f=fixture();Object.assign(f.lines[0],{[key]:key==='productId'?'other':3});expect(()=>parseInvoiceQuote(f,request,now)).toThrow();});
 it.each(['duplicate','missing'])('rejects %s lines',kind=>{const f=fixture();f.lines=kind==='duplicate'?[f.lines[0],f.lines[0]]:[];expect(()=>parseInvoiceQuote(f,request,now)).toThrow();});
 it.each([{contract:'seller-invoice-price/3'},{quoteId:'------------------------------------'},{expiresAt:'2026-11-30T11:59:00Z'},{expiresAt:'tomorrow'},{currency:'USD'},{totalCents:22881},{baseCents:Number.MAX_SAFE_INTEGER+1},{taxCents:-1},{invoiceEffective:'true'}])('rejects malformed root %j',patch=>expect(()=>parseInvoiceQuote({...fixture(),...patch},request,now)).toThrow());
 it.each([{totalCents:1},{baseCents:1.1},{commercialUnitPrice:'1e2'},{minimumCommercial:'NaN'},{taxes:[{id:'t',rate:16}]},{invoiceEffective:false}])('rejects malformed line %j',patch=>{const f=fixture();Object.assign(f.lines[0],patch);expect(()=>parseInvoiceQuote(f,request,now)).toThrow();});
 it('rejects requested invoice that is not effective',()=>{const r={...request,invoiceRequested:true};const f=fixture();f.invoiceRequested=true;f.invoiceEffective=false;f.lines[0].invoiceEffective=false;f.taxCents=0;f.totalCents=f.baseCents;f.lines[0].taxCents=0;f.lines[0].totalCents=f.baseCents;expect(()=>parseInvoiceQuote(f,r,now)).toThrow();});
});
const scope={identityId:'i1',accessId:'seller:1',companyId:'1'};
const session={identityId:'i1',activeAccess:{id:'seller:1',companyId:'1'},csrfToken:'csrf'};
it('requests only quote with restored scope, CSRF and private transport',async()=>{
 vi.useFakeTimers();vi.setSystemTime(now);vi.spyOn(PortalApi.prototype,'restore').mockResolvedValue(session as never);
 const fetcher=vi.fn().mockResolvedValue(new Response(JSON.stringify(fixture()),{status:200}));vi.stubGlobal('fetch',fetcher);
 expect((await requestInvoiceQuote(scope,request)).totalCents).toBe(22880);
 expect(fetcher).toHaveBeenCalledWith('/portal/seller/pricing/v2/quote',expect.objectContaining({method:'POST',credentials:'same-origin',cache:'no-store',body:JSON.stringify(request),headers:expect.objectContaining({'X-Vafri-CSRF':'csrf','X-Vafri-Identity':'i1','X-Vafri-Access':'seller:1','X-Vafri-Company':'1'}),signal:expect.any(AbortSignal)}));
});
it('refuses another identity before requesting quote',async()=>{vi.spyOn(PortalApi.prototype,'restore').mockResolvedValue({...session,identityId:'other'} as never);const fetcher=vi.fn();vi.stubGlobal('fetch',fetcher);await expect(requestInvoiceQuote(scope,request)).rejects.toThrow();expect(fetcher).not.toHaveBeenCalled();});
it('propagates rejection without legacy fallback',async()=>{vi.spyOn(PortalApi.prototype,'restore').mockResolvedValue(session as never);const fetcher=vi.fn().mockResolvedValue(new Response(JSON.stringify({code:'tax_configuration_invalid'}),{status:409}));vi.stubGlobal('fetch',fetcher);await expect(requestInvoiceQuote(scope,request)).rejects.toMatchObject({code:'tax_configuration_invalid',status:409});expect(fetcher).toHaveBeenCalledTimes(1);});
it('captures identity scope before session restore resolves',async()=>{
 vi.useFakeTimers();vi.setSystemTime(now);const mutable={...scope};const other={...session,identityId:'other'};
 vi.spyOn(PortalApi.prototype,'restore').mockImplementation(async()=>{mutable.identityId='other';return other as never;});
 const fetcher=vi.fn().mockResolvedValue(new Response(JSON.stringify(fixture())));vi.stubGlobal('fetch',fetcher);
 await expect(requestInvoiceQuote(mutable,request)).rejects.toThrow();expect(fetcher).not.toHaveBeenCalled();
});
it('accepts reordered multi-line quote with exact aggregate sums',()=>{
 const f=fixture();const second={...f.lines[0],productId:'second'};f.lines=[second,f.lines[0]];f.baseCents*=2;f.taxCents*=2;f.totalCents*=2;
 const r={...request,lines:[...request.lines,{...request.lines[0],productId:'second'}]};expect(parseInvoiceQuote(f,r,now).lines.map(l=>l.productId)).toEqual(['second','opaque']);
});
