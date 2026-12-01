import {describe,expect,it} from 'vitest';
import {parseCustomerDocument,parseDocumentOptions} from './document-routing';
// Proposed matrix DTO, matched to backend producer; not a real HTTP acceptance fixture.
const invoice={allowed:true,kind:'invoice',invoiceEffective:true,reason:null,issuerPartnerId:'92',issuerName:'Synthetic commercial issuer',companyId:'3',issuerType:'company'};
const note={...invoice,kind:'note',invoiceEffective:false,issuerPartnerId:'93',issuerName:'Synthetic internal RIF',companyId:null,issuerType:'internal_rif'};
const quotation={...invoice,kind:'quotation',invoiceEffective:false};
const blocked={allowed:false,kind:'blocked',invoiceEffective:false,reason:'pricing_routing_incomplete',issuerPartnerId:null,issuerName:null,companyId:null,issuerType:null};
describe('authoritative customer document matrix',()=>{
 it.each([invoice,note,quotation,blocked])('preserves $kind without deriving issuer from source company',value=>expect(parseCustomerDocument(value)).toEqual(value));
 it('accepts mandatory invoice on the without-invoice preview without overriding authority',()=>expect(parseDocumentOptions({withCustomerInvoice:invoice,withoutCustomerInvoice:invoice}).withoutCustomerInvoice.kind).toBe('invoice'));
 it.each([note,quotation,blocked])('keeps both option outcomes independently',value=>expect(parseDocumentOptions({withCustomerInvoice:invoice,withoutCustomerInvoice:value}).withoutCustomerInvoice).toEqual(value));
 it.each(['allowed','kind','invoiceEffective','reason','issuerPartnerId','issuerName','companyId','issuerType'])('rejects incomplete authority: %s',key=>{const value:Record<string,unknown>={...invoice};delete value[key];expect(()=>parseCustomerDocument(value)).toThrow();});
 it.each([{...invoice,allowed:false},{...invoice,invoiceEffective:false},{...note,invoiceEffective:true},{...quotation,invoiceEffective:true},{...invoice,reason:'blocked'},{...note,companyId:'1'},{...invoice,companyId:null},{...note,issuerType:'company'},{...invoice,issuerPartnerId:''},{...invoice,issuerName:''},{...blocked,reason:null},{...blocked,issuerPartnerId:'92'},{...blocked,companyId:'3'},{...blocked,invoiceEffective:true}])('rejects contradictory routing evidence',value=>expect(()=>parseCustomerDocument(value)).toThrow());
 it('does not substitute one missing choice with the other',()=>expect(()=>parseDocumentOptions({withCustomerInvoice:invoice})).toThrow());
 it('copies validated authority, unaffected by subsequent input mutation',()=>{const value={...invoice};const parsed=parseCustomerDocument(value);value.issuerName='changed';expect(parsed.issuerName).toBe(invoice.issuerName);});
});
