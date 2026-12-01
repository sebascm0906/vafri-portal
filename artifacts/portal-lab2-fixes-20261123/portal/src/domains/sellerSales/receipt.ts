import {pdfFilename} from '@/lib/pdf-filename';
import {PortalApi,type PortalScope} from '@/auth/portal-api';
export const validReceiptId=(id:string)=>/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(id);
export async function downloadSaleReceipt(scope:PortalScope,operationId:string,signal:AbortSignal){
 if(!validReceiptId(operationId))throw Error('invalid_receipt');
 const session=await new PortalApi().restore();signal.throwIfAborted();
 if(session.identityId!==scope.identityId||session.activeAccess?.id!==scope.accessId||String(session.activeAccess.companyId)!==scope.companyId)throw Error('forbidden');
 const response=await fetch(`/portal/seller/sales/${operationId}/pdf`,{method:'GET',credentials:'same-origin',cache:'no-store',signal:AbortSignal.any([signal,AbortSignal.timeout(30000)]),
  headers:{'X-Vafri-Identity':scope.identityId,'X-Vafri-Access':scope.accessId,'X-Vafri-Company':scope.companyId}});
 if(!response.ok||response.headers.get('Content-Type')?.split(';')[0].trim().toLowerCase()!=='application/pdf')throw Error('receipt_unavailable');
 const blob=await response.blob();signal.throwIfAborted();if(!blob.size||await blob.slice(0,5).text()!=='%PDF-')throw Error('invalid_receipt');signal.throwIfAborted();
 const url=URL.createObjectURL(blob);const a=document.createElement('a');
 try{a.href=url;a.download=pdfFilename(response.headers.get('Content-Disposition'))??'comprobante.pdf';document.body.appendChild(a);a.click();}
 finally{a.remove();setTimeout(()=>URL.revokeObjectURL(url),10000);}
}
