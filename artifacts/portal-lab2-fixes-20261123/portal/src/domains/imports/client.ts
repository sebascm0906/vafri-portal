import type {Action,Command,Detail,Scope,Workspace} from './contract';
export class ImportError extends Error {constructor(public code:string,public status=0,message?:string){super(message||code);}}
export function canUseImports(s:{identityKind:string;activeAccess:{role:string;available:boolean}|null}|null){return !!s&&s.identityKind==='employee'&&!!s.activeAccess?.available&&['management','submanagement','accounting'].includes(s.activeAccess.role);}
export function validFile(f:Pick<File,'name'|'size'>){return f.size>0&&f.size<=5*1024*1024&&/\.(pdf|xlsx)$/i.test(f.name);}
export class ImportClient {
 pending:Command|null=null;
 private controller=new AbortController();
 constructor(readonly scope:Scope,private csrf:string,private fetcher:typeof fetch=(...args)=>fetch(...args)){}
 activate(){if(this.controller.signal.aborted)this.controller=new AbortController();}
 dispose(){this.controller.abort();this.pending=null;}
 private headers(mutate=false){return {'X-Vafri-Identity':this.scope.identityId,'X-Vafri-Access':this.scope.accessId,'X-Vafri-Company':this.scope.companyId,...(mutate?{'X-Vafri-CSRF':this.csrf,'Content-Type':'application/json'}:{})};}
 private async request<T extends {scope:Scope}>(path:string,command?:Command):Promise<T>{
  const response=await this.fetcher(path,{method:command?'POST':'GET',headers:this.headers(!!command),credentials:'same-origin',cache:'no-store',signal:this.controller.signal,...(command?{body:JSON.stringify(command)}:{})});
  let value;try{value=await response.json();}catch{throw new ImportError('invalid_response',response.status);}
  if(!response.ok)throw new ImportError(value.code||'request_failed',response.status,value.message);
  if(!value.scope||['identityId','accessId','companyId','role'].some(k=>value.scope[k]!==this.scope[k as keyof Scope]))throw new ImportError('scope_mismatch',403,'El acceso cambió. Vuelve a ingresar.');
  return value as T;
 }
 workspace(){return this.request<Workspace>(`/portal/imports/workspace?companyId=${encodeURIComponent(this.scope.companyId)}`);}
 detail(id:string){return this.request<Detail>(`/portal/imports/cases/${this.id(id)}?companyId=${encodeURIComponent(this.scope.companyId)}`);}
 private id(id:string){if(!/^\d+$/.test(id))throw new ImportError('invalid_id',422);return id;}
 async command(action:Action,data:Record<string,unknown>,expectedRevision:number){
  if(this.pending)throw new ImportError('pending',0,'Hay una operación pendiente de confirmar.');
  this.pending={operationId:crypto.randomUUID(),companyId:this.scope.companyId,expectedRevision,action,data:structuredClone(data)};
  return this.retry();
 }
 async retry():Promise<Detail>{
  if(!this.pending)throw new ImportError('no_pending');
  try{const value=await this.request<Detail>('/portal/imports/commands',this.pending);this.pending=null;return value;}
  catch(error){if(error instanceof ImportError&&error.status>=400&&error.status<500)this.pending=null;throw error;}
 }
 async document(id:string){
  const response=await this.fetcher(`/portal/imports/documents/${this.id(id)}?companyId=${encodeURIComponent(this.scope.companyId)}`,{headers:this.headers(),credentials:'same-origin',cache:'no-store',signal:this.controller.signal});
  if(!response.ok)throw new ImportError('download_failed',response.status,'No se pudo descargar el documento.');
  return response.blob();
 }
}
export function errorText(e:unknown){
 if(e instanceof ImportError){if(e.status===401||e.status===403)return 'Tu acceso cambió o venció. Vuelve al acceso único.';if(e.status===409)return 'El expediente cambió. Actualiza, revisa los datos y vuelve a enviar.';if(e.status===422)return e.message===e.code?'Revisa los datos y las condiciones del expediente.':e.message;}
 return 'No pudimos confirmar la respuesta. Reintenta la misma operación antes de continuar.';
}

/** The server resolves its configured importer; the browser never guesses an ID or name. */
export async function resolveImportScope(session:{identityId:string;activeAccess:{id:string;role:string}|null},signal:AbortSignal):Promise<Scope>{
 const access=session.activeAccess!;
 const response=await fetch('/portal/imports/scope',{headers:{'X-Vafri-Identity':session.identityId,'X-Vafri-Access':access.id},credentials:'same-origin',cache:'no-store',signal});
 let value;try{value=await response.json();}catch{throw new ImportError('invalid_response',response.status);}
 if(!response.ok)throw new ImportError(value.code||'request_failed',response.status);
 const scope=value.scope;
 if(!scope||scope.identityId!==session.identityId||scope.accessId!==access.id||scope.role!==access.role||typeof scope.companyId!=='string'||!/^\d+$/.test(scope.companyId)||value.importingCompanyId!==scope.companyId)throw new ImportError('scope_mismatch',403);
 return scope;
}
