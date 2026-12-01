import {expect,it} from 'vitest';
import fixture from './__fixtures__/matrix-invoice-orm.json';
import {parseCustomerDocument,parseDocumentOptions} from './document-routing';
import {parseCommercialWorkspace} from './contract';
import {parseCommercialQuote} from './commercial-pricing';
// Diagnostic checkpoint of real ORM export, NOT final HTTP or execution acceptance.
it('validates real ORM customer routing and all per-customer option records',()=>{
 for(const customer of fixture.workspace.customers)for(const price of customer.prices)expect(parseDocumentOptions(price.documentOptions)).toEqual(price.documentOptions);
 for(const line of fixture.quote.lines)expect(parseCustomerDocument(line.customerDocument)).toEqual(line.customerDocument);
 expect(fixture.quote.documentClass).toBe('invoice');
 expect(fixture.quote.lines[0].unitPriceDecimal).toBe('66.468');
 expect(fixture.quote.totalCents).toBe(4846);
 expect(fixture.quote.lines[0].nativeSaleLineTotalCents).toBe(4845);
});
it('runtime parsers accept the final ORM wire (diagnostic rejection replaced by acceptance)',()=>{
 const w=fixture.workspace,scope={identityId:w.identityId,accessId:w.accessId,companyId:w.companyId};
 const parsed=parseCommercialWorkspace(w,scope);
 for(const [i,price] of parsed.customers[0].prices.entries())expect(price.documentOptions).toEqual(w.customers[0].prices[i].documentOptions);
 const q=parseCommercialQuote(fixture.quote,fixture.quote.input,Date.parse(fixture.quote.expiresAt)-1000);
 expect(q.documentClass).toBe('invoice');expect(q.lines[0].unitPriceDecimal).toBe('66.468');expect(q.lines[0].customerDocument).toEqual(fixture.quote.lines[0].customerDocument);
 expect(q.totalCents).toBe(4846);expect(q.lines[0].nativeSaleLineTotalCents).toBe(4845);
});
