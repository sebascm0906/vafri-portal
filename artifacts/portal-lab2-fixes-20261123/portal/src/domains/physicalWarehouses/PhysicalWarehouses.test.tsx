import React from 'react';
import {afterEach,expect,it,vi} from 'vitest';
import {act,cleanup,fireEvent,render,screen,waitFor} from '@testing-library/react';
import {PortalScopeContext} from '@/auth/PortalGuard';
import {portalRoles,parsePortalSession} from '@/auth/portal-api';
import {PhysicalWarehouses} from './PhysicalWarehouses';
const scope={companyId:'2',identityId:'e',accessId:'s'};
const warehouse={id:'1',code:'B1',name:'Bodega 1',primaryUse:'Internacional',configured:true};
const base={companyId:'2',companyName:'MEF prueba',portalIdentityId:'e',portalAccessId:'s',warehouses:[warehouse,{...warehouse,id:'2',code:'B2',name:'Bodega 2',configured:false}],selectedWarehouseId:null,rows:[],nextOffset:null};
const row={productId:'1',sku:'SKU-1',name:'[SKU-1] Pasta',uom:'Piezas',location:'B1/Stock',quantity:5,reserved:2,available:3};
const response=(data:unknown)=>({ok:true,json:async()=>data});
function view(value=scope){return <PortalScopeContext.Provider value={value}><PhysicalWarehouses/></PortalScopeContext.Provider>;}
afterEach(()=>{cleanup();vi.unstubAllGlobals();});
it('registers consultation role for the common access selector',()=>{
 expect(portalRoles).toHaveProperty('warehouse_view',{label:'Consulta de bodegas',href:'/bodegas'});
 const access={id:'s',role:'warehouse_view',companyId:'2',companyName:'MEF',label:'Consulta',href:'/bodegas',available:true};
 expect(parsePortalSession({identityId:'e',name:'Persona',identityKind:'employee',expiresAt:'2099-01-01',csrfToken:'t',accesses:[access],activeAccess:access}).activeAccess).toEqual(access);
});
it('distinguishes pending links from configured empty inventory',async()=>{
 vi.stubGlobal('fetch',vi.fn().mockResolvedValueOnce(response(base)).mockResolvedValueOnce(response({...base,selectedWarehouseId:'1'})));
 render(view());
 await screen.findByText('Pendiente de configuración');
 expect(screen.queryByText('Sin existencias en esta bodega para la empresa seleccionada.')).toBeNull();
 fireEvent.click(screen.getByRole('button',{name:'Consultar Bodega 1'}));
 await screen.findByText(/^Sin existencias disponibles en esta bodega para la empresa seleccionada\. Para ver productos en cero/);
 expect(screen.queryByRole('button',{name:'Consultar Bodega 2'})).toBeNull();
});
it('uses private GET and paginates without presenting partial totals',async()=>{
 const fetcher=vi.fn().mockResolvedValueOnce(response(base)).mockResolvedValueOnce(response({...base,selectedWarehouseId:'1',rows:[row],nextOffset:50})).mockResolvedValueOnce(response({...base,selectedWarehouseId:'1',rows:[{...row,sku:'SKU-2',name:'[SKU-2] Pasta 2'}]}));vi.stubGlobal('fetch',fetcher);
 render(view());await screen.findByText('Bodega 1');fireEvent.click(screen.getByRole('button',{name:'Consultar Bodega 1'}));
 await screen.findByText('Pasta');expect(screen.queryByText('SKU-1')).toBeNull();expect(screen.queryByText(/\[SKU-1\]/)).toBeNull();fireEvent.click(screen.getByRole('button',{name:'Siguiente página'}));await screen.findByText('Pasta 2');
 expect(screen.queryByText('Pasta')).toBeNull();
 expect(fetcher.mock.calls[2][0]).toBe('/portal/physical-warehouses?warehouseId=1&offset=50&availability=positive');
 expect(fetcher.mock.calls[2][1]).toMatchObject({credentials:'same-origin',cache:'no-store'});
 expect(screen.queryByText(/total de existencias/i)).toBeNull();
});
it('clears detail on forbidden response and permits retry',async()=>{
 vi.stubGlobal('fetch',vi.fn().mockResolvedValueOnce(response(base)).mockResolvedValueOnce({ok:false}).mockResolvedValueOnce(response({...base,selectedWarehouseId:'1',rows:[row]})));
 render(view());await screen.findByText('Bodega 1');fireEvent.click(screen.getByRole('button',{name:'Consultar Bodega 1'}));
 await screen.findByRole('alert');expect(screen.queryByText('Bodega 1')).toBeNull();fireEvent.click(screen.getByRole('button',{name:'Reintentar'}));await screen.findByText('Pasta');
});
it.each(['companyId','portalIdentityId','portalAccessId'])('rejects a mismatched %s',async key=>{
 vi.stubGlobal('fetch',vi.fn().mockResolvedValue(response({...base,[key]:'other'})));render(view());await screen.findByRole('alert');expect(screen.queryByText('Bodega 1')).toBeNull();
});
it('discards an in-flight response after scope changes',async()=>{
 let resolve!:(value:unknown)=>void;
 vi.stubGlobal('fetch',vi.fn().mockReturnValueOnce(new Promise(r=>{resolve=r;})).mockResolvedValueOnce(response({...base,companyId:'3',companyName:'Otra empresa',warehouses:[]})));
 const rendered=render(view());rendered.rerender(view({...scope,companyId:'3'}));await screen.findByText('Otra empresa');resolve(response(base));await waitFor(()=>expect(screen.queryByText('Bodega 1')).toBeNull());
});
it('applies filters at the server and returns to first page',async()=>{
 const facets={categories:[{id:'4',name:'Remaches'}],brands:['HEREMEX']};
 const fetcher=vi.fn(async(url:string)=>{const u=new URL(url,'http://test');return response({...base,filters:facets,selectedWarehouseId:u.searchParams.get('warehouseId'),rows:u.searchParams.has('warehouseId')?[row]:[],nextOffset:u.searchParams.get('offset')==='0'&&!u.searchParams.has('q')?50:null});});vi.stubGlobal('fetch',fetcher);render(view());fireEvent.click(await screen.findByText('Consultar Bodega 1'));await screen.findByText('Pasta');fireEvent.click(screen.getByText('Siguiente página'));await waitFor(()=>expect(fetcher).toHaveBeenLastCalledWith('/portal/physical-warehouses?warehouseId=1&offset=50&availability=positive',expect.anything()));await screen.findByText('Pasta');fireEvent.change(screen.getByLabelText('Buscar producto'),{target:{value:'FMSI'}});fireEvent.change(screen.getByLabelText('Marca'),{target:{value:'HEREMEX'}});fireEvent.click(screen.getByText('Aplicar filtros'));await waitFor(()=>expect(fetcher).toHaveBeenLastCalledWith('/portal/physical-warehouses?warehouseId=1&offset=0&q=FMSI&brand=HEREMEX&availability=positive',expect.anything()));expect(screen.queryByText('Ajustar')).toBeNull();
});

it('al cambiar de pestaña o regresar no oculta ni vacía la tabla y actualiza en segundo plano',async()=>{
 let quantity=5;
 const fetcher=vi.fn(async(url:string)=>response(url.includes('warehouseId')?{...base,selectedWarehouseId:'1',rows:[{...row,quantity,available:quantity-2}]}:base));vi.stubGlobal('fetch',fetcher);
 render(view());await screen.findByText('Bodega 1');fireEvent.click(screen.getByRole('button',{name:'Consultar Bodega 1'}));
 await screen.findByText('Pasta');
 Object.defineProperty(document,'hidden',{configurable:true,get:()=>true});
 act(()=>{document.dispatchEvent(new Event('visibilitychange'));});
 expect(screen.getByText('Pasta')).toBeTruthy();
 quantity=9;
 Object.defineProperty(document,'hidden',{configurable:true,get:()=>false});
 act(()=>{document.dispatchEvent(new Event('visibilitychange'));});
 expect(screen.getByText('Pasta')).toBeTruthy();
 expect(screen.queryByText('Consultando Odoo…')).toBeNull();
 await waitFor(()=>expect(screen.getByText('9')).toBeTruthy());
 expect(screen.getByText('Pasta')).toBeTruthy();
});

it.each([
 {vafri:['B1'], fv:[], initial:'Bodega 1', company:'1', warehouseId:'11'},
 {vafri:[], fv:['B2'], initial:'Bodega 2', company:'3', warehouseId:'22'},
 {vafri:['B1','B2'], fv:['B1','B2'], initial:null, company:'3', warehouseId:'22'},
])('opens canonical operational inventory for $initial',async ({vafri,fv,initial,company,warehouseId})=>{
 const companies=[{id:'3',name:'Fricciones Valladolid'},{id:'1',name:'Vafri'},{id:'2',name:'MEF'}];
 const operationalScope={...scope,companyId:'3',accessId:'warehouses:all',companies};
 const b2={...warehouse,id:'22',code:'B2',name:'Bodega 2',primaryUse:'Nacional'};
 const b1={...warehouse,id:'11'};
 const fetcher=vi.fn(async(url:string,options:RequestInit)=>{
  const companyId=(options.headers as Record<string,string>)['X-Vafri-Company'];
  const selectedWarehouseId=new URL(url,'http://test').searchParams.get('warehouseId');
  const granted=companyId==='1'?vafri:fv;
  return response({...base,companyId,companyName:companies.find(c=>c.id===companyId)?.name,
   portalAccessId:operationalScope.accessId,warehouses:[b1,b2].filter(w=>granted.includes(w.code)),
   selectedWarehouseId,rows:selectedWarehouseId?[row]:[]});
 });
 vi.stubGlobal('fetch',fetcher);
 render(<PortalScopeContext.Provider value={operationalScope}><PhysicalWarehouses operational/></PortalScopeContext.Provider>);
 if(initial){
  await screen.findByRole('heading',{level:1,name:initial});
  expect(screen.queryByRole('button',{name:/Consultar Bodega/})).toBeNull();
 }else{
  expect(await screen.findByRole('button',{name:'Consultar Bodega 1'})).toBeTruthy();
  fireEvent.click(screen.getByRole('button',{name:'Consultar Bodega 2'}));
 }
 await screen.findByText('Pasta');
 expect(screen.queryByRole('tablist',{name:'Empresa'})).toBeNull();
 expect(fetcher.mock.calls.map(([url,opts])=>[url,(opts.headers as Record<string,string>)['X-Vafri-Company']])).toEqual([
  ['/portal/physical-warehouses','3'],['/portal/physical-warehouses','1'],
  ['/portal/physical-warehouses?warehouseId='+warehouseId+'&offset=0&availability=positive',company],
 ]);
});

it('abre con «Con disponible» y sólo muestra productos en cero al pedirlos',async()=>{
 const zero={...row,productId:'2',sku:'SKU-0',name:'[SKU-0] Sin piezas',quantity:0,reserved:0,available:0};
 const fetcher=vi.fn(async(url:string)=>{const u=new URL(url,'http://test');const mode=u.searchParams.get('availability')??'all';
  const rows=!u.searchParams.has('warehouseId')?[]:[row,zero].filter(r=>mode==='all'||mode==='positive'&&r.available>0||mode==='zero'&&r.available===0);
  return response({...base,selectedWarehouseId:u.searchParams.get('warehouseId'),rows});});
 vi.stubGlobal('fetch',fetcher);render(view());
 expect(await screen.findByText('Consultar Bodega 1')).toBeTruthy();
 expect(fetcher.mock.calls[0][0]).toBe('/portal/physical-warehouses');
 fireEvent.click(screen.getByText('Consultar Bodega 1'));await screen.findByText('Pasta');
 expect(fetcher).toHaveBeenLastCalledWith('/portal/physical-warehouses?warehouseId=1&offset=0&availability=positive',expect.anything());
 expect((screen.getByLabelText('Disponibilidad') as HTMLSelectElement).value).toBe('positive');
 expect(screen.queryByText('Sin piezas')).toBeNull();
 fireEvent.change(screen.getByLabelText('Disponibilidad'),{target:{value:'all'}});fireEvent.click(screen.getByText('Aplicar filtros'));
 await screen.findByText('Sin piezas');expect(screen.getByText('Pasta')).toBeTruthy();
 expect(fetcher).toHaveBeenLastCalledWith('/portal/physical-warehouses?warehouseId=1&offset=0',expect.anything());
 fireEvent.change(screen.getByLabelText('Disponibilidad'),{target:{value:'zero'}});fireEvent.click(screen.getByText('Aplicar filtros'));
 await waitFor(()=>expect(fetcher).toHaveBeenLastCalledWith('/portal/physical-warehouses?warehouseId=1&offset=0&availability=zero',expect.anything()));
 await screen.findByText('Sin piezas');expect(screen.queryByText('Pasta')).toBeNull();
});
it('con «Con disponible» y todo en cero explica cómo ver los productos en cero',async()=>{
 vi.stubGlobal('fetch',vi.fn(async(url:string)=>response({...base,selectedWarehouseId:url.includes('warehouseId')?'1':null,rows:[]})));
 render(view());fireEvent.click(await screen.findByText('Consultar Bodega 1'));
 await screen.findByText('Sin existencias disponibles en esta bodega para la empresa seleccionada. Para ver productos en cero elige «Sin disponible» o «Todas» en Disponibilidad.');
});
