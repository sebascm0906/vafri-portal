import {webcrypto} from 'node:crypto';
import {beforeEach,describe,expect,it,vi} from 'vitest';
// Byte-exact copies of the final 54-test matrix export (specimens/matrix/MANIFEST.json); synthetic data only.
import policy from './__fixtures__/matrix/commercial-policy-http.json';
import quotation from './__fixtures__/matrix/commercial-quotation-http.json';
import terminal from './__fixtures__/matrix/commercial-terminal-http.json';
import previous from './__fixtures__/commercial-http.json';
import historical from './__fixtures__/quotation-http.json';
import {parseCommercialWorkspace,parseSales,parseWorkspace} from './contract';
import {parseCommercialQuote,parseStoredCommercialQuote} from './commercial-pricing';
import {parseQuotationPage,parseQuotationReply} from './quotations';
import {commercialPending,knownRejection} from './pending';
beforeEach(()=>vi.stubGlobal('crypto',webcrypto));
const scopeOf=(w:{identityId:string;accessId:string;companyId:string})=>({identityId:w.identityId,accessId:w.accessId,companyId:w.companyId});
const live=<T extends {expiresAt:string}>(q:T)=>Date.parse(q.expiresAt)-1000;

describe('final commercial workspace wire',()=>{
 it.each([['invoice/RIF',policy],['quotation',quotation]] as const)('accepts per-customer document options without global product class (%s)',(_name,f)=>{
  const w=parseCommercialWorkspace(f.workspace,scopeOf(f.workspace));
  expect(()=>parseWorkspace(f.workspace,scopeOf(f.workspace))).toThrow();
  for(const [i,price] of w.customers[0].prices.entries())expect(price.documentOptions).toEqual(f.workspace.customers[0].prices[i].documentOptions);
  for(const product of w.products){expect(product).not.toHaveProperty('documentClass');expect(product).not.toHaveProperty('allowedAction');}
  expect(w.customers[0].blockedOffers).toEqual([]);
 });
 it('keeps a blocked option with its reason instead of failing the workspace',()=>{
  const w=parseCommercialWorkspace(policy.workspace,scopeOf(policy.workspace));
  expect(w.customers[0].prices[0].documentOptions?.withoutCustomerInvoice).toMatchObject({allowed:false,kind:'blocked',reason:'commercial_configuration_invalid'});
  expect(w.customers[0].prices[1].documentOptions?.withoutCustomerInvoice).toMatchObject({allowed:true,kind:'quotation'});
 });
 it('rejects the superseded provisional wire that lacks per-customer options',()=>{
  expect(()=>parseCommercialWorkspace(previous.workspace,scopeOf(previous.workspace))).toThrow();
 });
 it.each(['withCustomerInvoice','withoutCustomerInvoice'] as const)('requires both options: missing %s',key=>{
  const w=structuredClone(policy.workspace);delete (w.customers[0].prices[0].documentOptions as Record<string,unknown>)[key];
  expect(()=>parseCommercialWorkspace(w,scopeOf(w))).toThrow();
 });
 it('rejects contradictory option evidence',()=>{
  const w=structuredClone(policy.workspace);Object.assign(w.customers[0].prices[0].documentOptions.withCustomerInvoice,{invoiceEffective:false});
  expect(()=>parseCommercialWorkspace(w,scopeOf(w))).toThrow();
 });
 it('parses blocked offers as reasons only',()=>{
  const w=structuredClone(policy.workspace) as unknown as {customers:{blockedOffers:unknown[]}[]};w.customers[0].blockedOffers=[{productId:'mini:x',code:'commercial_policy_unconfigured'}];
  expect(parseCommercialWorkspace(w,scopeOf(policy.workspace)).customers[0].blockedOffers).toEqual([{productId:'mini:x',code:'commercial_policy_unconfigured'}]);
  w.customers[0].blockedOffers=[{productId:'mini:x'}];expect(()=>parseCommercialWorkspace(w,scopeOf(policy.workspace))).toThrow();
 });
});

describe('final commercial quote wire',()=>{
 it('accepts documentClass invoice with authoritative per-line customer document and exact unit decimal',()=>{
  const q=parseCommercialQuote(policy.quote,policy.quote.input,live(policy.quote));
  expect(q.documentClass).toBe('invoice');
  expect(q.lines[0].customerDocument).toEqual(policy.quote.lines[0].customerDocument);
  expect(q.lines[0].unitPriceDecimal).toBe('66.468');
  expect(q.totalCents).toBe(4846);expect(q.lines[0].nativeSaleLineTotalCents).toBe(4845);
 });
 it('accepts documentClass quotation from the final quotation export',()=>{
  const q=parseCommercialQuote(quotation.quote,quotation.quote.input,live(quotation.quote));
  expect(q.documentClass).toBe('quotation');expect(q.lines[0].customerDocument?.kind).toBe('quotation');expect(q.lines[0].unitPriceDecimal).toBe('100.0');
 });
 it('accepts mandatory invoice when the seller asked for no invoice',()=>{
  const q=structuredClone(policy.quote);q.invoiceRequested=false;q.input.invoiceRequested=false;
  expect(parseCommercialQuote(q,q.input,live(q))).toMatchObject({invoiceRequested:false,documentClass:'invoice',invoiceEffective:true});
 });
 it.each(['customerDocument','unitPriceDecimal'])('requires %s on live quotes',key=>{
  const q=structuredClone(policy.quote);delete (q.lines[0] as Record<string,unknown>)[key];expect(()=>parseCommercialQuote(q,q.input,live(q))).toThrow();
 });
 it.each([
  ['root class differs from line document',(q:Q)=>{q.documentClass='note';}],
  ['unknown class',(q:Q)=>{q.documentClass='pending';}],
  ['blocked line document',(q:Q)=>{q.lines[0].customerDocument={allowed:false,kind:'blocked',invoiceEffective:false,reason:'pricing_routing_incomplete',issuerPartnerId:null,issuerName:null,companyId:null,issuerType:null} as never;}],
  ['line invoice effect contradicts document',(q:Q)=>{q.lines[0].customerDocument={...q.lines[0].customerDocument,kind:'quotation',invoiceEffective:false};}],
  ['numeric unit decimal',(q:Q)=>{(q.lines[0] as Record<string,unknown>).unitPriceDecimal=66.468;}],
  ['malformed unit decimal',(q:Q)=>{q.lines[0].unitPriceDecimal='66,468';}],
 ])('rejects %s',(_name,mutate)=>{const q=structuredClone(policy.quote) as Q;mutate(q);expect(()=>parseCommercialQuote(q,q.input,live(q))).toThrow();});
 it('rejects a quote mixing document classes across lines',()=>{
  const q=structuredClone(policy.quote);q.invoiceRequested=false;q.input.invoiceRequested=false;const second={...structuredClone(quotation.quote.lines[0]),discount:27.1,productId:'mini:second'};
  q.input.lines.push({productId:'mini:second',quantity:1,discount:27.1});q.lines.push(second as never);
  for(const field of ['baseCents','taxCents','totalCents','roundingAdjustmentCents'] as const)q[field]+=second[field];
  expect(()=>parseCommercialQuote(q,q.input,live(q))).toThrow();
 });
});
type Q=typeof policy.quote&{documentClass:string};

describe('stored and journaled history remains readable',()=>{
 const qs=quotation.reply.scope,scope={identityId:qs.identityId,accessId:'seller:fixture',companyId:qs.companyIds[0]};
 it('verifies final stored quotation bytes and keeps routing metadata',async()=>{
  const r=await parseQuotationReply(quotation.reply,scope,{...quotation.command,quotationScope:qs});
  expect(r.status).toBe('confirmed');if(r.status!=='confirmed')return;
  expect(r.quotation.pricing.lines[0].customerDocument?.kind).toBe('quotation');expect(r.quotation.pricing.lines[0].unitPriceDecimal).toBe('100.0');
  expect((await parseQuotationPage(quotation.listing,scope)).items[0].documentHash).toBe(r.quotation.documentHash);
 });
 it('still parses historical stored quotations created before routing metadata',async()=>{
  const old=historical.reply,oldScope={identityId:old.scope.identityId,accessId:'seller:fixture',companyId:old.scope.companyIds[0]};
  const r=await parseQuotationReply(old,oldScope,{...historical.command,quotationScope:old.scope});expect(r.status).toBe('confirmed');
  if(r.status==='confirmed'){expect(r.quotation.pricing.lines[0].customerDocument).toBeUndefined();expect(r.quotation.pricing.documentClass).toBe('quotation');}
 });
 it('stored quotation with partial routing metadata is not trusted',()=>{
  const p=structuredClone(quotation.reply.result.quotation.pricing);const line={...p.lines[0],productId:'mini:second'} as Record<string,unknown>;delete line.customerDocument;
  p.input.lines.push({...p.input.lines[0],productId:'mini:second'});p.lines.push(line as never);for(const f of ['baseCents','totalCents'] as const)p[f]*=2;
  expect(()=>parseStoredCommercialQuote(p)).toThrow();
 });
 it('final terminal export is recognized for journaled sale bodies',()=>{
  for(const key of ['legacy','quotation'] as const){const f=terminal[key],raw=JSON.stringify(f.command),payload=key==='quotation'?commercialPending(raw):raw;
   for(const action of ['post','lookup','replay'] as const)expect(knownRejection(f[action].body.result,payload,f[action].status)).toBe(true);}
  expect(terminal.businessAfter).toEqual(terminal.businessBefore);
 });
 it('keeps draft invoice reference without implying issuance; null stays pending',()=>{
  const [sale]=parseSales(policy.reply.sales);expect(sale.document).toMatchObject({kind:'fv_invoice',invoiceDraft:{id:'146',state:'draft'}});
  const failed=structuredClone(policy.reply.sales);(failed[0].document as Record<string,unknown>).invoiceDraft=null;expect(parseSales(failed)[0].document?.invoiceDraft).toBeNull();
  const legacy=structuredClone(policy.reply.sales);delete (legacy[0].document as Record<string,unknown>).invoiceDraft;expect(parseSales(legacy)[0].document?.invoiceDraft).toBeUndefined();
 });
});
