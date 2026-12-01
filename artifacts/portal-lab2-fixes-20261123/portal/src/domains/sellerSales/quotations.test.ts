import {webcrypto} from 'node:crypto';
import {beforeEach,afterEach,expect,it,vi} from 'vitest';
import {PortalApi} from '@/auth/portal-api';
import {parseQuotationReply,parseQuotationPage,downloadQuotationPdf,requestQuotationPage} from './quotations';
import {parseCommercialQuote} from './commercial-pricing';
// Exact synthetic HTTP export. Reference is opaque backend authority, never derived from UUID.
import fixture from './__fixtures__/quotation-http.json';
beforeEach(()=>vi.stubGlobal('crypto',webcrypto));

const scope={identityId:fixture.reply.scope.identityId,accessId:'seller:fixture',companyId:fixture.reply.scope.companyIds[0]};
const expected={...fixture.command,quotationScope:fixture.reply.scope};
afterEach(()=>{vi.restoreAllMocks();vi.unstubAllGlobals();});
it('accepts expired stored quote without weakening preview expiry',async()=>{const result=await parseQuotationReply(fixture.reply,scope,expected);expect(result.status).toBe('confirmed');if(result.status==='confirmed'){expect(result.quotation.reference).toBe(fixture.reply.result.quotation.reference);expect(Object.isFrozen(result.quotation.pricing.lines[0])).toBe(true);}expect(()=>parseCommercialQuote(fixture.quote,fixture.quote.input,Date.parse(fixture.quote.expiresAt))).toThrow();});
it.each(['kind','scope','result'])('rejects missing envelope %s',async key=>{const f=structuredClone(fixture.reply);delete (f as Record<string,unknown>)[key];await expect(parseQuotationReply(f,scope,expected)).rejects.toThrow();});
it.each([{kind:'sale'},{scope:{...fixture.reply.scope,identityId:'other'}},{scope:{...fixture.reply.scope,companyIds:['other']}},{scope:{...fixture.reply.scope,journeyId:'other'}}])('rejects wrong scope/kind %j',async patch=>await expect(parseQuotationReply({...fixture.reply,...patch},scope,expected)).rejects.toThrow());
it.each([{inventoryEffect:'reserved'},{accountingEffect:'invoice'},{convertible:true},{documentHash:'bad'},{templateVersion:'unknown'},{customer:{id:'other',name:'Other'}},{operationId:'11dc96f9-990e-430c-aec6-a075e45b52eb'}])('rejects malformed document %j',async patch=>{const f=structuredClone(fixture.reply);Object.assign(f.result.quotation,patch);await expect(parseQuotationReply(f,scope,expected)).rejects.toThrow();});
it('binds command quote and amount',async()=>{await expect(parseQuotationReply(fixture.reply,scope,{...expected,expectedTotalCents:1})).rejects.toThrow();await expect(parseQuotationReply(fixture.reply,scope,{...expected,quoteId:'11dc96f9-990e-430c-aec6-a075e45b52eb'})).rejects.toThrow();});
it.each(['index','issuer','missing'])('rejects invalid line binding %s',async kind=>{const f=structuredClone(fixture.reply);if(kind==='index')f.result.quotation.lines[0].pricingLineIndex=1;else if(kind==='issuer')f.result.quotation.lines[0].companyId='other';else f.result.quotation.lines=[];await expect(parseQuotationReply(f,scope,expected)).rejects.toThrow();});
it('parses backend page and fixes journey/watermark across pages',async()=>{const page=await parseQuotationPage(fixture.listing,scope);expect(page.items).toHaveLength(1);await expect(parseQuotationPage({...fixture.listing,watermark:'99'},scope,page)).rejects.toThrow();await expect(parseQuotationPage({...fixture.listing,scope:{...page.scope,journeyId:'other'}},scope,page)).rejects.toThrow();});
it.each([{hasMore:true,nextCursor:null},{hasMore:false,nextCursor:'cursor'},{watermark:'NaN'}])('rejects malformed pagination %j',async patch=>await expect(parseQuotationPage({...fixture.listing,...patch},scope)).rejects.toThrow());
it('correlates terminal quotation decision without inventing document',async()=>{const reply={...fixture.reply,result:{operationId:expected.operationId,status:'rejected',code:'pricing_quote_expired'}};expect((await parseQuotationReply(reply,scope,expected)).status).toBe('rejected');await expect(parseQuotationReply({...reply,result:{...reply.result,code:'idempotency_conflict'}},scope,expected)).rejects.toThrow();});
it('uses GET private list and cursor as opaque encoded string',async()=>{vi.spyOn(PortalApi.prototype,'restore').mockResolvedValue({identityId:scope.identityId,activeAccess:{id:scope.accessId,companyId:scope.companyId}} as never);const f=vi.fn().mockResolvedValue(new Response(JSON.stringify(fixture.listing)));vi.stubGlobal('fetch',f);await requestQuotationPage(scope,'opaque+/=',new AbortController().signal);expect(f).toHaveBeenCalledWith('/portal/seller/commercial/v1/quotations?limit=25&cursor=opaque%2B%2F%3D',expect.objectContaining({method:'GET',cache:'no-store',credentials:'same-origin'}));});
it('refuses changed access before PDF or list GET',async()=>{vi.spyOn(PortalApi.prototype,'restore').mockResolvedValue({identityId:scope.identityId,activeAccess:{id:'other',companyId:scope.companyId}} as never);const f=vi.fn();vi.stubGlobal('fetch',f);await expect(downloadQuotationPdf(scope,expected.operationId,new AbortController().signal)).rejects.toThrow();expect(f).not.toHaveBeenCalled();});
it('ignores PDF response after abort without creating blob URL',async()=>{vi.spyOn(PortalApi.prototype,'restore').mockResolvedValue({identityId:scope.identityId,activeAccess:{id:scope.accessId,companyId:scope.companyId}} as never);const controller=new AbortController();vi.stubGlobal('fetch',vi.fn(async()=>{controller.abort();return new Response('%PDF-synthetic',{headers:{'Content-Type':'application/pdf'}});}));const make=vi.fn();vi.stubGlobal('URL',Object.assign(URL,{createObjectURL:make}));await expect(downloadQuotationPdf(scope,expected.operationId,controller.signal)).rejects.toThrow();expect(make).not.toHaveBeenCalled();});
it('downloads validated PDF using authorized backend folio filename',async()=>{
 vi.spyOn(PortalApi.prototype,'restore').mockResolvedValue({identityId:scope.identityId,activeAccess:{id:scope.accessId,companyId:scope.companyId}} as never);
 vi.stubGlobal('fetch',vi.fn().mockResolvedValue(new Response('%PDF-synthetic',{headers:{'Content-Type':'application/pdf','Content-Disposition':"attachment; filename*=UTF-8''COT-00042.pdf"}})));
 const make=vi.fn().mockReturnValue('blob:quotation');vi.stubGlobal('URL',Object.assign(URL,{createObjectURL:make,revokeObjectURL:vi.fn()}));let filename='';vi.spyOn(HTMLAnchorElement.prototype,'click').mockImplementation(function(this:HTMLAnchorElement){filename=this.download;});
 await downloadQuotationPdf(scope,expected.operationId,new AbortController().signal);expect(filename).toBe('COT-00042.pdf');expect(make).toHaveBeenCalledTimes(1);
});
it.each([['text/html','%PDF-invalid'],['application/pdf','<html>login</html>']])('rejects invalid PDF %s',async(mime,bytes)=>{
 vi.spyOn(PortalApi.prototype,'restore').mockResolvedValue({identityId:scope.identityId,activeAccess:{id:scope.accessId,companyId:scope.companyId}} as never);vi.stubGlobal('fetch',vi.fn().mockResolvedValue(new Response(bytes,{headers:{'Content-Type':mime}})));
 const make=vi.fn();vi.stubGlobal('URL',Object.assign(URL,{createObjectURL:make}));await expect(downloadQuotationPdf(scope,expected.operationId,new AbortController().signal)).rejects.toThrow();expect(make).not.toHaveBeenCalled();
});
it('hashes original canonical bytes and rejects tampering or missing metadata',async()=>{
 const {webcrypto,createHash}=await import('node:crypto');vi.stubGlobal('crypto',webcrypto);
 const {verifyQuotationCanonical}=await import('./quotations');
 const canonical='{"amount":7.0,"label":"á"}';const document={amount:7,label:'á',documentHash:createHash('sha256').update(canonical,'utf8').digest('hex')};
 await expect(verifyQuotationCanonical(document,{documentCanonical:canonical,hashAlgorithm:'sha256',canonicalFormatVersion:'vafri-json/1'})).resolves.toBeUndefined();
 await expect(verifyQuotationCanonical(document,{documentCanonical:canonical.replace('7.0','7'),hashAlgorithm:'sha256',canonicalFormatVersion:'vafri-json/1'})).rejects.toThrow();
 await expect(verifyQuotationCanonical({...document,amount:8},{documentCanonical:canonical,hashAlgorithm:'sha256',canonicalFormatVersion:'vafri-json/1'})).rejects.toThrow();
 await expect(verifyQuotationCanonical(document,{})).rejects.toThrow();
});
it('snapshots document before asynchronous hash verification',async()=>{
 const {parseQuotationDocument}=await import('./quotations');const value=structuredClone(fixture.reply.result.quotation);
 const parsing=parseQuotationDocument(value,fixture.reply.scope,fixture.reply.result);value.reference='MUTATED AFTER VERIFY START';
 expect((await parsing).reference).toBe(fixture.reply.result.quotation.reference);
});
