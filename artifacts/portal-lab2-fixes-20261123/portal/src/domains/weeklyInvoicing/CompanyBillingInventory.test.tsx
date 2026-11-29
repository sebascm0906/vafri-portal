import React from 'react';
import {afterEach,expect,it,vi} from 'vitest';
import {cleanup,render,screen} from '@testing-library/react';
import {PortalScopeContext} from '@/auth/PortalGuard';
import {CompanyBillingInventory,parseCompanyDrafts} from './CompanyBillingInventory';
import {portalNavigation} from '@/ui/navigation';
vi.mock('next/navigation',()=>({useRouter:()=>({push:vi.fn()})}));
const scope={identityId:'i',accessId:'a',companyId:'2'};
const data={scope,companyName:'MEF',issuerRole:'mef',invoices:[{id:1,label:'Borrador',customer:'Cliente MEF',origin:'S001',amount:100,currency:'MXN',state:'draft',date:null}],total:1,truncated:false};
afterEach(()=>{cleanup();vi.unstubAllGlobals();});
it('rechaza borradores de otra empresa',()=>{expect(()=>parseCompanyDrafts({...data,scope:{...scope,companyId:'3'}},scope)).toThrow();});
it('consulta MEF sin usar los endpoints exclusivos de Vafri',async()=>{
 const fetcher=vi.fn(async(_url:string)=>({ok:true,json:async()=>data}));vi.stubGlobal('fetch',fetcher);
 render(<PortalScopeContext.Provider value={scope}><CompanyBillingInventory/></PortalScopeContext.Provider>);
 expect(await screen.findByText('Cliente MEF')).toBeTruthy();
 expect(screen.queryByRole('button',{name:'Preparar facturación a receptores'})).toBeNull();
 expect(fetcher).toHaveBeenCalledTimes(1);expect(fetcher.mock.calls[0][0]).toBe('/billing-inventory/drafts');
});
it('consolida el menú de Facturación en inventario',()=>{
 const items=portalNavigation('accounting',{catalog:false}).flatMap(g=>g.items);
 expect(items.find(i=>i.id==='billing-inventory')?.label).toBe('Inventario de facturación');
 expect(items.some(i=>['weekly-invoicing','invoices'].includes(i.id))).toBe(false);
});
