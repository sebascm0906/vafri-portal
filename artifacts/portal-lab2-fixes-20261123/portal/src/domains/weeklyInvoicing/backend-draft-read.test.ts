import {expect,it} from 'vitest';
import detail from './__fixtures__/backend-detail.json';
import plain from './__fixtures__/backend-plain.json';
import long from './__fixtures__/backend-long.json';
import {parseDraft} from './draftRead';
it.each([detail,plain,long])('acepta fixture real Odoo sin transformar sus datos ($invoice.id)',fixture=>{expect(parseDraft(fixture,fixture.scope,fixture.invoice.id)).toEqual(fixture.invoice);});
it('conserva descuento10 verificado y no atribuye descuento de compra al vendedor',()=>{
 expect(parseDraft(detail,detail.scope,detail.invoice.id).sellerDiscount).toEqual({kind:'uniform',percent:'10'});
 expect(parseDraft(plain,plain.scope,plain.invoice.id).sellerDiscount).toEqual({kind:'unavailable',percent:null});
});
