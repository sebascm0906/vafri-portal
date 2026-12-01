import type {PortalScope} from '@/auth/portal-api';
import {PortalApi} from '@/auth/portal-api';
import {parseSales,type Sale} from './contract';

/** Collection / delivery state the server reports for one sale (vafri_seller_web_sale 19.0.1.1.0). */
export type SaleSettlement={operationId:string;totalCents:number;delivered:boolean;returnedCollections:number;
 collection:{state:'pending'|'validated'|'applied';method:'cash'|'transfer';operationId:string}|null};
export type SettlementStep='collect'|'deliver'|'done';

const bad=()=>new Error('Respuesta de ventas no válida.');
const obj=(v:unknown):Record<string,unknown>=>{if(!v||typeof v!=='object'||Array.isArray(v))throw bad();return v as Record<string,unknown>;};
/** Older servers omit these fields: the sale then shows without collection actions. */
export function parseSettlement(raw:unknown):SaleSettlement|null{
 const s=obj(raw);if(s.operationId===undefined)return null;
 if(typeof s.operationId!=='string'||typeof s.totalCents!=='number'||!Number.isInteger(s.totalCents)||typeof s.delivered!=='boolean')throw bad();
 let collection:SaleSettlement['collection']=null;
 if(s.collection!==null&&s.collection!==undefined){const c=obj(s.collection);
  if(!['pending','validated','applied'].includes(String(c.state))||!['cash','transfer'].includes(String(c.method))||typeof c.operationId!=='string')throw bad();
  collection={state:c.state as 'pending',method:c.method as 'cash',operationId:c.operationId};}
 return {operationId:s.operationId,totalCents:s.totalCents,delivered:s.delivered,returnedCollections:typeof s.returnedCollections==='number'?s.returnedCollections:0,collection};
}
export function settlementStep(sale:Sale):SettlementStep|null{
 const st=sale.settlement;if(!st||sale.state==='cancel')return null;
 // Credit (owner 2026-12-01): signed delivery, nothing collected at settlement.
 if(sale.paymentMode==='credit')return st.delivered?'done':'deliver';
 if(st.delivered)return st.collection?'done':'collect';
 return st.collection?'deliver':'collect';
}
export const COLLECTION_LABEL:Record<string,string>={pending:'pendiente de validar por Facturación',validated:'validado por Facturación',applied:'aplicado por Facturación'};
export const SETTLEMENT_ERRORS:Record<string,string>={
 version_conflict:'El importe de la venta cambió. Actualiza la pantalla antes de cobrar.',
 invalid_transition:'Esta venta ya tiene un cobro o una entrega registrados. Actualiza la pantalla.',
 dependency_pending:'Primero registra el cobro completo de esta venta.',
 stock_insufficient:'La mercancía apartada para esta venta ya no está completa en la carga. Avisa a Almacén.',
 weekly_close_conflict:'La semana de esta carga ya está en cierre; ya no se pueden registrar cobros ni entregas.',
 requires_review:'La semana de esta carga ya está en cierre; ya no se pueden registrar cobros ni entregas.',
 scope_mismatch:'La venta no corresponde a tu carga o ruta. Actualiza la pantalla.',
 forbidden:'Esta venta no se puede cobrar desde aquí (sólo ventas de contado de tu carga).',
 dependency_pending_credit:'Esta venta a crédito ya no está pendiente de entrega. Actualiza la pantalla.',
 idempotency_conflict:'Este registro ya se envió con otros datos. Actualiza la pantalla.',
 invalid_request:'Odoo no aceptó los datos o la firma. Revisa la firma y vuelve a intentar.',
 assignment_required:'No tienes una carga vigente en esta empresa.',
};

export type Signature={signerName:string;imageData:string};
export type CollectionInput={method:'cash'|'transfer';reference:string;proof:{mimeType:'image/png'|'image/jpeg';imageData:string}|null};

/** Cash is only acknowledged as received (owner 2026-12-01): signature is sent only when given. */
export function collectionBody(sale:Sale,signature:Signature|null,input:CollectionInput,operationId:string,createdAt:string){
 const st=sale.settlement!;
 return {operationId,createdAt,saleOperationId:st.operationId,method:input.method,expectedTotalCents:st.totalCents,...(signature?{signature}:{}),
  ...(input.method==='transfer'?{reference:input.reference.trim(),proof:input.proof}:{})};
}
export function deliveryBody(sale:Sale,signature:Signature|null,operationId:string,createdAt:string){
 return {operationId,createdAt,saleOperationId:sale.settlement!.operationId,...(signature?{signature}:{})};
}
export const stamp=()=>new Date().toISOString().replace(/\.\d{3}Z$/,'.000Z');

/** POST the exact same body on retries: the server answers a repeat with the original receipt. */
export async function sendSettlement(path:'/portal/seller/collections'|'/portal/seller/deliveries',scope:PortalScope,payload:string):Promise<{sales:Sale[]|null;retryable:boolean}>{
 const session=await new PortalApi().restore();
 if(session.identityId!==scope.identityId||session.activeAccess?.id!==scope.accessId||String(session.activeAccess.companyId)!==scope.companyId)throw new SettlementError('forbidden',false);
 let r:Response;
 try{r=await fetch(path,{method:'POST',credentials:'same-origin',cache:'no-store',signal:AbortSignal.timeout(30000),
  headers:{'Content-Type':'application/json','X-Vafri-CSRF':session.csrfToken,'X-Vafri-Identity':scope.identityId,'X-Vafri-Access':scope.accessId,'X-Vafri-Company':scope.companyId},body:payload});}
 catch{throw new SettlementError('network',true);}
 const body=await r.json().catch(()=>({}));
 if(!r.ok)throw new SettlementError(body?.code||'service',r.status>=500);
 const result=body?.result;
 if(result?.code!=='ok')throw new SettlementError(result?.code||'service',result?.status==='retryable_error');
 return {sales:body.sales?parseSales(body.sales):null,retryable:false};
}
/** What the seller reads, with the server code at the end so a photo of the screen says exactly which rule refused it. */
export function settlementErrorText(err:SettlementError,kind:'collect'|'deliver'):string{
 const text=SETTLEMENT_ERRORS[err.code]??(kind==='collect'?'No se confirmó el cobro.':'No se confirmó la entrega.');
 return `${text}${err.retryable?' Puedes reintentar: no se duplicará.':''} (código: ${err.code})`;
}
export class SettlementError extends Error{constructor(public code:string,public retryable:boolean){super(code);}}
