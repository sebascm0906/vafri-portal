import s from './SellerSales.module.css';
import {DOCUMENT_LABELS,money} from './contract';
import type {CommercialQuote,CommercialQuoteLine} from './commercial-pricing';
import type {InvoiceQuote,InvoiceQuoteLine} from './pricing';

const lineText=(quote:InvoiceQuote|CommercialQuote,line:InvoiceQuoteLine|CommercialQuoteLine)=>{
 const routed=quote.contract==='seller-commercial-price/1'?(line as CommercialQuoteLine):null;
 if(!routed?.customerDocument)return line.invoiceEffective?(quote.invoiceRequested?'con factura':'requiere factura'):'sin factura';
 const kind=routed.customerDocument.kind;
 const document=kind==='invoice'?(quote.invoiceRequested?'con factura':'requiere factura'):kind==='note'?'sin factura, nota de venta':'sin factura, cotización';
 // Exact server decimal string; never recomputed from the two-decimal display.
 return routed.unitPriceDecimal?`${document} · precio unitario $${routed.unitPriceDecimal}`:document;
};

/** Present server-authorized amounts and document; do not infer taxes or document from invoice selection or category. */
export function InvoiceQuoteSummary({quote,productNames={}}:{quote:InvoiceQuote|CommercialQuote;productNames?:Readonly<Record<string,string>>}){
 const commercial=quote.contract==='seller-commercial-price/1'?quote:null;
 return <section className={s.quoteSummary} aria-label="Desglose de la venta">
  <dl>
   {commercial&&<div><dt>Documento</dt><dd>{DOCUMENT_LABELS[commercial.documentClass]}{commercial.documentClass==='invoice'&&!commercial.invoiceRequested?' obligatoria para este cliente':''}</dd></div>}
   <div><dt>Importe comercial</dt><dd>{money(quote.baseCents)}</dd></div>
   <div><dt>IVA adicional por factura</dt><dd>{money(quote.taxCents)}</dd></div>
   {commercial&&commercial.roundingAdjustmentCents!==0&&<div><dt>Ajuste de redondeo</dt><dd>{money(commercial.roundingAdjustmentCents)}</dd></div>}
   <div><dt>Total</dt><dd>{money(quote.totalCents)}</dd></div>
  </dl>
  <ul aria-label="Facturación por producto">{quote.lines.map((line,index)=>
   <li key={line.productId}>{productNames[line.productId]?.trim()||`Producto ${index+1}`}: {lineText(quote,line)}.</li>
  )}</ul>
 </section>;
}
