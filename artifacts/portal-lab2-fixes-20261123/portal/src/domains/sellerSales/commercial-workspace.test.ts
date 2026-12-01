import {it,expect} from 'vitest';
import fixture from './__fixtures__/matrix/commercial-policy-http.json';
import {parseWorkspace,parseCommercialWorkspace} from './contract';
const raw=fixture.workspace;
const scope={identityId:raw.identityId,accessId:raw.accessId,companyId:raw.companyId};
it('parses real commercial HTTP workspace without widening legacy parser',()=>{
 expect(()=>parseWorkspace(raw,scope)).toThrow();
 const w=parseCommercialWorkspace(raw,scope);expect(w.pricingContract).toBe('seller-commercial-price/1');expect(w.commercialPolicyContract).toBe('commercial-policy/1');
 expect(w.customers[0].prices[0]).toMatchObject({maxDiscount:27.1,priceListCode:'A',policyRevision:raw.customers[0].prices[0].policyRevision});
 expect(w.products[0]).toEqual(expect.objectContaining({commercialLine:'clutch_paste'}));expect(w.products[0]).not.toHaveProperty('documentClass');
 expect(w.products[1]).toEqual(expect.objectContaining({commercialLine:'miscellaneous'}));expect(w.products[1]).not.toHaveProperty('allowedAction');
 expect(w.customers[0].prices[1].documentOptions?.withoutCustomerInvoice.kind).toBe('quotation');
});
it.each(['identityId','accessId','companyId'])('rejects wrong scope %s',key=>expect(()=>parseCommercialWorkspace({...raw,[key]:'other'},scope)).toThrow());
it.each([28,-1,7.12345,NaN,'27.1'])('rejects invalid maximum %s',maxDiscount=>{
 const w=structuredClone(raw);Object.assign(w.customers[0].prices[0],{maxDiscount});expect(()=>parseCommercialWorkspace(w,scope)).toThrow();
});
it.each([{commercialPolicyContract:'wrong'},{pricingRequired:false},{commercialPolicyRequired:false},{pricingContract:'seller-invoice-price/2'}])('rejects mismatched commercial contract %j',patch=>expect(()=>parseCommercialWorkspace({...raw,...patch},scope)).toThrow());
it('rejects unsupported commercial line and missing pricing policy metadata',()=>{
 const w=structuredClone(raw);Object.assign(w.products[0],{commercialLine:'unknown'});expect(()=>parseCommercialWorkspace(w,scope)).toThrow();
 const d=structuredClone(raw);delete (d.customers[0].prices[0] as Record<string,unknown>).documentOptions;expect(()=>parseCommercialWorkspace(d,scope)).toThrow();
 const p=structuredClone(raw);Object.assign(p.customers[0].prices[0],{policyRevision:null});expect(()=>parseCommercialWorkspace(p,scope)).toThrow();
});
it('binds proposed quotation capability to authoritative journey scope without inferring it',()=>{
 const quotationScope={identityId:scope.identityId,journeyId:'synthetic-journey',companyIds:[scope.companyId]};
 const wire={...raw,commercialQuotations:'commercial-quotation/1',quotationScope};
 expect(parseCommercialWorkspace(wire,scope)).toMatchObject({commercialQuotations:'commercial-quotation/1',quotationScope});
 expect(()=>parseCommercialWorkspace({...wire,quotationScope:{...quotationScope,identityId:'other'}},scope)).toThrow();
 expect(()=>parseCommercialWorkspace({...wire,quotationScope:{...quotationScope,companyIds:['other']}},scope)).toThrow();
 expect(()=>parseCommercialWorkspace({...wire,quotationScope:undefined},scope)).toThrow();
 expect(()=>parseCommercialWorkspace({...wire,commercialQuotations:'unknown'},scope)).toThrow();
});
