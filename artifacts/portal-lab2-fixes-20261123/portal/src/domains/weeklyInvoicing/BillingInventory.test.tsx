import React from 'react';
import {afterEach,expect,it,vi} from 'vitest';
import {cleanup,fireEvent,render,screen,waitFor} from '@testing-library/react';
import {PortalScopeContext} from '@/auth/PortalGuard';
import {BillingInventory} from './BillingInventory';

const scope={identityId:'i',accessId:'accounting:all',companyId:'1'};
const res=(v:unknown,status=200)=>({ok:status<400,status,json:async()=>v}) as Response;
const session={identityId:'i',name:'Ruth',identityKind:'employee',expiresAt:new Date(Date.now()+6e5).toISOString(),csrfToken:'csrf',accesses:[],activeAccess:null};
const line={key:'sol:7',order:'S00002',customer:'ALFREDO ROCHA',name:'1057AP · CHEVROLET FORD',unit:'Units',date:'2026-11-28',quantity:50,unitTotal:100.73};
afterEach(()=>{cleanup();vi.unstubAllGlobals();});
const mount=()=>render(<PortalScopeContext.Provider value={scope}><BillingInventory/></PortalScopeContext.Provider>);

it('lists what was delivered to a RIF and creates the draft with the chosen quantities',async()=>{
 const posted:unknown[]=[];let invoiced=false;
 vi.stubGlobal('fetch',vi.fn(async(url:string,init?:RequestInit)=>{
  if(url==='/billing-inventory/recipients')return res({scope,recipients:[{id:'rif:10',name:'MARIA CATALINA RODRIGUEZ ORTIZ',discountConfigured:true},{id:'fv',name:'Fricciones Valladolid',discountConfigured:true}]});
  if(url.startsWith('/billing-inventory/workspace'))return res({scope,receiverName:'MARIA CATALINA RODRIGUEZ ORTIZ',currency:'MXN',discount:'30',quoteToken:'t1',
   lines:invoiced?[]:[line],invoices:invoiced?[{id:44,label:'Borrador',state:'draft',amount:5036.5,date:'2026-11-28'}]:[]});
  if(url==='/portal/session')return res(session);
  if(url==='/billing-inventory/commands'){posted.push(JSON.parse(String(init?.body)));invoiced=true;return res({code:'ok',invoiceId:44,state:'draft',amount:5036.5});}
  throw new Error(url);
 }));
 mount();
 fireEvent.change(await screen.findByLabelText('Receptor'),{target:{value:'rif:10'}});
 fireEvent.click(screen.getByText('Consultar pendientes'));
 expect(await screen.findByText(/Pendiente: 50 Units/)).toBeTruthy();
 fireEvent.click(screen.getByText('Todo'));
 fireEvent.click(screen.getByText('Crear borrador de factura'));
 expect(await screen.findByText(/Borrador Odoo #44 creado/)).toBeTruthy();
 expect(posted[0]).toMatchObject({action:'create',receiverId:'rif:10',quoteToken:'t1',lines:[{key:'sol:7',quantity:50}],expectedScope:scope});
 await waitFor(()=>expect(screen.getByText('Cancelar borrador')).toBeTruthy());
});

it('explains that only Vafri issues these invoices',async()=>{
 vi.stubGlobal('fetch',vi.fn(async()=>res({code:'company_not_issuer'},403)));
 mount();
 expect((await screen.findByRole('alert')).textContent).toContain('elige la pestaña Vafri');
});

it('never sends more than what is pending',async()=>{
 vi.stubGlobal('fetch',vi.fn(async(url:string)=>url==='/billing-inventory/recipients'?res({scope,recipients:[{id:'fv',name:'Fricciones Valladolid',discountConfigured:true}]}):
  res({scope,receiverName:'Fricciones Valladolid',currency:'MXN',discount:'30',quoteToken:'t',lines:[line],invoices:[]})));
 mount();
 fireEvent.change(await screen.findByLabelText('Receptor'),{target:{value:'fv'}});
 fireEvent.click(screen.getByText('Consultar pendientes'));
 fireEvent.change(await screen.findByLabelText(/Cantidad a facturar/),{target:{value:'51'}});
 expect((screen.getByText('Crear borrador de factura') as HTMLButtonElement).disabled).toBe(true);
});
