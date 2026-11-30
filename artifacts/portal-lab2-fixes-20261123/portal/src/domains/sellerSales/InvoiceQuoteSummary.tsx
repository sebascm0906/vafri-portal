import s from './SellerSales.module.css';
import {money} from './contract';
import type {InvoiceQuote} from './pricing';

/** Present server-authorized amounts; do not infer taxes from invoice selection. */
export function InvoiceQuoteSummary({quote,productNames={}}:{quote:InvoiceQuote;productNames?:Readonly<Record<string,string>>}){
 return <section className={s.quoteSummary} aria-label="Desglose de la venta">
  <dl>
   <div><dt>Importe comercial</dt><dd>{money(quote.baseCents)}</dd></div>
   <div><dt>IVA adicional por factura</dt><dd>{money(quote.taxCents)}</dd></div>
   <div><dt>Total</dt><dd>{money(quote.totalCents)}</dd></div>
  </dl>
  <ul aria-label="Facturación por producto">{quote.lines.map((line,index)=>
   <li key={line.productId}>{productNames[line.productId]?.trim()||`Producto ${index+1}`}: {line.invoiceEffective?(quote.invoiceRequested?'con factura.':'requiere factura.'):'sin factura.'}</li>
  )}</ul>
 </section>;
}
