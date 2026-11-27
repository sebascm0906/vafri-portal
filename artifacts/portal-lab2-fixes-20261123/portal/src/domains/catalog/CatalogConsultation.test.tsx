import React from 'react';
import {afterEach,expect,it,vi} from 'vitest';
import {cleanup,render,screen,waitFor,fireEvent} from '@testing-library/react';
import {PortalScopeContext} from '@/auth/PortalGuard';
import {CatalogConsultation} from './CatalogConsultation';
afterEach(()=>{cleanup();vi.unstubAllGlobals();});
const scope={companyId:'2',identityId:'e',accessId:'s'};
const data={schemaVersion:1,mode:'consultation_only',salesEnabled:false,scope:{accessId:'s',identityId:'e'},company:{id:'2',name:'MEF prueba'},priceList:{name:'Lista A',currency:'MXN',taxIncluded:true},customers:[{id:'1',name:'Cliente autorizado'}],products:[{id:'1',reference:'VC-0073631',name:'Pasta',variant:'VFC',price:73}]};
it('consulta Odoo con sesión y no ofrece acciones de venta',async()=>{
 const fetcher=vi.fn().mockResolvedValue({ok:true,json:async()=>data});vi.stubGlobal('fetch',fetcher);
 render(<PortalScopeContext.Provider value={scope}><CatalogConsultation/></PortalScopeContext.Provider>);
 await waitFor(()=>expect(screen.getByText('Pasta')).toBeTruthy());
 expect(fetcher.mock.calls[0][1]).toMatchObject({credentials:'same-origin',cache:'no-store',headers:{'X-Vafri-Catalog-Batches':'1'}});
 expect(screen.queryByText('Agregar al pedido')).toBeNull();
});
it('rechaza respuesta de otro acceso en la misma empresa',async()=>{
 vi.stubGlobal('fetch',vi.fn().mockResolvedValue({ok:true,json:async()=>({...data,scope:{accessId:'other',identityId:'e'}})}));
 render(<PortalScopeContext.Provider value={scope}><CatalogConsultation/></PortalScopeContext.Provider>);
 await waitFor(()=>expect(screen.getByRole('alert')).toBeTruthy());
 expect(screen.queryByText('Cliente autorizado')).toBeNull();
});

it('presenta el catálogo expandido de 923 productos',async()=>{
 const products=Array.from({length:923},(_,i)=>({...data.products[0],id:String(i),reference:'REF-'+i,name:'Producto '+i}));
 vi.stubGlobal('fetch',vi.fn().mockResolvedValue({ok:true,json:async()=>({...data,products})}));
 render(<PortalScopeContext.Provider value={scope}><CatalogConsultation/></PortalScopeContext.Provider>);
 await waitFor(()=>expect(screen.getByText('Producto 0')).toBeTruthy());
 expect(screen.queryByText('Producto 24')).toBeNull();
 fireEvent.click(screen.getByRole('button',{name:'Mostrar más'}));
 expect(screen.getByText('Producto 24')).toBeTruthy();
 fireEvent.change(screen.getByLabelText('Buscar producto'),{target:{value:'REF-922'}});
 expect(screen.getByText('Producto 922')).toBeTruthy();
});

it('conserva tres decimales para el precio unitario',async()=>{
 vi.stubGlobal('fetch',vi.fn().mockResolvedValue({ok:true,json:async()=>({...data,products:[{...data.products[0],price:0.092}]})}));
 render(<PortalScopeContext.Provider value={scope}><CatalogConsultation/></PortalScopeContext.Provider>);
 await waitFor(()=>expect(screen.getByText('$0.092 MXN')).toBeTruthy());
});

it('rechaza 1501 productos sin mostrar el catálogo',async()=>{
 const products=Array.from({length:1501},(_,i)=>({...data.products[0],id:String(i),reference:'REF-'+i,name:'Producto '+i}));
 vi.stubGlobal('fetch',vi.fn().mockResolvedValue({ok:true,json:async()=>({...data,products})}));
 render(<PortalScopeContext.Provider value={scope}><CatalogConsultation/></PortalScopeContext.Provider>);
 await waitFor(()=>expect(screen.getByRole('alert')).toBeTruthy());
 expect(screen.queryByText('Producto 0')).toBeNull();
});

it('busca por FMSI y muestra metadatos de pieza',async()=>{
 const metadata={originalKey:'00003',fmsi:'FMSI-003',brand:'HEREMEX',formula:'Remache',measure:'3-3',unit:'piece'};
 vi.stubGlobal('fetch',vi.fn().mockResolvedValue({ok:true,json:async()=>({...data,products:[{...data.products[0],metadata,price:0.092}]})}));
 render(<PortalScopeContext.Provider value={scope}><CatalogConsultation/></PortalScopeContext.Provider>);
 await waitFor(()=>expect(screen.getByText('Pasta')).toBeTruthy());
 fireEvent.change(screen.getByLabelText('Buscar producto'),{target:{value:'FMSI-003'}});
 expect(screen.getByText('Pasta')).toBeTruthy();
 expect(screen.getByText('00003',{exact:true})).toBeTruthy();
 expect(screen.getByText('FMSI-003',{exact:true})).toBeTruthy();
 expect(screen.getByText('Pieza',{exact:true})).toBeTruthy();
});
it('rechaza metadatos inválidos',async()=>{
 vi.stubGlobal('fetch',vi.fn().mockResolvedValue({ok:true,json:async()=>({...data,products:[{...data.products[0],metadata:{unit:'box'}}]})}));
 render(<PortalScopeContext.Provider value={scope}><CatalogConsultation/></PortalScopeContext.Provider>);
 await waitFor(()=>expect(screen.getByRole('alert')).toBeTruthy());
 expect(screen.queryByText('Pasta')).toBeNull();
});

it('combina línea, marca, fórmula y búsqueda y permite regresar',async()=>{
 const products=[['a','Pasta clutch','VC','VFC'],['b','Pasta clutch','VC','VFR'],['c','Pasta clutch','TL','VFC'],['d','Remache','HEREMEX','TROPICALIZADO']].map(([id,name,brand,formula])=>({id,reference:'KEY-'+id,name,variant:formula,price:10,metadata:{originalKey:'KEY-'+id,fmsi:id,brand,formula,measure:'1',unit:'piece'}}));
 vi.stubGlobal('fetch',vi.fn().mockResolvedValue({ok:true,json:async()=>({...data,products})}));
 render(<PortalScopeContext.Provider value={scope}><CatalogConsultation/></PortalScopeContext.Provider>);
 await waitFor(()=>expect(screen.getByText('KEY-a')).toBeTruthy());
 fireEvent.click(screen.getByRole('button',{name:/^Pastas/}));
 expect(screen.queryByText('KEY-d')).toBeNull();
 fireEvent.click(screen.getByRole('button',{name:'VC'}));
 expect(screen.queryByText('KEY-c')).toBeNull();
 fireEvent.click(screen.getByRole('button',{name:'VFC'}));
 expect(screen.queryByText('KEY-b')).toBeNull();
 fireEvent.change(screen.getByLabelText('Buscar producto'),{target:{value:'KEY-a'}});
 expect(screen.getByText('KEY-a')).toBeTruthy();
 fireEvent.click(screen.getByRole('button',{name:'Limpiar filtros'}));
 expect(screen.getByText('KEY-d')).toBeTruthy();
});


it('muestra juego de ocho con precio íntegro junto a piezas existentes',async()=>{
 const metadata={originalKey:'SYN-SET8',fmsi:'SYN-8',brand:'SYN',formula:'Prueba',measure:'8',unit:'set8'};
 const products=[{...data.products[0],metadata,price:635},{...data.products[0],id:'2',reference:'SYN-PIECE',metadata:{...metadata,unit:'piece'},price:0.092}];
 vi.stubGlobal('fetch',vi.fn().mockResolvedValue({ok:true,json:async()=>({...data,products})}));
 render(<PortalScopeContext.Provider value={scope}><CatalogConsultation/></PortalScopeContext.Provider>);
 expect(await screen.findByText('Juego de 8 piezas',{exact:true})).toBeTruthy();
 expect(screen.getByText('$635.00 MXN',{exact:true})).toBeTruthy();
 expect(screen.getByText('Pieza',{exact:true})).toBeTruthy();
 expect(screen.getByText('$0.092 MXN',{exact:true})).toBeTruthy();
 expect(screen.queryByText('$79.375 MXN')).toBeNull();
 expect(screen.queryByText('Agregar al pedido')).toBeNull();
});

it('muestra B y C calculados por Odoo sin convertirlos en descuentos',async()=>{
 const products=[{...data.products[0],price:100,listPrices:{version:1,A:100,B:110,C:121}}];
 vi.stubGlobal('fetch',vi.fn().mockResolvedValue({ok:true,json:async()=>({...data,products})}));
 render(<PortalScopeContext.Provider value={scope}><CatalogConsultation/></PortalScopeContext.Provider>);
 expect(await screen.findByText('Lista B · $110.00 MXN')).toBeTruthy();
 expect(screen.getByText('Lista C · $121.00 MXN')).toBeTruthy();
});

it('muestra sólo el nombre: sin referencia interna ni leyenda Única',async()=>{
 const products=[{...data.products[0],variant:'Única'},{...data.products[0],id:'2',reference:'CAT-VAFRI-6-FR-00831941',name:'Ford Topaz',variant:'Delantera'}];
 vi.stubGlobal('fetch',vi.fn().mockResolvedValue({ok:true,json:async()=>({...data,products})}));
 render(<PortalScopeContext.Provider value={scope}><CatalogConsultation/></PortalScopeContext.Provider>);
 expect(await screen.findByText('Pasta')).toBeTruthy();
 expect(screen.getByText('Ford Topaz')).toBeTruthy();
 expect(screen.queryByText('Única')).toBeNull();
 expect(screen.queryByText('VC-0073631')).toBeNull();
 expect(screen.queryByText('CAT-VAFRI-6-FR-00831941')).toBeNull();
 expect(screen.getByText('Delantera')).toBeTruthy();
});

it('muestra el error si una actualización en segundo plano falla antes de tener datos',async()=>{
 // First load never answers (slow Odoo); a visibility refresh replaces it and fails: the page must not stay blank.
 const fetcher=vi.fn().mockImplementationOnce(()=>new Promise(()=>{})).mockRejectedValueOnce(new Error('timeout'));
 vi.stubGlobal('fetch',fetcher);
 render(<PortalScopeContext.Provider value={scope}><CatalogConsultation/></PortalScopeContext.Provider>);
 document.dispatchEvent(new Event('visibilitychange'));
 await waitFor(()=>expect(screen.getByRole('alert')).toBeTruthy());
 expect(screen.getByRole('button',{name:'Reintentar'})).toBeTruthy();
});
