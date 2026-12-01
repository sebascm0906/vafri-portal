import React from 'react';
import {afterEach,expect,it,vi} from 'vitest';
import {cleanup,fireEvent,render,screen,waitFor} from '@testing-library/react';
import {PortalScopeContext} from '@/auth/PortalGuard';
import {BankDeposits} from './BankDeposits';
import {previousMonth,toCents} from './contract';

const scope={identityId:'i',accessId:'grant:9',companyId:'3'};
const res=(v:unknown,status=200)=>({ok:status<400,status,json:async()=>v}) as Response;
const session={identityId:'i',name:'Ruth',identityKind:'employee',expiresAt:new Date(Date.now()+6e5).toISOString(),csrfToken:'csrf',accesses:[],activeAccess:null};
const journal={id:54,name:'Banco',bank:'BBVA',last4:'1234'};
const cash={id:'5',orderName:'S00019',customerName:'ALFREDO ROCHA',sellerName:'Cristian',load:'Carga 28',method:'cash',reference:'',amountCents:12500,date:'2026-11-27'};
const transfer={...cash,id:'6',orderName:'S00020',method:'transfer',reference:'SPEI-1',amountCents:7500};
const workspace=(extra:Record<string,unknown>={})=>({schemaVersion:1,scope,role:'accounting',ready:{clearingJournal:true,differenceAccount:true,bankAccounts:true},
 journals:[journal],pending:[cash,transfer],openInvoices:[],deposits:[],...extra});
afterEach(()=>{cleanup();vi.unstubAllGlobals();});
const mount=()=>render(<PortalScopeContext.Provider value={scope}><BankDeposits/></PortalScopeContext.Provider>);
const png=()=>new File([new Uint8Array([137,80,78,71,13,10,26,10])],'ficha.png',{type:'image/png'});

function fill(amount:string){
 fireEvent.change(screen.getByLabelText('Cuenta bancaria'),{target:{value:'54'}});
 fireEvent.change(screen.getByLabelText('Monto depositado'),{target:{value:amount}});
 fireEvent.change(screen.getByLabelText('Referencia o folio'),{target:{value:'FICHA-001'}});
 fireEvent.change(screen.getByLabelText('Foto de la ficha'),{target:{files:[png()]}});
}

it('deposits the chosen collections with the slip and the bank account',async()=>{
 const posted:Record<string,unknown>[]=[];let done=false;
 vi.stubGlobal('fetch',vi.fn(async(url:string,init?:RequestInit)=>{
  if(url==='/settlement/bank-deposits/workspace')return res(workspace(done?{pending:[transfer]}:{}));
  if(url==='/portal/session')return res(session);
  if(url==='/settlement/bank-deposits/commands'){posted.push(JSON.parse(String(init?.body)));done=true;return res({code:'ok',deposit:{amountCents:12500}});}
  throw new Error(url);
 }));
 mount();
 fireEvent.click(await screen.findByLabelText('Depositar S00019'));
 fill('125.00');
 expect(await screen.findByText('El monto coincide con los cobros.')).toBeTruthy();
 const button=screen.getByText('Registrar depósito') as HTMLButtonElement;
 await waitFor(()=>expect(button.disabled).toBe(false));
 fireEvent.click(button);
 expect(await screen.findByText(/Depósito registrado/)).toBeTruthy();
 expect(posted[0]).toMatchObject({action:'create',journalId:54,amountCents:12500,reference:'FICHA-001',collectionIds:['5'],expectedScope:scope,proof:{mime:'image/png',encoding:'base64'}});
 expect(posted[0]).not.toHaveProperty('differenceReason');
 await waitFor(()=>expect(screen.queryByLabelText('Depositar S00019')).toBeNull());
});

it('asks for a reason when the amount does not match',async()=>{
 vi.stubGlobal('fetch',vi.fn(async()=>res(workspace())));
 mount();
 fireEvent.click(await screen.findByLabelText('Depositar S00019'));
 fill('120');
 expect(await screen.findByText(/faltante de/)).toBeTruthy();
 const button=screen.getByText('Registrar depósito') as HTMLButtonElement;
 await waitFor(()=>expect(screen.getByText(/Diferencia:/)).toBeTruthy());
 expect(button.disabled).toBe(true);
 fireEvent.change(screen.getByLabelText(/Motivo de la diferencia/),{target:{value:'Faltó un billete'}});
 await waitFor(()=>expect(button.disabled).toBe(false));
});

it('is read only for Gerencia',async()=>{
 vi.stubGlobal('fetch',vi.fn(async()=>res(workspace({role:'management'}))));
 mount();
 expect(await screen.findByText(/Solo consulta/)).toBeTruthy();
 expect(screen.queryByLabelText('Depositar S00019')).toBeNull();
 expect(screen.queryByText('Registrar depósito')).toBeNull();
});

it('rejects an answer for another company',async()=>{
 vi.stubGlobal('fetch',vi.fn(async()=>res(workspace({scope:{...scope,companyId:'1'}}))));
 mount();
 expect((await screen.findByRole('alert')).textContent).toContain('No se pudo validar');
});

it('issues the monthly global invoice for a closed month',async()=>{
 const posted:Record<string,unknown>[]=[];let issued=false;
 const period=previousMonth();
 vi.stubGlobal('fetch',vi.fn(async(url:string,init?:RequestInit)=>{
  if(url==='/settlement/bank-deposits/workspace')return res(workspace());
  if(url.startsWith('/settlement/bank-deposits/global'))return res({schemaVersion:1,scope,period,closed:true,
   record:issued?{id:1,period,state:'sent',error:null,actor:'Ruth',total:116,invoices:1,uuid:'ABC-123'}:null,
   candidates:issued?[]:[{order:'S00021',customer:'MOSTRADOR',total:116,method:'cash',collectedOn:`${period}-20`}]});
  if(url==='/portal/session')return res(session);
  if(url==='/settlement/bank-deposits/commands'){posted.push(JSON.parse(String(init?.body)));issued=true;return res({code:'ok',global:{state:'sent'}});}
  throw new Error(url);
 }));
 mount();
 fireEvent.click(await screen.findByText('Factura global mensual'));
 fireEvent.click(screen.getByText('Consultar el mes'));
 expect(await screen.findByText(/S00021 · MOSTRADOR/)).toBeTruthy();
 fireEvent.click(screen.getByText('Emitir factura global'));
 expect(await screen.findByText(/UUID ABC-123/)).toBeTruthy();
 expect(posted[0]).toMatchObject({action:'global_invoice',period,expectedScope:scope});
});

it('records a PPD payment against invoices of one customer',async()=>{
 const posted:Record<string,unknown>[]=[];
 const open=[{id:70,name:'INV/2026/00070',partner:'MARIA CATALINA',partnerId:10,date:'2026-11-02',total:5036.5,residual:5036.5},
  {id:71,name:'INV/2026/00071',partner:'OTRO RIF',partnerId:11,date:'2026-11-03',total:100,residual:100}];
 vi.stubGlobal('fetch',vi.fn(async(url:string,init?:RequestInit)=>{
  if(url==='/settlement/bank-deposits/workspace')return res(workspace({openInvoices:open}));
  if(url==='/portal/session')return res(session);
  if(url==='/settlement/bank-deposits/commands'){posted.push(JSON.parse(String(init?.body)));return res({code:'ok',deposit:{cfdiError:null}});}
  throw new Error(url);
 }));
 mount();
 fireEvent.click(await screen.findByText(/Pagos de facturas PPD/));
 fireEvent.click(screen.getByLabelText('Pagar INV/2026/00070'));
 expect((screen.getByLabelText('Pagar INV/2026/00071') as HTMLInputElement).disabled).toBe(true);
 fill('2000');
 const button=screen.getByText('Registrar pago') as HTMLButtonElement;
 await waitFor(()=>expect(button.disabled).toBe(false));
 fireEvent.click(button);
 expect(await screen.findByText(/complemento de pago enviado/)).toBeTruthy();
 expect(posted[0]).toMatchObject({action:'receive_payment',invoiceIds:[70],amountCents:200000,journalId:54});
});

it('parses amounts typed by the clerk',()=>{
 expect([toCents('$1,250.50'),toCents('125'),toCents('0'),toCents('1.234'),toCents('abc')]).toEqual([125050,12500,null,null,null]);
});

it('shows credit invoices collected on route and returns one with a reason',async()=>{
 const posted:Record<string,unknown>[]=[];let returned=false;
 const route={id:'31',invoiceId:77,invoiceName:'FV/2026/00077',customerName:'REFACCIONARIA EL VOLANTE',sellerName:'Luis',amountCents:50000,method:'cash',reference:'',date:'2026-12-01 18:00:00',proofAvailable:false,state:'pending',operationId:'x',reason:''};
 const invoice={id:77,name:'FV/2026/00077',partner:'REFACCIONARIA EL VOLANTE',partnerId:9,date:'2026-11-20',total:500,residual:500};
 vi.stubGlobal('fetch',vi.fn(async(url:string,init?:RequestInit)=>{
  if(url==='/settlement/bank-deposits/workspace')return res(workspace({pending:[],openInvoices:[invoice],creditCollections:returned?[]:[route]}));
  if(url==='/portal/session')return res(session);
  if(url==='/settlement/bank-deposits/commands'){posted.push(JSON.parse(String(init?.body)));returned=true;return res({code:'ok',creditCollection:{...route,state:'returned'}});}
  throw new Error(url);
 }));
 mount();
 fireEvent.click(await screen.findByRole('tab',{name:/Pagos de facturas PPD/}));
 expect(screen.getByRole('region',{name:'Cobros de crédito en ruta'}).textContent).toContain('REFACCIONARIA EL VOLANTE');
 expect(screen.getByText(/cobrada en ruta por Luis/)).toBeTruthy();
 fireEvent.click(screen.getByRole('button',{name:'Devolver'}));
 const confirm=screen.getByRole('button',{name:'Confirmar devolución'}) as HTMLButtonElement;
 expect(confirm.disabled).toBe(true);
 fireEvent.change(screen.getByLabelText('Motivo de la devolución'),{target:{value:'No llegó el dinero'}});
 fireEvent.click(confirm);
 expect(await screen.findByText('Cobro de crédito devuelto al vendedor.')).toBeTruthy();
 expect(posted[0]).toMatchObject({action:'return_credit_collection',collectionId:'31',reason:'No llegó el dinero',expectedScope:scope});
});

it('older servers without route credit collections still load',async()=>{
 vi.stubGlobal('fetch',vi.fn(async()=>res(workspace())));
 mount();
 fireEvent.click(await screen.findByRole('tab',{name:/Pagos de facturas PPD/}));
 expect(screen.queryByRole('region',{name:'Cobros de crédito en ruta'})).toBeNull();
});
