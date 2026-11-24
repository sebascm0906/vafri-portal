import {parsePreparationStatus,formatSupplyQuantity} from './preparation-status';
import {test,expect} from 'vitest';
import {createRequire} from 'node:module';
const require=createRequire(import.meta.url);
const fixtures=['pending','partial','complete_no_shortfall','complete_with_shortfall','complete_zero','complete_multicompany','fractional'];
const read=(name:string)=>require(`./fixtures/preparation/${name}.json`);
const scope=(v:any)=>({identityId:v.identityId,assignmentId:v.assignmentId,companyIds:[...new Set<number>(v.items.flatMap((i:any)=>i.slices.map((s:any)=>s.companyId)))],routeName:'Prueba'});
test.each(fixtures)('accepts unchanged real Odoo fixture %s',name=>{const v=read(name);expect(parsePreparationStatus(v,scope(v))).toEqual(v);});
test('fractional subtraction is exact in validation but readable on display',()=>{
 const v=read('fractional'),r=parsePreparationStatus(v,scope(v));const l=r.items[1].slices[0].lines[0];
 expect(l.missing).toBe(1.2-1);expect(formatSupplyQuantity(l.missing!)).toBe('0.2');
 const bad=JSON.parse(JSON.stringify(v));bad.items[1].slices[0].lines[0].missing=0.2;expect(()=>parsePreparationStatus(bad,scope(v))).toThrow();
});
test('pending null differs from terminal zero and nullable link is allowed',()=>{
 const v=JSON.parse(JSON.stringify(read('pending')));v.items[0].slices[0].linkId=null;expect(parsePreparationStatus(v,scope(v)).items[0].terminal).toBe(false);
 v.items[0].slices[0].lines[0].prepared=0;expect(()=>parsePreparationStatus(v,scope(v))).toThrow();
});
test.each(['scope','company','duplicate','state','quantity','reason','load','date','calendarDate'])('fails closed for %s',kind=>{
 const v=JSON.parse(JSON.stringify(read('complete_with_shortfall'))),s=scope(v),item=v.items[0],slice=item.slices[0],line=slice.lines[0];
 if(kind==='scope')v.identityId++;
 if(kind==='company')slice.companyId=999999;
 if(kind==='duplicate')item.slices.push(slice);
 if(kind==='state')item.state='partial';
 if(kind==='quantity')line.prepared=NaN;
 if(kind==='reason')line.reason=' ';
 if(kind==='load')slice.loadId=null;
 if(kind==='date')slice.preparedAt='not-a-date';
 if(kind==='calendarDate')slice.preparedAt='2026-02-31T00:00:00Z';
 expect(()=>parsePreparationStatus(v,s)).toThrow();
});
test('terminal slice requires its original warehouse link',()=>{
 const v=JSON.parse(JSON.stringify(read('complete_with_shortfall')));v.items[0].slices[0].linkId=null;
 expect(()=>parsePreparationStatus(v,scope(v))).toThrow('tracking_invalid');
});
test('one product cannot be counted in two slices of the same request',()=>{
 const v=JSON.parse(JSON.stringify(read('complete_with_shortfall'))),slice=JSON.parse(JSON.stringify(v.items[0].slices[0]));
 slice.warehouseId+=100;slice.physicalWarehouseId+=100;v.items[0].slices.push(slice);
 expect(()=>parsePreparationStatus(v,scope(v))).toThrow('tracking_invalid');
});
