import {settlementStep} from '../sellerSales/settlement';
import type {Customer,Workspace} from '../sellerSales/contract';

/** «Inicio» of the «Vendedor» access (owner 2026-11-28). Everything comes from the seller workspace
 * the screen already reads; nothing here changes data. */
export type LoadChip={tone:'ok'|'wait'|'none';label:string};
export type HomeSummary={chip:LoadChip;today:{count:number;cents:number};collect:{count:number;cents:number};
 pieces:{available:number;total:number};agenda:Customer[];agendaTotal:number};

const cents=(v:number)=>Math.round(v*100);
export const localDay=(d=new Date())=>`${d.getFullYear()}-${String(d.getMonth()+1).padStart(2,'0')}-${String(d.getDate()).padStart(2,'0')}`;

export function loadChip(w:Workspace|null):LoadChip{
 if(!w||w.state==='no_load')return {tone:'none',label:'Sin carga'};
 if(w.state==='not_departed')return {tone:'wait',label:'En preparación'};
 if(w.state==='multiple_loads')return {tone:'wait',label:'Revisar con Almacén'};
 return {tone:'ok',label:'Lista para vender'};
}

export function homeSummary(w:Workspace,today=localDay()):HomeSummary{
 const live=w.sales.filter(s=>s.state!=='cancel');
 const sold=live.filter(s=>{const d=new Date(s.createdAt);return Number.isNaN(d.getTime())?s.createdAt.slice(0,10)===today:localDay(d)===today;});
 const collect=live.filter(s=>settlementStep(s)==='collect');
 const scheduled=w.customers.filter(c=>c.scheduledDate===today).sort((a,b)=>(a.sequence??9999)-(b.sequence??9999)||a.name.localeCompare(b.name));
 return {chip:loadChip(w),
  today:{count:sold.length,cents:sold.reduce((t,s)=>t+cents(s.total),0)},
  collect:{count:collect.length,cents:collect.reduce((t,s)=>t+(s.settlement?.totalCents??cents(s.total)),0)},
  pieces:{available:w.products.reduce((t,p)=>t+p.available,0),total:w.products.reduce((t,p)=>t+p.loaded,0)},
  agenda:scheduled.slice(0,5),agendaTotal:scheduled.length};
}
