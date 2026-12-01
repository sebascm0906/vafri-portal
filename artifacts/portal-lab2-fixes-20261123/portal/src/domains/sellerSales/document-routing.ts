import {PortalError} from '@/auth/portal-api';

export type CustomerDocumentKind='invoice'|'note'|'quotation';
export type CustomerDocument=
 |{allowed:true;kind:CustomerDocumentKind;invoiceEffective:boolean;reason:null;issuerPartnerId:string;issuerName:string;companyId:string|null;issuerType:'company'|'internal_rif'}
 |{allowed:false;kind:'blocked';invoiceEffective:false;reason:string;issuerPartnerId:null;issuerName:null;companyId:null;issuerType:null};
export type DocumentOptions={withCustomerInvoice:CustomerDocument;withoutCustomerInvoice:CustomerDocument};
const invalid=():never=>{throw new PortalError('invalid_document_routing');};
const object=(value:unknown):Record<string,unknown>=>value!==null&&typeof value==='object'&&!Array.isArray(value)?value as Record<string,unknown>:invalid();
const text=(value:unknown):string=>typeof value==='string'&&value.trim()?value:invalid();
/** Validate backend authority only. Physical owner, SKU and product class never select the issuer here. */
export function parseCustomerDocument(value:unknown):CustomerDocument{
 const d=object(value);
 if(d.allowed===false){
  if(d.kind!=='blocked'||d.invoiceEffective!==false||d.issuerPartnerId!==null||d.issuerName!==null||d.companyId!==null||d.issuerType!==null)invalid();
  return {allowed:false,kind:'blocked',invoiceEffective:false,reason:text(d.reason),issuerPartnerId:null,issuerName:null,companyId:null,issuerType:null};
 }
 if(d.allowed!==true||!['invoice','note','quotation'].includes(String(d.kind))||d.reason!==null||d.invoiceEffective!==(d.kind==='invoice'))invalid();
 const kind=d.kind as CustomerDocumentKind;
 if(kind==='note'?(d.issuerType!=='internal_rif'||d.companyId!==null):(d.issuerType!=='company'||typeof d.companyId!=='string'||!d.companyId.trim()))invalid();
 return {allowed:true,kind,invoiceEffective:d.invoiceEffective as boolean,reason:null,issuerPartnerId:text(d.issuerPartnerId),issuerName:text(d.issuerName),companyId:d.companyId as string|null,issuerType:d.issuerType as 'company'|'internal_rif'};
}
/** Preview choices are independent: a mandatory invoice can apply even to the false choice. */
export function parseDocumentOptions(value:unknown):DocumentOptions{
 const d=object(value);
 return {withCustomerInvoice:parseCustomerDocument(d.withCustomerInvoice),withoutCustomerInvoice:parseCustomerDocument(d.withoutCustomerInvoice)};
}
