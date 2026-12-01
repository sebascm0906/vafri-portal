import {saleEndpoint,pendingBody,pendingKind} from './pending';
/** Caller holds the scope lock and has restored the matching session. A missing
 * lookup is not nonexecution: only retry the exact durable command on explicit retry. */
export async function recoverSaleResponse(payload:string,headers:Record<string,string>):Promise<Response>{
 const endpoint=saleEndpoint(payload);const body=pendingBody(payload);const request=JSON.parse(body);
 if(request.quoteId){
  const response=await fetch(endpoint.replace(/sales$|quotations$/,`operations/${request.operationId}`)+(JSON.parse(payload).kind?`?kind=${pendingKind(payload)}`:''),{method:'GET',credentials:'same-origin',cache:'no-store',headers,signal:AbortSignal.timeout(30000)});
  if(response.ok)return response;
  if(response.status!==404)throw Error('lookup_unknown');
  const body=await response.json();
  if(body.operationId!==request.operationId||body.code!=='operation_not_found'||body.executionUnknown!==true)throw Error('lookup_unknown');
 }
 return fetch(endpoint,{method:'POST',credentials:'same-origin',cache:'no-store',headers,signal:AbortSignal.timeout(30000),body});
}
