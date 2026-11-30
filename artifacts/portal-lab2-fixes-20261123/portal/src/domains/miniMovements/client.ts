import {parseMovements,type MovementScope,type MovementType} from './contract';
export type MovementFilters={routeId?:string;locationId?:string;type?:MovementType|'all';from?:string;to?:string;cursor?:string};
export class MovementError extends Error{constructor(public status:number,public code:string){super(code);}}
export async function fetchMovements(scope:MovementScope,filters:MovementFilters,signal?:AbortSignal){
 const expected={...scope};const query=new URLSearchParams({limit:'50'});
 for(const key of ['routeId','locationId','type','from','to','cursor'] as const){const v=filters[key];if(v)query.set(key,v);}
 const timeout=AbortSignal.timeout(30000);
 const r=await fetch('/portal/route-movements?'+query,{method:'GET',credentials:'same-origin',cache:'no-store',signal:signal?AbortSignal.any([signal,timeout]):timeout});
 if(!r.ok){const b=await r.json().catch(()=>null);throw new MovementError(r.status,typeof b?.code==='string'?b.code:'history_unavailable');}
 return parseMovements(await r.json(),expected);
}
