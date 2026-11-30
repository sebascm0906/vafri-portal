import React from 'react';
import {afterEach,beforeEach,expect,it,vi} from 'vitest';
import {cleanup,fireEvent,render,screen,within} from '@testing-library/react';
import {PortalScopeContext} from '@/auth/PortalGuard';
import {portalNavigation} from '@/ui/navigation';
import {WarehouseMovements} from './WarehouseMovements';
import {params} from './contract';

const scope={companyId:'1',identityId:'3',accessId:'management:all'};
const row={id:'10',date:'2026-11-23 16:00',type:'customer',typeLabel:'Entrega a cliente',direction:'out',productId:'1',sku:'FRT-0057',name:'[FRT-0057] Balata',uom:'Unidades',quantity:3,unitCost:10,value:30,recorded:false,
 from:'Mini almacén CENTRO',to:'Refaccionaria El Volante',reference:'WH/OUT/00001',folio:'',routeId:'1',route:'CENTRO',seller:'Luis Ramírez',partner:'Refaccionaria El Volante',actor:'',reason:''};
const adjustment={...row,id:'11',type:'adjustment',typeLabel:'Ajuste autorizado',from:'Bodega B1 · Bodega Central',to:'Ajuste de inventario',reference:'Ajuste desde Bodegas físicas',actor:'Marta Salgado',reason:'Conteo físico'};
const base={scope,role:'management',companyName:'VAFRI',canRecord:false,recordWarehouses:[],currency:'MXN',filters:{start:'2026-11-01',end:'2026-11-30',place:'',type:'',routeId:'',q:'',folio:''},
 places:[{id:'bodega:1',kind:'bodega',label:'Bodega B1 · Bodega Central'},{id:'mini:1',kind:'mini',label:'Mini almacén CENTRO'}],types:[{id:'customer',label:'Entrega a cliente'},{id:'adjustment',label:'Ajuste autorizado'}],routes:[{id:'1',code:'CENTRO'}],
 totals:{byType:[{type:'customer',label:'Entrega a cliente',count:1,in:0,out:3,transfer:0,valueIn:0,valueOut:30,valueTransfer:0},{type:'adjustment',label:'Ajuste autorizado',count:1,in:0,out:3,transfer:0,valueIn:0,valueOut:30,valueTransfer:0}],in:0,out:6,transfer:0,count:2,valueIn:0,valueOut:60,valueTransfer:0},rows:[row,adjustment],offset:0,nextOffset:null};
const ok=(data:unknown)=>({ok:true,status:200,json:async()=>data});
const view=(value=scope)=><PortalScopeContext.Provider value={value}><WarehouseMovements/></PortalScopeContext.Provider>;
beforeEach(()=>{vi.stubGlobal('localStorage',{getItem:()=>null,setItem:()=>{},removeItem:()=>{}});});
afterEach(()=>{cleanup();vi.unstubAllGlobals();vi.restoreAllMocks();});

it('is in the Gerencia and Subgerencia menus only',()=>{
 for(const [role,href] of [['management','/gerencia/movimientos'],['submanagement','/subgerencia/movimientos']] as const)
  expect(portalNavigation(role,{catalog:false}).flatMap(g=>g.items).find(i=>i.id==='movements')?.href).toBe(href);
 for(const role of ['accounting','attention','seller','warehouse_view'] as const)
  expect(portalNavigation(role,{catalog:false}).flatMap(g=>g.items).some(i=>i.id==='movements')).toBe(false);
});
it('shows totals, rows with who authorized, and sends only the filled filters',async()=>{
 const fetcher=vi.fn().mockResolvedValue(ok(base));vi.stubGlobal('fetch',fetcher);
 render(view());
 await screen.findByLabelText('Totales del periodo');
 expect(fetcher.mock.calls[0][0]).toMatch(/^\/portal\/warehouse-movements\?start=\d{4}-\d{2}-01&end=\d{4}-\d{2}-\d{2}$/);
 expect(fetcher.mock.calls[0][1]).toMatchObject({credentials:'same-origin',cache:'no-store'});
 const table=screen.getByRole('region',{name:'Movimientos'});
 expect(within(table).getByText(/Autorizó: Marta Salgado/)).toBeTruthy();
 expect(within(table).getByText('Motivo: Conteo físico')).toBeTruthy();
 expect(within(table).getAllByText('23/11/2026 16:00').length).toBe(2);
 fireEvent.change(screen.getByLabelText('Tipo'),{target:{value:'adjustment'}});
 fireEvent.change(screen.getByLabelText('Folio SOL'),{target:{value:'SOL-00012'}});
 fireEvent.click(screen.getByRole('button',{name:'Consultar'}));
 await screen.findByLabelText('Totales del periodo');
 expect(fetcher.mock.calls[1][0]).toContain('type=adjustment&folio=SOL-00012');
});
it('never shows an answer for another company or access',async()=>{
 vi.stubGlobal('fetch',vi.fn().mockResolvedValue(ok({...base,scope:{...scope,companyId:'2'}})));
 render(view());
 await screen.findByRole('alert');
 expect(screen.queryByText('Refaccionaria El Volante')).toBeNull();
});
it('explains server codes and has no automatic refresh',async()=>{
 vi.useFakeTimers({shouldAdvanceTime:true});
 const fetcher=vi.fn().mockResolvedValue({ok:false,status:422,json:async()=>({code:'too_many_rows'})});vi.stubGlobal('fetch',fetcher);
 render(view());
 expect((await screen.findByRole('alert')).textContent).toMatch(/Acorta el periodo/);
 await vi.advanceTimersByTimeAsync(120000);
 expect(fetcher).toHaveBeenCalledTimes(1);
 vi.useRealTimers();
});
it('builds query strings without empty filters',()=>{
 expect(params({start:'2026-11-01',end:'2026-11-30',place:'',type:'',routeId:'',q:' rotor ',folio:''},{format:'csv'})).toBe('start=2026-11-01&end=2026-11-30&q=rotor&format=csv');
});

it('discards a CSV response after company changes',async()=>{
 let finish:(v:unknown)=>void=()=>{};const delayed=new Promise(resolve=>{finish=resolve;});
 vi.stubGlobal('fetch',vi.fn().mockResolvedValueOnce(ok(base)).mockReturnValueOnce(delayed).mockResolvedValue(ok({...base,scope:{...scope,companyId:'2'},companyName:'Company Two'})));
 const create=vi.fn(()=> 'blob:synthetic');vi.stubGlobal('URL',{createObjectURL:create,revokeObjectURL:vi.fn()});
 vi.spyOn(HTMLAnchorElement.prototype,'click').mockImplementation(()=>{});
 const ui=render(view());await screen.findByLabelText('Totales del periodo');
 fireEvent.click(screen.getByRole('button',{name:'Descargar Excel (CSV)'}));ui.rerender(view({...scope,companyId:'2'}));
 await screen.findByText(/Almacén · Company Two/);
 finish({ok:true,status:200,blob:async()=>new Blob(['old private csv']),headers:new Headers({'Content-Type':'text/csv'})});
 await new Promise(resolve=>setTimeout(resolve,20));expect(create).not.toHaveBeenCalled();
});
it('clears displayed rows when pagination reports expired session',async()=>{
 vi.stubGlobal('fetch',vi.fn().mockResolvedValueOnce(ok({...base,nextOffset:2})).mockResolvedValue({ok:false,status:401,json:async()=>({code:'unauthenticated'})}));
 render(view());await screen.findByLabelText('Totales del periodo');fireEvent.click(screen.getByRole('button',{name:/Ver más/}));
 await screen.findByRole('alert');expect(screen.queryByLabelText('Totales del periodo')).toBeNull();
});

it('offers entry and adjustment only when the workspace grants capability',async()=>{
 vi.stubGlobal('fetch',vi.fn().mockResolvedValue(ok({...base,canRecord:true,recordWarehouses:[{id:'1',label:'Bodega Central'}]})));
 render(view());await screen.findByRole('button',{name:'Registrar entrada'});expect(screen.getByRole('button',{name:'Registrar ajuste'})).toBeTruthy();
});
it('shows authoritative movement costs and values without recomputing them',async()=>{
 vi.stubGlobal('fetch',vi.fn().mockResolvedValue(ok(base)));render(view());await screen.findByLabelText('Totales del periodo');
 const table=screen.getByRole('region',{name:'Movimientos'});
 expect(within(table).getByRole('columnheader',{name:'Costo unitario'})).toBeTruthy();
 expect(within(table).getAllByText('$30.00')).toHaveLength(2);
});
