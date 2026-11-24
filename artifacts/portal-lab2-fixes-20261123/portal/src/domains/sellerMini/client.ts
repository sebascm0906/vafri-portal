import {parseSellerMini} from './contract';
import {SellerMiniAccessError,type SellerMiniScope} from './session';
export async function loadSellerMini(scope:SellerMiniScope,after:number,q:string,signal:AbortSignal,routeId?:number){
 if(!Number.isFinite(scope.expiresAt)||scope.expiresAt<=Date.now())throw new SellerMiniAccessError();
 if(!Number.isSafeInteger(after)||after<0||after>9999999999||q.length>100)throw new Error('La búsqueda no es válida.');
 const params=new URLSearchParams({after:String(after),limit:'50',q});
 const response=await fetch(`/supply/mini-warehouse?${params}`,{method:'GET',credentials:'same-origin',cache:'no-store',signal,
  headers:{'X-Vafri-Identity':scope.identityId,'X-Vafri-Assignment':String(scope.assignmentId)}});
 if(response.status===401||response.status===403)throw new SellerMiniAccessError();
 if(!response.ok)throw new Error(response.status===404?'La consulta aún no está disponible.':response.status===422?'No se pudo realizar esa búsqueda.':'No fue posible consultar Odoo. Intenta nuevamente.');
 return parseSellerMini(await response.json(),scope,after,routeId);
}
