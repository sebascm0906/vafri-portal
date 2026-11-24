import React from 'react';
import {it,expect,vi,afterEach} from 'vitest';
import {render,screen,cleanup,fireEvent} from '@testing-library/react';
import {InboxRows} from './WarehouseInbox';
afterEach(()=>{cleanup();vi.unstubAllGlobals();});
it('shows scoped rows without preparation and removes them after access rejection',async()=>{
 let rejected=false;vi.stubGlobal('fetch',vi.fn(async()=>({ok:!rejected,json:async()=>({version:1,identityId:5,companyId:2,portalAccessId:'grant:7',canPrepare:false,nextCursor:null,items:[{requestId:'folio',assignmentId:1,routeName:'Ruta prueba',sellerName:'Vendedor prueba',createdAt:'2026-11-12',state:'received',lines:[{productId:9,productName:'Remache prueba',quantity:12,companyId:2,physicalWarehouseId:1,physicalWarehouseName:'Bodega prueba',warehouseId:1,uomId:1,uomName:'pieza'}]}]})})));
 render(<InboxRows scope={{identityId:'5',companyId:'2',accessId:'grant:7'}} companyName="MEF"/>);
 await screen.findByText('Remache prueba');expect(screen.queryByRole('button',{name:/preparar/i})).toBeNull();
 rejected=true;fireEvent.click(screen.getByText('Actualizar bandeja'));await screen.findByRole('alert');expect(screen.queryByText('Remache prueba')).toBeNull();
});
