import {it,expect} from 'vitest';
import {parseInbox} from './inbox';
const value={version:1,identityId:5,companyId:2,portalAccessId:'grant:7',canPrepare:false,nextCursor:null,items:[{requestId:'10000000-0000-4000-8000-000000000001',assignmentId:9,routeName:'Ruta',sellerName:'Vendedor',state:'received',createdAt:'2026-11-12',lines:[{productId:1,productName:'Pasta',quantity:3,companyId:2,physicalWarehouseId:1,physicalWarehouseName:'Bodega 1',warehouseId:4,uomId:1,uomName:'pieza'}]}]};
const expected={identityId:'5',companyId:'2',accessId:'grant:7'};
it('validates every row and rejects another access or company',()=>{expect(parseInbox(value,expected).items).toHaveLength(1);expect(()=>parseInbox({...value,portalAccessId:'grant:8'},expected)).toThrow();const bad=structuredClone(value);bad.items[0].lines[0].companyId=3;expect(()=>parseInbox(bad,expected)).toThrow();});
it('rejects preparation claims and nonfinite quantities',()=>{expect(()=>parseInbox({...value,canPrepare:true},expected)).toThrow();const bad=structuredClone(value);bad.items[0].lines[0].quantity=NaN;expect(()=>parseInbox(bad,expected)).toThrow();});
