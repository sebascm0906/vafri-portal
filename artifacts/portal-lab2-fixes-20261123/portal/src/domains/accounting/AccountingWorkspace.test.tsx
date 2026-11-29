import React from 'react';
import {afterEach,expect,it,vi} from 'vitest';
import {act,cleanup,fireEvent,render,screen} from '@testing-library/react';
// Sections are chosen from the shared portal menu (#hash links).
const go=(id:string)=>act(()=>{window.history.replaceState(null,'','/contabilidad#'+id);window.dispatchEvent(new HashChangeEvent('hashchange'));});
import {AccountingWorkspace} from './AccountingWorkspace';
vi.mock('../settlement/SettlementWorkspace',()=>({SettlementWorkspace:()=>null}));
vi.mock('../weeklyClose/WeeklyCloseWorkspace',()=>({WeeklyCloseWorkspace:()=>null}));
vi.mock('../routeRif/RifCatalog',()=>({RifCatalog:()=>null}));
vi.mock('../weeklyInvoicing/CompanyBillingInventory',()=>({CompanyBillingInventory:()=> <input aria-label="Pending invoice" defaultValue=""/>}));
it('keeps invoice work mounted when moving between accounting sections',()=>{render(<AccountingWorkspace/>);go('invoices');const input=screen.getByLabelText('Pending invoice');fireEvent.change(input,{target:{value:'pending'}});go('collections');go('invoices');expect((screen.getByLabelText('Pending invoice') as HTMLInputElement).value).toBe('pending');});

afterEach(cleanup);
vi.mock('../invoiceDiscount/InvoiceDiscountWorkspace',()=>({InvoiceDiscountWorkspace:()=> <input aria-label="Pending discount" defaultValue=""/>}));
it('keeps discount work mounted across sections',()=>{render(<AccountingWorkspace/>);go('discount');fireEvent.change(screen.getByLabelText('Pending discount'),{target:{value:'35'}});go('collections');go('discount');expect((screen.getByLabelText('Pending discount') as HTMLInputElement).value).toBe('35');});
