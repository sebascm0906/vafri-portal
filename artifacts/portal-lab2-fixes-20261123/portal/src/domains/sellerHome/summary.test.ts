import {describe,expect,it} from 'vitest';
import {homeSummary,loadChip} from './summary';
import type {Workspace} from '../sellerSales/contract';
const customer=(id:string,date:string|null,sequence:number|null)=>({id,name:'Cliente '+id,address:'Calle',scheduledDate:date,sequence,kind:'',priceList:'',accountState:'',agingState:'',cashAllowed:true,cashReason:'',discountsAllowed:true,prices:[],invoiceDefault:false});
const sale=(id:string,createdAt:string,total:number,collected:boolean,state='sale')=>({id,name:id,customer:'x',total,state,createdAt,lines:[],document:null,
 settlement:{operationId:id,totalCents:Math.round(total*100),delivered:true,returnedCollections:0,collection:collected?{state:'pending' as const,method:'cash' as const,operationId:'c'}:null}});
const w:Workspace={state:'ready',companyName:'Vafri',sellerName:'Néstor',load:{id:'29',routeKey:'MORELIA',routeDate:'2026-11-30',state:'departed'},
 customers:[customer('b','2026-11-30',2),customer('a','2026-11-30',1),customer('c','2026-12-01',1),...['d','e','f','g'].map((x,i)=>customer(x,'2026-11-30',3+i))],
 products:[{id:'1',sku:'A',name:'A',loaded:50,available:20},{id:'2',sku:'B',name:'B',loaded:10,available:10}],
 sales:[sale('s1','2026-11-30T16:00:00',143.9,false),sale('s2','2026-11-30T17:00:00',100,true),sale('s3','2026-11-29T17:00:00',50,false),sale('s4','2026-11-30T18:00:00',999,false,'cancel')]};
describe('Inicio summary',()=>{
 it('counts today\'s sales, what is left to collect, pieces and today\'s agenda in route order',()=>{
  const s=homeSummary(w,'2026-11-30');
  expect(s.today).toEqual({count:2,cents:24390});
  expect(s.collect).toEqual({count:2,cents:19390});
  expect(s.pieces).toEqual({available:30,total:60});
  expect(s.agenda.map(c=>c.id)).toEqual(['a','b','d','e','f']);expect(s.agendaTotal).toBe(6);
 });
 it('labels the load state',()=>{
  expect(loadChip({...w,state:'not_departed'}).label).toBe('En preparación');
  expect(loadChip({...w,state:'no_load'}).label).toBe('Sin carga');
  expect(loadChip(w).label).toBe('Lista para vender');
 });
});
