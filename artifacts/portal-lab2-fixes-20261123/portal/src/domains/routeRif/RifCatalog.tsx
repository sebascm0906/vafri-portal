'use client';
import {useCallback,useContext,useEffect,useMemo,useRef,useState,type FormEvent} from 'react';
import {PortalScopeContext} from '@/auth/PortalGuard';
import {parsePortalSession,type PortalScope} from '@/auth/portal-api';
import styles from './RifCatalog.module.css';
type Item={id:string;name:string};
type Entry=Item&{routeId:string;routeName:string;receiverId:string;receiverName:string;active:boolean;revision:number};
type Workspace={scope:PortalScope;role:'accounting';companyName:string;canManage:boolean;routes:Item[];receivers:Item[];entries:Entry[];truncated?:Record<string,boolean>};
const record=(v:unknown):v is Record<string,unknown>=>!!v&&typeof v==='object'&&!Array.isArray(v);
const text=(v:unknown):v is string=>typeof v==='string'&&!!v.trim();
const same=(a:PortalScope,b:PortalScope|undefined)=>!!b&&a.identityId===b.identityId&&a.accessId===b.accessId&&a.companyId===b.companyId;
function validEntry(e:unknown):e is Entry{
 return record(e)&&['routeId','routeName','receiverId','receiverName'].every(k=>text(e[k]))&&typeof e.active==='boolean'&&Number.isSafeInteger(e.revision)&&Number(e.revision)>0;
}
function valid(v:unknown):v is Workspace{
 if(!record(v)||!record(v.scope)||!['identityId','accessId','companyId'].every(k=>text((v.scope as Record<string,unknown>)[k]))||v.role!=='accounting'||typeof v.canManage!=='boolean'||!text(v.companyName))return false;
 const items=(x:unknown):x is Item[]=>Array.isArray(x)&&x.length<=500&&x.every(i=>record(i)&&text(i.id)&&text(i.name))&&new Set(x.map(i=>i.id)).size===x.length;
 return items(v.routes)&&items(v.receivers)&&items(v.entries)&&v.entries.every(validEntry)&&(v.truncated===undefined||(record(v.truncated)&&Object.values(v.truncated).every(x=>typeof x==='boolean')));
}
const errors:Record<string,string>={revision_conflict:'El vínculo cambió. Actualiza el catálogo antes de continuar.',command_conflict:'La operación ya existe con otros datos.',forbidden:'Tu acceso no permite esta operación.',scope_mismatch:'Tu acceso cambió. Ingresa nuevamente.',invalid_request:'Revisa la ruta, el receptor y el nombre.',not_found:'El registro ya no está disponible.'};
class Rejected extends Error {}
async function checked(r:Response){if(!r.ok){let code='';try{code=(await r.json()).code;}catch{}throw new (r.status>=400&&r.status<500?Rejected:Error)(errors[code]??'No se confirmó la operación. Puedes reintentar los mismos datos.');}return r.json();}
type Command={commandId:string;expectedScope:PortalScope;action:'create'|'archive';routeId?:string;receiverId?:string;name?:string;entryId?:string;expectedRevision?:number};
export function RifCatalog(){
 const currentScope=useContext(PortalScopeContext);
 const identityId=currentScope?.identityId,accessId=currentScope?.accessId,companyId=currentScope?.companyId;
 const scope=useMemo(()=>identityId&&accessId&&companyId?{identityId,accessId,companyId}:undefined,[identityId,accessId,companyId]);
 const [result,setResult]=useState<Workspace|null>(null),[error,setError]=useState(''),[busy,setBusy]=useState(false),[pending,setPending]=useState<Command|null>(null);
 const [route,setRoute]=useState(''),[receiver,setReceiver]=useState(''),[name,setName]=useState('');
 const epoch=useRef(0),locked=useRef(false);
 const data=result&&same(result.scope,scope)?result:null;
 const reload=useCallback(async()=>{const n=++epoch.current;setResult(null);setError('');try{const value:unknown=await checked(await fetch('/route-rif/workspace',{credentials:'same-origin',cache:'no-store'}));if(!valid(value)||!same(value.scope,scope))throw new Error('No se pudo validar el alcance del catálogo.');if(n===epoch.current)setResult(value);}catch(e){if(n===epoch.current)setError(e instanceof Error?e.message:'No fue posible consultar el catálogo.');}},[scope]);
 useEffect(()=>{setPending(null);setBusy(false);setRoute('');setReceiver('');setName('');void reload();return()=>{++epoch.current;};},[reload]);
 async function send(command:Command){
  if(locked.current||!scope||!same(command.expectedScope,scope))return;
  let posted=false;const n=epoch.current;locked.current=true;setBusy(true);setError('');setPending(command);
  try{
   const session=parsePortalSession(await checked(await fetch('/portal/session',{credentials:'same-origin',cache:'no-store'})));
   if(n!==epoch.current)return;
   if(session.identityId!==scope.identityId||session.activeAccess?.id!==scope.accessId||session.activeAccess.companyId!==scope.companyId||session.activeAccess.role!=='accounting')throw new Error('Tu acceso cambió. Ingresa nuevamente.');
   posted=true;await checked(await fetch('/route-rif/commands',{method:'POST',credentials:'same-origin',cache:'no-store',headers:{'Content-Type':'application/json','X-Vafri-CSRF':session.csrfToken},body:JSON.stringify(command)}));
   if(n===epoch.current){setPending(null);setName('');await reload();}
  }catch(e){if(n===epoch.current){if(!posted||e instanceof Rejected)setPending(null);setError(e instanceof Error?e.message:'No se confirmó la operación.');}}
  finally{locked.current=false;setBusy(false);}
 }
 function create(e:FormEvent){e.preventDefault();if(!scope||!data?.canManage||pending||!name.trim()||!data.routes.some(x=>x.id===route)||!data.receivers.some(x=>x.id===receiver))return;void send({commandId:crypto.randomUUID(),expectedScope:scope,action:'create',routeId:route,receiverId:receiver,name:name.trim()});}
 return <section className={styles.page} aria-label="Catálogo RIF por ruta"><h2>RIF por ruta</h2><p>Receptores asociados a cada ruta. No emite ni modifica facturas; la selección del receptor por factura se conecta en el flujo de facturación.</p>
 <button type="button" disabled={busy} onClick={()=>void reload()}>Actualizar catálogo</button>
 {error&&<p role="alert">{error}</p>}{pending&&<p role="status">Operación pendiente de confirmar. <button disabled={busy} onClick={()=>void send(pending)}>Reintentar la misma operación</button></p>}
 {data&&<><p><strong>{data.companyName}</strong> · Facturación</p>{data.truncated&&Object.values(data.truncated).some(Boolean)&&<p role="status">La consulta está limitada a 500 registros por lista. No se muestran todos los registros; completa la revisión en Odoo.</p>}
 {data.canManage&&<form onSubmit={create} className={styles.form}><label>Ruta<select required value={route} disabled={busy||!!pending} onChange={e=>setRoute(e.target.value)}><option value="">Selecciona una ruta</option>{data.routes.map(r=><option key={r.id} value={r.id}>{r.name}</option>)}</select></label><label>Receptor<select required value={receiver} disabled={busy||!!pending} onChange={e=>setReceiver(e.target.value)}><option value="">Selecciona un receptor</option>{data.receivers.map(r=><option key={r.id} value={r.id}>{r.name}</option>)}</select></label><label>Nombre del vínculo<input required maxLength={120} value={name} disabled={busy||!!pending} onChange={e=>setName(e.target.value)}/></label><button disabled={busy||!!pending} type="submit">Vincular RIF</button></form>}
 {!data.entries.length?<p>No hay RIF vinculados en este alcance.</p>:<div className={styles.table} tabIndex={0} role="region" aria-label="Vínculos RIF"><table><caption>Catálogo RIF · {data.companyName}</caption><thead><tr><th>Nombre</th><th>Ruta</th><th>Receptor</th><th>Estado</th>{data.canManage&&<th>Acción</th>}</tr></thead><tbody>{data.entries.map(e=><tr key={e.id}><td>{e.name}</td><td>{e.routeName}</td><td>{e.receiverName}</td><td>{e.active?'Activo':'Archivado'}</td>{data.canManage&&<td>{e.active&&<button disabled={busy||!!pending} aria-label={`Archivar ${e.name}`} onClick={()=>scope&&void send({commandId:crypto.randomUUID(),expectedScope:scope,action:'archive',entryId:e.id,expectedRevision:e.revision})}>Archivar</button>}</td>}</tr>)}</tbody></table></div>}</>}
 </section>;
}
