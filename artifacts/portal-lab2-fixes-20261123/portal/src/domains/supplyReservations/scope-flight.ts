/** Component-local request generation. authorityKey includes session/CSRF, not selected row. */
export class ScopeFlight {
 private generation=0;
 private controller:AbortController|null=null;
 private denied=new Set<string>();
 begin(authorityKey:string){
  this.close();
  if(this.denied.has(authorityKey))throw Error('Vuelve al acceso único para verificar tus permisos.');
  const generation=this.generation;
  const controller=new AbortController();this.controller=controller;
  const current=()=>generation===this.generation&&!controller.signal.aborted&&!this.denied.has(authorityKey);
  return {signal:controller.signal,current,deny:()=>{
   if(!current())return false;
   this.denied.add(authorityKey);this.close();return true;
  }};
 }
 close(){this.generation++;this.controller?.abort();this.controller=null;}
}
