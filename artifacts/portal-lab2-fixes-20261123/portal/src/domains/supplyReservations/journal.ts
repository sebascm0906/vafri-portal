import {scopeKey,type ReservationScope} from './contract';
type Store=Pick<Storage,'getItem'|'setItem'>;
export type Attempt={version:2;scope:string;id:string;action:string;body:Record<string,unknown>;status:'pending'|'confirmed'|'rejected';receipt?:unknown;conflictCode?:'idempotency_conflict'};
const uuid=/^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/;
const actions=['requests','cancel','warehouse/start','warehouse/draft','warehouse/confirm','warehouse/finish'];
function key(scope:ReservationScope){return 'vafri:supply-reservations:2:'+scopeKey(scope);}
function safe(value:unknown):void{
 if(value===null||typeof value==='string'||typeof value==='boolean')return;
 if(typeof value==='number'&&Number.isFinite(value))return;
 if(Array.isArray(value)){value.forEach(safe);return;}
 if(value&&typeof value==='object'){
  for(const [k,v] of Object.entries(value)){if(/pin|password|token|csrf|authorization/i.test(k))throw Error('No se pueden guardar credenciales.');safe(v);}return;
 }
 throw Error('El intento contiene datos inválidos.');
}
function canonical(value:unknown):string{
 if(Array.isArray(value))return '['+value.map(canonical).join(',')+']';
 if(value&&typeof value==='object')return '{'+Object.entries(value).sort(([a],[b])=>a.localeCompare(b)).map(([k,v])=>JSON.stringify(k)+':'+canonical(v)).join(',')+'}';
 return JSON.stringify(value);
}
export function readAttempt(store:Store,scope:ReservationScope):Attempt|null{
 const raw=store.getItem(key(scope));if(raw===null)return null;
 const a=JSON.parse(raw);safe(a);
 if(!a||(a.conflictCode!==undefined&&a.conflictCode!=='idempotency_conflict')||a.version!==2||a.scope!==scopeKey(scope)||typeof a.id!=='string'||!uuid.test(a.id)||!actions.includes(a.action)||!a.body||typeof a.body!=='object'||Array.isArray(a.body)||!['pending','confirmed','rejected'].includes(a.status)||a.body[a.action==='requests'?'requestId':'operationId']!==a.id)throw Error('No se pudo verificar el intento guardado.');
 return a;
}
/** Call within serializedAttempt; retain this immutable body for uncertain retries. */
export function prepareAttempt(store:Store,scope:ReservationScope,action:string,payload:Record<string,unknown>):Attempt{
 if(!actions.includes(action)||(scope.role==='seller')===action.startsWith('warehouse/'))throw Error('Operación fuera del acceso.');
 safe(payload);const idField=action==='requests'?'requestId':'operationId';
 if(idField in payload)throw Error('El folio se genera al guardar el intento.');
 const existing=readAttempt(store,scope);
 if(existing){
  if(existing.conflictCode)throw Error('El folio está en conflicto. Conserva el intento y solicita revisión; no lo reemplaces.');
  const original={...existing.body};delete original[idField];
  if(existing.action!==action||canonical(original)!==canonical(payload))throw Error('Resuelve el intento conservado antes de cambiar la operación.');
  return existing;
 }
 const id=crypto.randomUUID();
 const attempt:Attempt={version:2,scope:scopeKey(scope),id,action,body:JSON.parse(JSON.stringify({...payload,[idField]:id})),status:'pending'};
 store.setItem(key(scope),JSON.stringify(attempt));
 const persisted=readAttempt(store,scope);if(!persisted||persisted.id!==id)throw Error('No se pudo conservar el folio.');return persisted;
}
/** Only call after scoped response validation; never discard the original command. */
export function recordReceipt(store:Store,scope:ReservationScope,id:string,receipt:unknown){
 const attempt=readAttempt(store,scope);if(!attempt||attempt.id!==id)throw Error('El resultado no corresponde al intento.');
 safe(receipt);store.setItem(key(scope),JSON.stringify({...attempt,status:'confirmed',receipt}));
}
export async function serializedAttempt<T>(scope:ReservationScope,work:()=>Promise<T>):Promise<T>{
 if(!navigator.locks)throw Error('Este navegador no permite proteger el folio entre pestañas.');
 return navigator.locks.request(key(scope),work);
}
/** Explicit completion only, under serializedAttempt. Archive before clearing head. */
export function archiveConfirmed(store:Store&Pick<Storage,'removeItem'>,scope:ReservationScope,id:string){
 const attempt=readAttempt(store,scope);
 if(!attempt||attempt.id!==id||attempt.conflictCode||attempt.status!=='confirmed')throw Error('El intento aún no tiene resultado confirmado.');
 const archiveKey=key(scope)+':receipt:'+id;
 const raw=JSON.stringify(attempt);store.setItem(archiveKey,raw);
 if(store.getItem(archiveKey)!==raw)throw Error('No se pudo conservar el resultado.');
 store.removeItem(key(scope));
}

export function recordRejection(store:Store,scope:ReservationScope,id:string,code:string,detail?:unknown){
 const attempt=readAttempt(store,scope);if(!attempt||attempt.id!==id)throw Error('Intento incorrecto.');
 // Odoo's «detail» names the product and quantity that failed; kept only if it is plain data.
 let kept:unknown;try{if(detail!==undefined){safe(detail);kept=JSON.parse(JSON.stringify(detail));}}catch{kept=undefined;}
 store.setItem(key(scope),JSON.stringify({...attempt,status:'rejected',receipt:kept===undefined?{code}:{code,detail:kept}}));
}
export function archiveResolved(store:Store&Pick<Storage,'removeItem'>,scope:ReservationScope,id:string){
 const attempt=readAttempt(store,scope);if(!attempt||attempt.id!==id||attempt.conflictCode||attempt.status==='pending')throw Error('Resultado aún incierto.');
 const archiveKey=key(scope)+':receipt:'+id;const raw=JSON.stringify(attempt);store.setItem(archiveKey,raw);
 if(store.getItem(archiveKey)!==raw)throw Error('No se pudo conservar el resultado.');store.removeItem(key(scope));
}

/** A cross-version or changed-payload collision must never become a new command. */
export function recordConflict(store:Store,scope:ReservationScope,id:string){
 const attempt=readAttempt(store,scope);if(!attempt||attempt.id!==id)throw Error('Intento incorrecto.');
 store.setItem(key(scope),JSON.stringify({...attempt,conflictCode:'idempotency_conflict'}));
}
