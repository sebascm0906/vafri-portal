import type {InboxScope} from './inbox';
export type PreparationDraft={assignmentId:number;requestId:string;linkId:number;lines:{productId:number;quantity:number;reason:string}[]};
export type PreparationBody=PreparationDraft&{operationId:string};
export type PreparationResult=Omit<PreparationBody,'lines'>&{companyId:number;operatorId:number;state:'prepared';loadId:string|null;createdAt:string;lines:(PreparationDraft['lines'][number]&{requested:number;missing:number})[]};
type Store=Pick<Storage,'getItem'|'setItem'|'removeItem'>;
const key=(s:InboxScope,d:PreparationDraft)=>`vafri:preparation:${s.identityId}:${s.companyId}:${s.accessId}:${d.assignmentId}:${d.requestId}:${d.linkId}`;
const same=(a:PreparationDraft,b:PreparationDraft)=>a.assignmentId===b.assignmentId&&a.requestId===b.requestId&&a.linkId===b.linkId&&JSON.stringify(a.lines)===JSON.stringify(b.lines);
export function parsePreparationResult(value:unknown,companyId:string):PreparationResult{
 const r=value as PreparationResult;
 if(!r||r.state!=='prepared'||String(r.companyId)!==companyId||!Number.isSafeInteger(r.operatorId)||r.operatorId<=0||!Number.isSafeInteger(r.assignmentId)||!Number.isSafeInteger(r.linkId)||typeof r.requestId!=='string'||typeof r.operationId!=='string'||typeof r.createdAt!=='string'||!(r.loadId===null||typeof r.loadId==='string')||!Array.isArray(r.lines)||!r.lines.length)throw Error('Invalid receipt');
 for(const l of r.lines)if(!Number.isSafeInteger(l.productId)||!Number.isInteger(l.quantity)||l.quantity<0||!Number.isFinite(l.requested)||l.requested<l.quantity||l.missing!==l.requested-l.quantity||typeof l.reason!=='string')throw Error('Invalid receipt line');
 return r;
}
export function readPreparation(store:Store,scope:InboxScope,draft:PreparationDraft):{body:PreparationBody;result?:PreparationResult}|null{
 const raw=store.getItem(key(scope,draft));if(!raw)return null;
 const saved=JSON.parse(raw);
 if(!saved.body||!same({...saved.body,lines:draft.lines},draft)||typeof saved.body.operationId!=='string'||!Array.isArray(saved.body.lines))throw Error('Preparación guardada inválida');
 if(saved.result){parsePreparationResult(saved.result,scope.companyId);check(saved.result,saved.body,scope);}
 return saved;
}
function check(r:PreparationResult,b:PreparationBody,s:InboxScope){if(r.operationId!==b.operationId||String(r.operatorId)!==s.identityId||!same({...r,lines:r.lines.map(({productId,quantity,reason})=>({productId,quantity,reason}))},b))throw Error('Respuesta de otra preparación');}
export class PreparationRejected extends Error {}
export async function prepare(store:Store,scope:InboxScope,draft:PreparationDraft,send:(body:PreparationBody)=>Promise<unknown>):Promise<PreparationResult>{
 const prior=readPreparation(store,scope,draft);
 if(prior&&!same(prior.body,draft))throw Error('Reintenta la preparación original sin cambiar cantidades.');
 if(prior?.result)return prior.result;
 const body=prior?.body??{...draft,operationId:crypto.randomUUID()};
 store.setItem(key(scope,draft),JSON.stringify({body}));
 let response:unknown;
 try{response=await send(body);}catch(error){if(error instanceof PreparationRejected)store.removeItem(key(scope,draft));throw error;}
 const envelope=response as {identityId:number;companyId:number;portalAccessId:string;result:unknown};
 if(String(envelope.identityId)!==scope.identityId||String(envelope.companyId)!==scope.companyId||envelope.portalAccessId!==scope.accessId)throw Error('El acceso cambió. Vuelve a ingresar.');
 const result=parsePreparationResult(envelope.result,scope.companyId);check(result,body,scope);
 store.setItem(key(scope,draft),JSON.stringify({body,result}));return result;
}
