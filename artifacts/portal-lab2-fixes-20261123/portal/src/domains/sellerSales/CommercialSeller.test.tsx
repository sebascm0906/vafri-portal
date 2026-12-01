import React from 'react';
import {it,expect,vi,afterEach,beforeEach} from 'vitest';
import {render,screen,fireEvent,act,cleanup} from '@testing-library/react';
import {PortalScopeContext} from '@/auth/PortalGuard';
import {SellerSales} from './SellerSales';
// Final matrix HTTP exports, byte-exact (see __fixtures__/matrix/MANIFEST.json). Derived variants below are labelled synthetic.
import fixture from './__fixtures__/matrix/commercial-policy-http.json';
import quotationExport from './__fixtures__/matrix/commercial-quotation-http.json';
const w=fixture.workspace,scope={identityId:w.identityId,accessId:w.accessId,companyId:w.companyId};
const [paste,misc]=w.products;
vi.mock('@/auth/portal-api',async original=>({...await original<typeof import('@/auth/portal-api')>(),PortalApi:class{async restore(){return{identityId:fixture.workspace.identityId,csrfToken:'synthetic',activeAccess:{id:fixture.workspace.accessId,companyId:fixture.workspace.companyId}};}}}));
const response=(x:unknown,status=200)=>({ok:status<400,status,json:async()=>x});
type Workspace=typeof w;
const discovery=(ws:Workspace=w)=>({...ws,pricingContract:'seller-invoice-price/2',customers:ws.customers.map(c=>({...c,prices:c.prices.map(p=>({...p,maxDiscount:Math.floor(Math.min(19,p.maxDiscount))}))}))});
const quote=(request:{invoiceRequested:boolean;lines:{discount:number}[]})=>({...fixture.quote,input:request,invoiceRequested:request.invoiceRequested,expiresAt:new Date(Date.now()+600000).toISOString(),lines:fixture.quote.lines.map(l=>({...l,discount:request.lines[0].discount}))});
const quotationQuote=(request:{customerId:string;catalogRevision:string;invoiceRequested:boolean;lines:{productId:string;discount:number}[]})=>({...quotationExport.quote,customerId:request.customerId,catalogRevision:request.catalogRevision,input:request,expiresAt:new Date(Date.now()+600000).toISOString(),lines:[{...quotationExport.quote.lines[0],productId:request.lines[0].productId,discount:request.lines[0].discount}]});
/** Synthetic derivation: replaces one option with another validated shape to exercise preview branches. */
const withOption=(index:number,key:'withCustomerInvoice'|'withoutCustomerInvoice',option:Record<string,unknown>,base:Workspace=w)=>{const ws=structuredClone(base);Object.assign(ws.customers[0].prices[index].documentOptions[key],option);return ws;};
const RIF_NOTE={allowed:true,kind:'note',invoiceEffective:false,reason:null,issuerPartnerId:'93',issuerName:'Synthetic internal RIF',companyId:null,issuerType:'internal_rif'};
const INVOICE=fixture.workspace.customers[0].prices[0].documentOptions.withCustomerInvoice;
const serve=(ws:Workspace,extra?:(url:string,init?:RequestInit)=>unknown)=>{const f=vi.fn(async(url:string,init?:RequestInit)=>{
 if(url==='/portal/seller/workspace')return response(discovery(ws));
 if(url==='/portal/seller/commercial/v1/workspace')return response(ws);
 const out=extra?.(url,init);if(out!==undefined)return out;
 throw Error('Unexpected '+url);
});vi.stubGlobal('fetch',f);return f;};
const quoting=(url:string,init?:RequestInit)=>url.endsWith('/quote')?response(quote(JSON.parse(String(init?.body)))):undefined;
const view=()=>render(<PortalScopeContext.Provider value={scope}><SellerSales/></PortalScopeContext.Provider>);
const button=(name:string|RegExp)=>screen.getByRole('button',{name}) as HTMLButtonElement;
beforeEach(()=>{window.history.replaceState(null,'','/vendedor/ventas');Object.defineProperty(navigator,'locks',{configurable:true,value:{request:async(_key:string,run:()=>Promise<unknown>)=>run()}});});
afterEach(()=>{cleanup();localStorage.clear();vi.unstubAllGlobals();});
async function pick(){fireEvent.click(await screen.findByRole('button',{name:/V2 synthetic customer/}));}
const qty=(name:string,value:string)=>fireEvent.change(screen.getByLabelText(`Cantidad de ${name}`),{target:{value}});
const discountField=()=>screen.getByLabelText('Descuento de la operación') as HTMLInputElement;
const invoiceBox=()=>screen.getByRole('checkbox',{name:/Con factura/});

it('invoice option drives the action; uniform 27.1, exact unit decimal and rounding are shown',async()=>{
 const posts:string[]=[];const f=serve(w,(url,init)=>{if(url.endsWith('/quote'))posts.push(String(init?.body));return quoting(url,init);});
 view();await pick();qty(paste.name,'1');
 expect(discountField().tagName).toBe('INPUT');fireEvent.change(discountField(),{target:{value:'27.1'}});fireEvent.click(invoiceBox());
 await act(async()=>fireEvent.click(button('Revisar venta con factura')));
 expect(JSON.parse(posts[0])).toMatchObject({invoiceRequested:true,lines:[{productId:paste.id,quantity:1,discount:27.1}]});
 expect(screen.getByText('Factura')).toBeTruthy();expect(screen.getByText('Ajuste de redondeo')).toBeTruthy();expect(screen.getByText('$0.01')).toBeTruthy();
 expect(screen.getByText(/precio unitario \$66\.468/)).toBeTruthy();
 expect(button('Confirmar venta con factura')).toBeTruthy();expect(f.mock.calls.some(([url])=>url.includes('/pricing/v2/'))).toBe(false);
});

it('a blocked option shows the server reason and never requests a quote',async()=>{
 const f=serve(w);view();await pick();qty(paste.name,'1');
 expect(screen.getByRole('alert').textContent).toMatch(/No se puede continuar sin factura: Synthetic supply article \(Falta configuración comercial/);
 expect(button('Revisar y confirmar').disabled).toBe(true);
 expect(f.mock.calls.some(([url])=>String(url).endsWith('/quote'))).toBe(false);
});

it('blocks mixed document classes visibly without clamping the typed discount',async()=>{
 serve(withOption(0,'withoutCustomerInvoice',RIF_NOTE));view();await pick();
 qty(paste.name,'1');fireEvent.change(discountField(),{target:{value:'27.1'}});qty(misc.name,'1');
 expect(discountField().value).toBe('27.1');
 expect(screen.getByText(/requieren documentos distintos \(Nota de venta, Cotización\)/)).toBeTruthy();
 expect(button('Revisar y confirmar').disabled).toBe(true);
});

it('document follows the customer option, not the product category',async()=>{
 serve(w);view();await pick();qty(misc.name,'1');
 expect(button('Calcular cotización')).toBeTruthy();
 fireEvent.click(invoiceBox());
 expect(button('Revisar venta con factura').disabled).toBe(false);
});

it('one discount, decimal up to four places, product minimum blocks and nothing is clamped',async()=>{
 serve(w);view();await pick();fireEvent.click(invoiceBox());qty(paste.name,'1');qty(misc.name,'1');
 fireEvent.change(discountField(),{target:{value:'5'}});
 expect(discountField().value).toBe('5');
 expect(screen.getByRole('alert').textContent).toMatch(/supera el máximo permitido \(0%\) por: Mini additional product/);
 expect(button('Revisar venta con factura').disabled).toBe(true);
 qty(misc.name,'0');expect(screen.queryByRole('alert')).toBeNull();
 fireEvent.change(discountField(),{target:{value:'7.12345'}});expect(screen.getByRole('alert').textContent).toMatch(/hasta cuatro decimales/);
 fireEvent.change(discountField(),{target:{value:'27.2'}});expect(screen.getByRole('alert')).toBeTruthy();expect(discountField().value).toBe('27.2');
 fireEvent.change(discountField(),{target:{value:'27.1'}});expect(screen.queryByRole('alert')).toBeNull();
});

it('caps at the customer maximum the server reports, not at 27.1',async()=>{
 const ws=structuredClone(w);ws.customers[0].prices[0].maxDiscount=7.1234;serve(ws);view();await pick();fireEvent.click(invoiceBox());qty(paste.name,'1');
 fireEvent.change(discountField(),{target:{value:'7.1234'}});expect(screen.queryByRole('alert')).toBeNull();
 fireEvent.change(discountField(),{target:{value:'7.2'}});expect(screen.getByRole('alert').textContent).toMatch(/\(7\.1234%\)/);expect(discountField().value).toBe('7.2');
});

it('mandatory invoice: "sin factura" resolving to invoice is shown before and after the quote',async()=>{
 const posts:string[]=[];serve(withOption(0,'withoutCustomerInvoice',INVOICE),(url,init)=>{if(url.endsWith('/quote'))posts.push(String(init?.body));return quoting(url,init);});
 view();await pick();qty(paste.name,'1');
 expect(screen.getByText(/Este cliente requiere factura/)).toBeTruthy();
 await act(async()=>fireEvent.click(button('Revisar venta con factura')));
 expect(JSON.parse(posts[0]).invoiceRequested).toBe(false);
 expect(screen.getByText(/obligatoria para este cliente/)).toBeTruthy();expect(screen.getByText('con factura obligatoria')).toBeTruthy();
 expect(button('Confirmar venta con factura')).toBeTruthy();
});

it('the server quote is final authority over the preview option',async()=>{
 serve(withOption(0,'withoutCustomerInvoice',RIF_NOTE),quoting);view();await pick();qty(paste.name,'1');
 await act(async()=>fireEvent.click(button('Revisar venta con nota')));
 expect(button('Confirmar venta con factura')).toBeTruthy();expect(screen.queryByRole('button',{name:'Confirmar venta con nota'})).toBeNull();
});

it('commercial discovery error does not fall back to legacy workspace sale',async()=>{
 const f=vi.fn(async(url:string)=>url.endsWith('/commercial/v1/workspace')?response({code:'forbidden'},403):response(discovery()));vi.stubGlobal('fetch',f);view();
 expect(await screen.findByRole('alert')).toBeTruthy();expect(screen.queryByRole('button',{name:/V2 synthetic customer/})).toBeNull();
});

it('keeps preview-only quotation out of sale confirmation and posts no sale',async()=>{
 const f=serve(w,(url,init)=>url.endsWith('/quote')?response(quotationQuote(JSON.parse(String(init?.body)))):undefined);
 view();await pick();qty(misc.name,'1');
 await act(async()=>fireEvent.click(button('Calcular cotización')));
 expect(screen.getByText(/sin factura, cotización/)).toBeTruthy();
 expect(screen.queryByRole('button',{name:/Confirmar venta/})).toBeNull();expect(screen.getByText(/aún no está guardada/)).toBeTruthy();expect(f.mock.calls.filter(([url])=>url.endsWith('/sales'))).toHaveLength(0);
});

it('server mixed-class refusal is explained and nothing is registered',async()=>{
 const f=serve(w,url=>url.endsWith('/quote')?response({code:'mixed_request_classes'},422):undefined);
 view();await pick();fireEvent.click(invoiceBox());qty(paste.name,'1');
 await act(async()=>fireEvent.click(button('Revisar venta con factura')));
 expect(screen.getByRole('alert').textContent).toMatch(/requieren documentos distintos/);
 expect(f.mock.calls.filter(([url])=>url.endsWith('/sales'))).toHaveLength(0);
});

it('persists commercial body before POST and recovers timeout without using the legacy endpoint',async()=>{
 let command='';const f=serve(w,(url,init)=>{
  if(url.endsWith('/sales')){
   command=String(init?.body);const stored=JSON.parse(localStorage.getItem('vafri.seller.pending:'+JSON.stringify([scope.identityId,scope.accessId,scope.companyId]))!);
   expect(stored).toEqual({protocol:'commercial/v1',bodyExacto:command,kind:'sale'});throw Error('timeout after commit');
  }
  if(url.includes('/commercial/v1/operations/'))return response({result:{...fixture.reply.result,operationId:JSON.parse(command).operationId}});
  return quoting(url,init);
 });const mount=view();await pick();qty(paste.name,'1');fireEvent.change(discountField(),{target:{value:'27.1'}});fireEvent.click(invoiceBox());
 await act(async()=>fireEvent.click(button('Revisar venta con factura')));await act(async()=>fireEvent.click(button('Confirmar venta con factura')));
 expect(JSON.parse(command)).toMatchObject({expectedTotalCents:4846});
 expect(await screen.findByRole('alert')).toBeTruthy();mount.unmount();view();await act(async()=>fireEvent.click(button('Reintentar misma venta')));
 expect(await screen.findByText(/Venta registrada/)).toBeTruthy();expect(f.mock.calls.filter(([url])=>url.endsWith('/sales'))).toHaveLength(1);expect(f.mock.calls.some(([url])=>url.includes('/pricing/v2/'))).toBe(false);
});

it('ignores a late sale response after access changes and retains its old-scope journal',async()=>{
 let switched=false;let resolvePost!:(value:unknown)=>void;let command='';
 const f=vi.fn(async(url:string,init?:RequestInit)=>{
  if(url.endsWith('/quote'))return response(quote(JSON.parse(String(init?.body))));
  if(url.endsWith('/sales')){command=String(init?.body);return new Promise(resolve=>{resolvePost=resolve;});}
  const data=url.endsWith('/commercial/v1/workspace')?structuredClone(w):discovery();
  return response(switched?{...data,identityId:'other',customers:[],sales:[]}:data);
 });vi.stubGlobal('fetch',f);const mounted=view();await pick();qty(paste.name,'1');fireEvent.change(discountField(),{target:{value:'27.1'}});fireEvent.click(invoiceBox());
 await act(async()=>fireEvent.click(button('Revisar venta con factura')));
 await act(async()=>{fireEvent.click(button('Confirmar venta con factura'));});
 switched=true;await act(async()=>{window.location.hash='#ventas';window.dispatchEvent(new Event('hashchange'));mounted.rerender(<PortalScopeContext.Provider value={{...scope,identityId:'other'}}><SellerSales/></PortalScopeContext.Provider>);});
 await act(async()=>resolvePost(response({result:{...fixture.reply.result,operationId:JSON.parse(command).operationId},sales:[{...fixture.reply.sales[0],name:'OLD_SCOPE_ORDER'}]})));
 expect(screen.queryByText('OLD_SCOPE_ORDER')).toBeNull();
 expect(localStorage.getItem('vafri.seller.pending:'+JSON.stringify([scope.identityId,scope.accessId,scope.companyId]))).not.toBeNull();
});

it('sales list: failed invoice draft stays pending and mandatory invoice is visible; never shown as issued',async()=>{
 const sales=structuredClone(fixture.reply.sales) as unknown as {document:Record<string,unknown>}[];Object.assign(sales[0].document,{invoiceRequested:false,invoiceDraft:null});
 serve({...structuredClone(w),sales} as unknown as Workspace);window.location.hash='#ventas';view();
 const text=(await screen.findByText(/factura pendiente de generar/)).textContent!;
 expect(text).toMatch(/Con factura \(obligatoria para este cliente\)/);expect(text).not.toMatch(/timbrada|emitida/i);
});

it('sales list: existing draft is labelled as draft, not stamped',async()=>{
 serve({...structuredClone(w),sales:structuredClone(fixture.reply.sales)} as unknown as Workspace);window.location.hash='#ventas';view();
 expect((await screen.findByText(/factura en borrador, aún sin timbrar/)).textContent).toMatch(/^Con factura —/);
});

it('exposes saved quotations only with negotiated capability and loads scoped read-only history',async()=>{
 const f=serve(w,url=>url.includes('/commercial/v1/quotations')?response({code:'forbidden'},403):undefined);
 view();const link=await screen.findByRole('link',{name:'Cotizaciones'});
 await act(async()=>{fireEvent.click(link);window.location.hash='#cotizaciones';window.dispatchEvent(new Event('hashchange'));});
 expect(await screen.findByText('No se pudieron consultar las cotizaciones. Reintenta la consulta.')).toBeTruthy();
 expect(f.mock.calls.some(([url])=>url.includes('/commercial/v1/quotations'))).toBe(true);
});
