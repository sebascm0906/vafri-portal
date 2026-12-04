export type StockFilters={q:string;categoryId:string;brand:string;availability:string};
export const emptyFilters:StockFilters={q:'',categoryId:'',brand:'',availability:'all'};
export function stockQuery(warehouse:string|null,offset:number,filters:StockFilters){const p=new URLSearchParams();if(warehouse){p.set('warehouseId',warehouse);p.set('offset',String(offset));}for(const [key,value] of Object.entries(filters))if(value&&value!=='all')p.set(key,value);return p.size?`?${p}`:'';}
export function validateCount(value:string,reserved:number,rounding:number,reason:string){const n=Number(value);return !!value.trim()&&Number.isFinite(n)&&Number.isInteger(n)&&n>=0&&n>=reserved&&rounding>0&&Math.abs(n/rounding-Math.round(n/rounding))<1e-7&&!!reason.trim()&&reason.trim().length<=1000;}
