import {describeRejection} from './quickCapture';
import {assertScope,ReservationAccessError,type ReservationScope} from './contract';
export class ReservationRequestError extends Error {
 constructor(public code:string,public uncertain:boolean,public detail?:unknown){
  const named=describeRejection(detail);
  super(named?`Odoo no la aceptó. ${named}`:messages[code]??'No se confirmó el resultado. Conserva el mismo folio y vuelve a consultar.');
 }
}
const messages:Record<string,string>={
 stock_insufficient:'No hay existencias suficientes para reservar todas las cantidades. No se aplicó la operación.',
 stale_revision:'La solicitud cambió. Consulta la versión vigente y revísala antes de continuar.',
 invalid_state:'El estado actual ya no permite esta operación. Actualiza la consulta.',
 idempotency_conflict:'Este folio ya corresponde a otra operación. Revisa el intento conservado.',
 uom_conflict:'Revisa la unidad y las cantidades de los productos.',
 draft_configuration_required:'Falta configuración para confirmar el movimiento. Almacén debe revisarla.',
 parcel_not_configured:'La paquetería no está configurada en esa bodega. Almacén debe darla de alta; nada quedó reservado.',
 product_not_enabled:'Uno de los productos no está dado de alta para solicitudes. Avisa a Almacén; nada quedó reservado.',
 minimum_configuration_invalid:'Un producto no tiene precio mínimo dado de alta y la carga no puede salir. Quítalo o pide que lo den de alta; no se movió nada.',
 exceeds_available:'Una cantidad a surtir es mayor que lo disponible en la bodega. Actualiza y revisa los productos marcados.',
 invalid_request:'Revisa los datos de la solicitud.',unsupported_version:'Este acceso requiere una versión compatible del portal.',
};
/** Almacén's confirmations of long requests took 24 s in Odoo (SOL-00015, 155 lines, 08/12). */
export const WAREHOUSE_ACTION_TIMEOUT_MS=60000;
export async function reservationRequest(scope:ReservationScope,path:string,body?:Record<string,unknown>,signal?:AbortSignal,timeoutMs=20000):Promise<unknown>{
 assertScope(scope);
 const [endpoint,query]=path.split('?');
 const allowed=scope.role==='seller'?['workspace','products','customers','requests','cancel']:['warehouse/workspace','warehouse/products','warehouse/requests','warehouse/summary','warehouse/start','warehouse/draft','warehouse/confirm','warehouse/finish'];
 if(!allowed.includes(endpoint)||path.split('?').length>2||query?.includes('#')||query?.includes('\\'))throw Error('Ruta de solicitud inválida.');
 const headers:Record<string,string>={'X-Vafri-Capability':'supply-reservations/2','X-Vafri-Identity':String(scope.identityId)};
 if(scope.role==='seller')headers['X-Vafri-Assignment']=String(scope.assignmentId);
 else{headers['X-Vafri-Company']=String(scope.companyId);headers['X-Vafri-Access']=scope.accessId;}
 if(body){headers['X-Vafri-CSRF']=scope.csrfToken;headers['Content-Type']='application/json';}
 const controller=new AbortController();
 const abort=()=>controller.abort();if(signal?.aborted)abort();else signal?.addEventListener('abort',abort,{once:true});
 const timeout=setTimeout(abort,timeoutMs);
 try{
 let response:Response;
 try{response=await fetch(`/supply/v2/${path}`,{method:body?'POST':'GET',credentials:'same-origin',cache:'no-store',headers,signal:controller.signal,...(body?{body:JSON.stringify(body)}:{})});}
 catch{throw new ReservationRequestError('network',true);}
 if(response.status===401||response.status===403)throw new ReservationAccessError();
 const value=await response.json().catch(()=>{throw new ReservationRequestError('invalid_response',true);});
 if(!response.ok){
  const code=value&&typeof value==='object'&&typeof value.code==='string'?value.code:'service_unavailable';
  const definite=(response.status===422&&['invalid_request','unsupported_version'].includes(code))||(response.status===409&&['stock_insufficient','idempotency_conflict','stale_revision','invalid_state','uom_conflict','draft_configuration_required','parcel_not_configured','product_not_enabled','exceeds_available','minimum_configuration_invalid'].includes(code));
  throw new ReservationRequestError(code,!definite,value&&typeof value==='object'?(value as {detail?:unknown}).detail:undefined);
 }
 return value;
 }finally{clearTimeout(timeout);signal?.removeEventListener('abort',abort);}
}

/** Folio PDF (owner 2026-11-28): the seller's never names a company; Almacén's shows its warehouses. */
export async function downloadRequestPdf(scope:ReservationScope,requestId:string,folio:string):Promise<void>{
 assertScope(scope);
 const headers:Record<string,string>={'X-Vafri-Capability':'supply-reservations/2','X-Vafri-Identity':String(scope.identityId)};
 if(scope.role!=='seller'){headers['X-Vafri-Company']=String(scope.companyId);headers['X-Vafri-Access']=scope.accessId;}
 const path=`/supply/v2/${scope.role==='seller'?'':'warehouse/'}requests/${encodeURIComponent(requestId)}/pdf`;
 const response=await fetch(path,{credentials:'same-origin',cache:'no-store',headers});
 if(response.status===401||response.status===403)throw new ReservationAccessError();
 if(!response.ok||!(response.headers.get('Content-Type')||'').includes('pdf'))throw new Error('No se pudo generar el PDF. Intenta de nuevo.');
 const url=URL.createObjectURL(await response.blob());
 const a=document.createElement('a');a.href=url;a.download=`${folio}.pdf`;document.body.appendChild(a);a.click();a.remove();
 setTimeout(()=>URL.revokeObjectURL(url),10000);
}
