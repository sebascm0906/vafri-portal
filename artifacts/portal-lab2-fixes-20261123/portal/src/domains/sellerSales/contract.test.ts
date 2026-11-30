import backendFixture from './__fixtures__/backend-workspace.json';
import {knownRejection,matchesPending} from './pending';
import {expect,it} from 'vitest';
import successFixture from './__fixtures__/backend-success.json';
import rejectedFixture from './__fixtures__/backend-rejected.json';
import {parseSales,parseWorkspace,priceReady,allowedDiscount} from './contract';
const scope={identityId:'syn',accessId:'seller:syn',companyId:'1'};
const product=()=>({id:'opaque-1',sku:'SYN-1',name:'Producto sintético',loaded:9,available:7,uom:{id:'1',name:'Pieza',rounding:1,step:1},sellable:true,blockedReason:null});
const fixture=()=>({...scope,companyName:'Sintética',sellerName:'Sintético',contract:'seller-mini/2',catalogRevision:'a'.repeat(64),state:'ready',load:null,products:[product()],customers:[],sales:[]});
it('retains offer identity and validates versioned inventory metadata without a unique load',()=>{
 const result=parseWorkspace(fixture(),scope);expect(result.products[0]).toMatchObject(product());expect(result.catalogRevision).toBe('a'.repeat(64));expect(result.load).toBeNull();
});
it('rejects unknown versions, missing revisions, foreign scopes and duplicate offers',()=>{
 for(const patch of [{contract:'seller-mini/3'},{catalogRevision:''},{accessId:'foreign'},{products:[product(),product()]}])expect(()=>parseWorkspace({...fixture(),...patch},scope)).toThrow();
});
it('rejects malformed quantities and unsupported UoM instead of rounding sale stock',()=>{
 for(const patch of [{available:-1},{available:1.5},{available:NaN},{uom:{id:'1',name:'Pieza',step:0.5,rounding:0.5}},{sellable:false,blockedReason:null}])expect(()=>parseWorkspace({...fixture(),products:[{...product(),...patch}]},scope)).toThrow();
});
it('never invents a floor or discount for a versioned offer',()=>{
 for(const minimumGross of ['', '0','-1','NaN','101'])expect(priceReady({productId:'x',unitPrice:100,minimumGross,maxDiscount:19},true)).toBe(false);
 expect(priceReady({productId:'x',unitPrice:100,minimumGross:'90'},true)).toBe(false);
 expect(allowedDiscount({productId:'x',unitPrice:100,minimumGross:'95',maxDiscount:19},true)).toBe(5);
 expect(allowedDiscount({productId:'x',unitPrice:100,minimumGross:'95',maxDiscount:2},true)).toBe(2);
});
it('preserves distinct child orders and their original settlement payloads',()=>{
 const sale=(id:string)=>({id,name:`S${id}`,customer:'Sintético',total:100,state:'sale',createdAt:'2026-11-29 00:00:00',lines:[]});
 expect(parseWorkspace({...fixture(),sales:[sale('1'),sale('2')]},scope).sales.map(s=>s.id)).toEqual(['1','2']);
});

it('conserva precisión real de UoM sin permitir ventas fraccionales',()=>{
 const body=fixture();body.products[0].uom.rounding=0.01;
 expect(parseWorkspace(body,scope).products[0].uom).toMatchObject({rounding:0.01,step:1});
 body.products[0].uom.rounding=2;body.products[0].sellable=false;
 const blocked={...body,products:[{...body.products[0],blockedReason:'uom_unsupported'}]};
 expect(parseWorkspace(blocked,scope).products[0].sellable).toBe(false);
});

it('acepta el workspace exportado del backend aislado sin modificar sus datos',()=>{
 const parsed=parseWorkspace(backendFixture,{identityId:backendFixture.identityId,accessId:backendFixture.accessId,companyId:backendFixture.companyId});
 expect(parsed.products.map(p=>p.available)).toEqual([3,7]);expect(parsed.customers[0].prices.every(p=>priceReady(p,true))).toBe(true);
});

it('sólo descarta rechazos deterministas correlacionados y conserva errores de autenticación/conflicto',()=>{
 const payload=JSON.stringify({catalogRevision:'a'.repeat(64),operationId:'operation'});
 expect(knownRejection({code:'stock_insufficient',status:'requires_review',operationId:'operation'},payload)).toBe(true);
 for(const result of [{code:'stock_insufficient',operationId:'operation'}, {code:'stock_insufficient',status:'requires_review',operationId:'other'}, {code:'forbidden',status:'rejected',operationId:'operation'}, {code:'idempotency_conflict',status:'requires_review',operationId:'operation'}])expect(knownRejection(result,payload)).toBe(false);
 expect(matchesPending(payload,{operationId:'other'})).toBe(false);
});

it('contrasta éxito y rechazo HTTP reales del backend y conserva operación individual para cobro',()=>{
 const success=successFixture.body.result;const rejected=rejectedFixture.body.result;
 expect(successFixture.status).toBe(200);expect(success.code).toBe('ok');
 expect(matchesPending(JSON.stringify({catalogRevision:'revision',operationId:success.operationId}),success)).toBe(true);
 const sales=parseSales(successFixture.body.sales);expect(sales).toHaveLength(success.orderIds.length);
 expect(sales[0].id).toBe(success.orderIds[0]);expect(sales[0].settlement?.operationId).toBe(successFixture.body.sales[0].operationId);
 expect(rejectedFixture.status).toBe(200);expect(knownRejection(rejected,JSON.stringify({catalogRevision:'revision',operationId:rejected.operationId}))).toBe(true);
 expect(knownRejection(rejected,JSON.stringify({catalogRevision:'revision',operationId:success.operationId}))).toBe(false);
});

it('retains explicit pricing activation without inferring it for legacy workspaces',()=>{
 expect(parseWorkspace(fixture(),scope).pricingContract).toBeUndefined();
 for(const pricingRequired of [true,false])expect(parseWorkspace({...fixture(),pricingContract:'seller-invoice-price/2',pricingRequired},scope)).toMatchObject({pricingContract:'seller-invoice-price/2',pricingRequired});
});
it('rejects partial, unknown or non-mini pricing activation',()=>{
 for(const patch of [{pricingContract:'seller-invoice-price/2'},{pricingRequired:true},{pricingContract:'seller-invoice-price/3',pricingRequired:true},{pricingContract:'seller-invoice-price/2',pricingRequired:'true'},{pricingContract:'seller-invoice-price/2',pricingRequired:true,contract:undefined},{pricingContract:'seller-invoice-price/2',pricingRequired:true,catalogRevision:undefined}])expect(()=>parseWorkspace({...fixture(),...patch},scope)).toThrow();
});
