import {assertScope,ReservationAccessError,type ReservationScope} from './contract';
export class ReservationRequestError extends Error {
 constructor(public code:string,public uncertain:boolean){super(messages[code]??'No se confirmó el resultado. Conserva el mismo folio y vuelve a consultar.');}
}
const messages:Record<string,string>={
 stock_insufficient:'No hay existencias suficientes para reservar todas las cantidades. No se aplicó la operación.',
 stale_revision:'La solicitud cambió. Consulta la versión vigente y revísala antes de continuar.',
 invalid_state:'El estado actual ya no permite esta operación. Actualiza la consulta.',
 idempotency_conflict:'Este folio ya corresponde a otra operación. Revisa el intento conservado.',
 uom_conflict:'Revisa la unidad y las cantidades de los productos.',
 draft_configuration_required:'Falta configuración para confirmar el movimiento. Almacén debe revisarla.',
 invalid_request:'Revisa los datos de la solicitud.',unsupported_version:'Este acceso requiere una versión compatible del portal.',
};
export async function reservationRequest(scope:ReservationScope,path:string,body?:Record<string,unknown>,signal?:AbortSignal):Promise<unknown>{
 assertScope(scope);
 const [endpoint,query]=path.split('?');
 const allowed=scope.role==='seller'?['workspace','products','customers','requests','cancel']:['warehouse/workspace','warehouse/products','warehouse/requests','warehouse/start','warehouse/draft','warehouse/confirm'];
 if(!allowed.includes(endpoint)||path.split('?').length>2||query?.includes('#')||query?.includes('\\'))throw Error('Ruta de solicitud inválida.');
 const headers:Record<string,string>={'X-Vafri-Capability':'supply-reservations/2','X-Vafri-Identity':String(scope.identityId)};
 if(scope.role==='seller')headers['X-Vafri-Assignment']=String(scope.assignmentId);
 else{headers['X-Vafri-Company']=String(scope.companyId);headers['X-Vafri-Access']=scope.accessId;}
 if(body){headers['X-Vafri-CSRF']=scope.csrfToken;headers['Content-Type']='application/json';}
 const controller=new AbortController();
 const abort=()=>controller.abort();if(signal?.aborted)abort();else signal?.addEventListener('abort',abort,{once:true});
 const timeout=setTimeout(abort,20000);
 try{
 let response:Response;
 try{response=await fetch(`/supply/v2/${path}`,{method:body?'POST':'GET',credentials:'same-origin',cache:'no-store',headers,signal:controller.signal,...(body?{body:JSON.stringify(body)}:{})});}
 catch{throw new ReservationRequestError('network',true);}
 if(response.status===401||response.status===403)throw new ReservationAccessError();
 const value=await response.json().catch(()=>{throw new ReservationRequestError('invalid_response',true);});
 if(!response.ok){
  const code=value&&typeof value==='object'&&typeof value.code==='string'?value.code:'service_unavailable';
  const definite=(response.status===422&&['invalid_request','unsupported_version'].includes(code))||(response.status===409&&['stock_insufficient','idempotency_conflict','stale_revision','invalid_state','uom_conflict','draft_configuration_required'].includes(code));
  throw new ReservationRequestError(code,!definite);
 }
 return value;
 }finally{clearTimeout(timeout);signal?.removeEventListener('abort',abort);}
}
