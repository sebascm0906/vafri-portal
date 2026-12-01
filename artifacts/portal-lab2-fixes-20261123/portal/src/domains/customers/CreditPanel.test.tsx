import React from 'react';
import {act,cleanup,fireEvent,render,screen} from '@testing-library/react';
import {afterEach,expect,it,vi} from 'vitest';
import {CreditPanel} from './CreditPanel';
import {parseCredit} from './customerCredit';

vi.mock('@/auth/portal-api',()=>({PortalApi:class{async restore(){return{identityId:'e',csrfToken:'csrf',activeAccess:{id:'s',companyId:'2',role:'management'}};}}}));
const scope={identityId:'e',accessId:'s',companyId:'2'};
const buckets=(a='100.00',b='0.00',c='0.00',d='0.00')=>[
 {key:'0_30',label:'0–30 días',amount:a,count:a==='0.00'?0:1},{key:'31_60',label:'31–60 días',amount:b,count:b==='0.00'?0:1},
 {key:'61_89',label:'61–89 días',amount:c,count:c==='0.00'?0:1},{key:'90_plus',label:'90 días o más',amount:d,count:d==='0.00'?0:1}];
function credit(extra:Record<string,unknown>={}){
 return {contract:'customer-credit/1',scope,customerId:'7',canEdit:true,revision:'rev-1',company:{id:'2',name:'MEF'},
  mode:'cash',creditLimit:null,available:null,balance:'100.00',
  term:{kind:'traffic_light',blockDays:90,discountDays:60,label:'Semáforo: verde 0–30, amarillo 31–60, rojo 61–89; 90 días o más bloquea la venta.'},
  aging:{basis:'invoice_issue_date',oldestDays:10,state:'green',accountState:'10 días desde emisión',missingIssueDate:false,buckets:buckets()},
  sales:{cashAllowed:true,cashReason:'authorized',creditAllowed:false,creditReason:'authorization_required',discountsAllowed:true},...extra};
}
const ok=(data:unknown,status=200)=>({ok:status<300,status,json:async()=>data});
afterEach(()=>{cleanup();vi.unstubAllGlobals();});

it('muestra contado, saldo y antigüedad de la empresa activa',async()=>{
 vi.stubGlobal('fetch',vi.fn(async()=>ok(credit())));
 render(<CreditPanel scope={scope} customerId="7" onSaved={()=>{}}/>);
 expect((await screen.findByRole('note')).textContent).toContain('Contado autorizado');
 expect(screen.getByText('Solo contado')).toBeTruthy();
 expect(screen.getByText('Verde · 0–30 días',{exact:false})).toBeTruthy();
 expect(screen.getByRole('table').textContent).toContain('90 días o más');
 expect(screen.getByText(/todavía vende solo de contado/)).toBeTruthy();
});

it('muestra venta bloqueada a 90+ días',async()=>{
 vi.stubGlobal('fetch',vi.fn(async()=>ok(credit({aging:{basis:'invoice_issue_date',oldestDays:95,state:'red',accountState:'95 días desde emisión',missingIssueDate:false,buckets:buckets('0.00','0.00','0.00','500.00')},
  sales:{cashAllowed:false,cashReason:'overdue_balance',creditAllowed:false,creditReason:'overdue_balance',discountsAllowed:false}}))));
 render(<CreditPanel scope={scope} customerId="7" onSaved={()=>{}}/>);
 expect((await screen.findByRole('note')).textContent).toContain('Venta bloqueada');
});

it('se oculta para roles sin acceso (403)',async()=>{
 vi.stubGlobal('fetch',vi.fn(async()=>ok({code:'forbidden'},403)));
 const {container}=render(<CreditPanel scope={scope} customerId="7" onSaved={()=>{}}/>);
 await act(async()=>{await Promise.resolve();});
 expect(container.textContent).toBe('');
});

it('autoriza crédito con límite y motivo, con encabezados de alcance y reintento del mismo cambio',async()=>{
 let posted='';let attempts=0;const saved=vi.fn();
 vi.stubGlobal('fetch',vi.fn(async(_url:string,init?:RequestInit)=>{
  if(init?.method==='POST'){attempts++;if(attempts===1){posted=String(init.body);throw new Error('network');}
   expect(init.body).toBe(posted);
   expect(init.headers).toMatchObject({'X-Vafri-CSRF':'csrf','X-Vafri-Identity':'e','X-Vafri-Access':'s','X-Vafri-Company':'2'});
   const after=credit({mode:'credit',creditLimit:'15000.00',available:'14900.00',revision:'rev-2'});
   return ok({change:{group:'credit'},credit:after});}
  return ok(credit());}));
 render(<CreditPanel scope={scope} customerId="7" onSaved={saved}/>);
 fireEvent.click(await screen.findByRole('button',{name:'Autorizar crédito'}));
 fireEvent.change(screen.getByLabelText('Condición de venta'),{target:{value:'credit'}});
 fireEvent.change(screen.getByLabelText('Límite de crédito (MXN)'),{target:{value:'15,000'}});
 expect(screen.getByText(/mayor a cero/)).toBeTruthy();
 fireEvent.change(screen.getByLabelText('Límite de crédito (MXN)'),{target:{value:'15000'}});
 expect((screen.getByRole('button',{name:'Guardar crédito'}) as HTMLButtonElement).disabled).toBe(true);
 fireEvent.change(screen.getByLabelText('Motivo del cambio'),{target:{value:'Buen historial'}});
 await act(async()=>{fireEvent.click(screen.getByRole('button',{name:'Guardar crédito'}));});
 expect(await screen.findByRole('alert')).toBeTruthy();
 expect(JSON.parse(posted)).toMatchObject({expectedRevision:'rev-1',creditEnabled:true,creditLimit:'15000',reason:'Buen historial'});
 await act(async()=>{fireEvent.click(screen.getByRole('button',{name:'Reintentar mismo cambio'}));});
 expect(saved).toHaveBeenCalledWith('Crédito autorizado.');
});

it('rechaza respuestas de otra empresa o incoherentes',()=>{
 expect(()=>parseCredit(credit({company:{id:'9',name:'Otra'}}),scope,'7')).toThrow();
 expect(()=>parseCredit(credit({mode:'credit',creditLimit:null}),scope,'7')).toThrow();
 expect(()=>parseCredit(credit({scope:{...scope,accessId:'x'}}),scope,'7')).toThrow();
 expect(parseCredit(credit(),scope,'7').mode).toBe('cash');
});

it('con venta a crédito activa muestra ventas sin facturar y el aviso del portal',async()=>{
 vi.stubGlobal('fetch',vi.fn(async()=>ok(credit({mode:'credit',creditLimit:'15000.00',available:'9000.00',pendingCreditOrders:'950.50'}))));
 render(<CreditPanel scope={scope} customerId="7" onSaved={()=>{}}/>);
 expect(await screen.findByText('Ventas a crédito sin facturar')).toBeTruthy();
 expect(screen.getByText('$950.50')).toBeTruthy();
 expect(screen.getByText(/ya puede vender a crédito desde el portal/)).toBeTruthy();
});

it('avisa cuando el crédito se captura en una empresa que no factura la venta a crédito',async()=>{
 vi.stubGlobal('fetch',vi.fn(async()=>ok(credit({salesCompany:{id:'5',name:'Fricciones Valladolid'},pendingCreditOrders:'0.00'}))));
 render(<CreditPanel scope={scope} customerId="7" onSaved={()=>{}}/>);
 expect((await screen.findByText(/Este crédito no se usa en ruta/)).parentElement!.textContent).toContain('Fricciones Valladolid');
});
