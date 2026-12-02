import React from 'react';
import {afterEach,expect,it,vi} from 'vitest';
import {cleanup,fireEvent,render,screen,within} from '@testing-library/react';
import {PortalScopeContext} from '@/auth/PortalGuard';
import {SettlementWorkspace} from './SettlementWorkspace';
vi.mock('next/navigation',()=>({useRouter:()=>({push:vi.fn()})}));
const scope={identityId:'1',accessId:'a',companyId:'2'};
const data={scope,role:'accounting',companyName:'MEF',collections:[{id:'c1',revision:1,saleOperationId:'s1',orderName:'S001',customerName:'Cliente de prueba',sellerName:'Vendedor de prueba',amountCents:12000,method:'cash',reference:'',state:'pending',delivered:false,proofAvailable:false,validationEvidence:'',reason:'',events:[]}],notes:[{id:'n1',orderName:'S001',customerName:'Cliente de prueba',totalCents:12000,appliedCents:2000,balanceCents:10000,deliveryState:'delivered'}]};
afterEach(()=>{cleanup();vi.unstubAllGlobals();});
it('abre el formulario desde el renglón sin enviar una operación y permite cancelarlo',async()=>{
 const fetcher=vi.fn(async()=>({ok:true,json:async()=>data}));vi.stubGlobal('fetch',fetcher);
 render(<PortalScopeContext.Provider value={scope}><SettlementWorkspace role="accounting" view="collections"/></PortalScopeContext.Provider>);
 const list=await screen.findByRole('list',{name:'Cobros registrados'});
 const validate=await within(list).findByRole('button',{name:'Validar cobro'});
 expect(screen.queryByLabelText('Motivo c1')).toBeNull();
 fireEvent.click(validate);
 expect(screen.getByLabelText('Motivo c1')).toBeTruthy();expect(screen.getByLabelText('Evidencia de validación c1')).toBeTruthy();
 expect(fetcher).toHaveBeenCalledTimes(1);
 fireEvent.click(screen.getByRole('button',{name:'Cancelar'}));expect(screen.queryByLabelText('Motivo c1')).toBeNull();
 fireEvent.click(within(list).getByRole('button',{name:'Devolver cobro'}));
 expect(screen.queryByLabelText('Evidencia de validación c1')).toBeNull();
 expect(screen.getByRole('button',{name:'Confirmar devolución'})).toBeTruthy();
});
it('muestra saldo y detalle de la nota sin conceder acciones contables a consulta',async()=>{
 vi.stubGlobal('fetch',vi.fn(async()=>({ok:true,json:async()=>({...data,role:'management'})})));
 render(<PortalScopeContext.Provider value={scope}><SettlementWorkspace role="management" view="notes"/></PortalScopeContext.Provider>);
 const list=await screen.findByRole('list',{name:'Notas comerciales'});
 await within(list).findByText('$100.00');
 fireEvent.click(within(list).getByRole('button',{name:'Ver detalle'}));
 expect(within(list).getAllByText('Entregado').length).toBeGreaterThan(0);
 expect(screen.queryByRole('button',{name:'Validar cobro'})).toBeNull();
});
it('una venta a crédito no tumba Cobros: la nota va a factura con saldo 0 (bug 02/12)',async()=>{
 // Odoo vafri_credit_sale: {totalCents:325280,appliedCents:0,balanceCents:0,paymentMode:'credit',creditCents:325280}.
 const credit={id:'n2',orderName:'S010',customerName:'Cliente a crédito',totalCents:325280,appliedCents:0,balanceCents:0,deliveryState:'delivered_on_credit',paymentMode:'credit',creditCents:325280};
 vi.stubGlobal('fetch',vi.fn(async()=>({ok:true,json:async()=>({...data,notes:[...data.notes,credit]})})));
 render(<PortalScopeContext.Provider value={scope}><SettlementWorkspace role="accounting" view="notes"/></PortalScopeContext.Provider>);
 const list=await screen.findByRole('list',{name:'Notas comerciales'});
 await within(list).findByText('A crédito (factura)');
 expect(within(list).getByText('Entregado · venta a crédito')).toBeTruthy();
 expect(screen.queryByRole('alert')).toBeNull();
});
it('rechaza importes incoherentes aunque digan crédito',async()=>{
 const bad={id:'n3',orderName:'S011',customerName:'X',totalCents:1000,appliedCents:0,balanceCents:0,deliveryState:'delivered',paymentMode:'credit',creditCents:900};
 vi.stubGlobal('fetch',vi.fn(async()=>({ok:true,json:async()=>({...data,notes:[bad]})})));
 render(<PortalScopeContext.Provider value={scope}><SettlementWorkspace role="accounting" view="notes"/></PortalScopeContext.Provider>);
 expect((await screen.findByRole('alert')).textContent).toContain('No se pudo validar la empresa o los importes');
});
