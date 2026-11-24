'use client';
import {useCallback,useContext,useEffect,useMemo,useRef,useState} from 'react';
import {PortalScopeContext} from '@/auth/PortalGuard';
import {parsePortalSession,type PortalScope} from '@/auth/portal-api';
import styles from './InvoiceRifWorkspace.module.css';
type Invoice={id:string;label:string;routeId:string;routeName:string;buyerId:string;financialToken:string;buyerName:string;receiverName:string;rifId:string|null;revision:number;state:'draft';amountTotal:string;currency:string};
type Entry={id:string;name:string;routeId:string;receiverName:string};
type Workspace={scope:PortalScope;role:string;companyName:string;canManage:boolean;invoices:Invoice[];entries:Entry[];total:number;truncated:boolean;entriesTruncated?:boolean};
type Command={commandId:string;expectedScope:PortalScope;invoiceId:string;expectedRevision:number;expectedFinancialToken:string;rifId:string};
const record=(v:unknown):v is Record<string,unknown>=>!!v&&typeof v==='object'&&!Array.isArray(v);
const text=(v:unknown,max=300):v is string=>typeof v==='string'&&!!v.trim()&&v.length<=max;
const same=(a:PortalScope,b:PortalScope|undefined)=>!!b&&a.identityId===b.identityId&&a.accessId===b.accessId&&a.companyId===b.companyId;
const integer=(v:unknown,min=0)=>Number.isSafeInteger(v)&&Number(v)>=min;
function validInvoice(v:unknown):v is Invoice{return record(v)&&['id','routeId','buyerId'].every(k=>text(v[k],128))&&['label','routeName','buyerName','receiverName'].every(k=>text(v[k]))&&(v.rifId===null||text(v.rifId,128))&&typeof v.financialToken==='string'&&/^[a-f0-9]{64}$/.test(v.financialToken)&&integer(v.revision,1)&&v.state==='draft'&&typeof v.amountTotal==='string'&&/^-?\d{1,16}(\.\d{1,6})?$/.test(v.amountTotal)&&text(v.currency,16);}
function valid(v:unknown):v is Workspace{
 if(!record(v)||!record(v.scope)||!['identityId','accessId','companyId'].every(k=>text((v.scope as Record<string,unknown>)[k],128))||!['accounting','management','submanagement'].includes(String(v.role))||typeof v.canManage!=='boolean'||!text(v.companyName)||!integer(v.total)||typeof v.truncated!=='boolean'||(v.entriesTruncated!==undefined&&typeof v.entriesTruncated!=='boolean'))return false;
 return Array.isArray(v.invoices)&&v.invoices.length<=500&&v.invoices.every(validInvoice)&&new Set(v.invoices.map(i=>i.id)).size===v.invoices.length&&Number(v.total)>=v.invoices.length&&Array.isArray(v.entries)&&v.entries.length<=500&&v.entries.every(e=>record(e)&&text(e.id,128)&&text(e.routeId,128)&&text(e.name)&&text(e.receiverName))&&new Set(v.entries.map(e=>e.id)).size===v.entries.length&&(v.role==='accounting'||(!v.canManage&&v.entries.length===0));
}
const errors:Record<string,string>={financial_change:'La factura no se modificó: el receptor elegido cambiaría sus importes o cuentas. Revisa las condiciones financieras en Odoo o elige un receptor compatible.',revision_conflict:'La factura cambió. Actualiza los borradores antes de continuar.',command_conflict:'La operación ya existe con otros datos.',forbidden:'Tu acceso no permite esta operación.',scope_mismatch:'Tu acceso cambió. Ingresa nuevamente.',invalid_request:'Revisa la factura y el RIF seleccionado.',not_found:'La factura o el RIF ya no están disponibles.'};
class Rejected extends Error{}
async function checked(r:Response){if(!r.ok){let code='';try{code=(await r.json()).code;}catch{}throw new (r.status>=400&&r.status<500?Rejected:Error)(errors[code]??'No se confirmó la operación. Puedes reintentar los mismos datos.');}return r.json();}
export function InvoiceRifWorkspace({readOnly=false}:{readOnly?:boolean}){
 const current=useContext(PortalScopeContext),identityId=current?.identityId,accessId=current?.accessId,companyId=current?.companyId;
 const scope=useMemo(()=>identityId&&accessId&&companyId?{identityId,accessId,companyId}:undefined,[identityId,accessId,companyId]);
 const [result,setResult]=useState<Workspace|null>(null),[error,setError]=useState(''),[notice,setNotice]=useState(''),[busy,setBusy]=useState(false),[pending,setPending]=useState<Command|null>(null),[choices,setChoices]=useState<Record<string,string>>({});
 const epoch=useRef(0),locked=useRef(false);
 const data=result&&same(result.scope,scope)?result:null;
 const reload=useCallback(async()=>{const n=++epoch.current;setResult(null);setError('');try{const value:unknown=await checked(await fetch('/invoice-rif/workspace',{credentials:'same-origin',cache:'no-store'}));if(!valid(value)||!same(value.scope,scope))throw Error('No se pudo validar el alcance de las facturas.');if(n===epoch.current){setResult(value);setChoices({});}}catch(e){if(n===epoch.current)setError(e instanceof Error?e.message:'No fue posible consultar las facturas.');}},[scope]);
 useEffect(()=>{setPending(null);setBusy(false);setNotice('');setChoices({});void reload();return()=>{++epoch.current;};},[reload]);
 async function send(command:Command){
  if(locked.current||readOnly||!scope||!same(command.expectedScope,scope)||!data?.canManage)return;
  const original=data.invoices.find(i=>i.id===command.invoiceId);if(!original)return;
  const n=epoch.current;let posted=false;locked.current=true;setBusy(true);setError('');setNotice('');setPending(command);
  try{
   const session=parsePortalSession(await checked(await fetch('/portal/session',{credentials:'same-origin',cache:'no-store'})));
   if(n!==epoch.current)return;
   if(session.identityId!==scope.identityId||session.activeAccess?.id!==scope.accessId||session.activeAccess.companyId!==scope.companyId||session.activeAccess.role!=='accounting')throw Error('Tu acceso cambió. Ingresa nuevamente.');
   posted=true;const value:unknown=await checked(await fetch('/invoice-rif/commands',{method:'POST',credentials:'same-origin',cache:'no-store',headers:{'Content-Type':'application/json','X-Vafri-CSRF':session.csrfToken},body:JSON.stringify(command)}));
   if(!record(value)||!validInvoice(value.invoice)||typeof value.replayed!=='boolean'||value.invoice.id!==command.invoiceId||value.invoice.rifId!==command.rifId||value.invoice.revision!==command.expectedRevision+1||value.invoice.routeId!==original.routeId||value.invoice.buyerId!==original.buyerId||value.invoice.financialToken!==command.expectedFinancialToken||value.invoice.amountTotal!==original.amountTotal||value.invoice.currency!==original.currency)throw Error('No se pudo validar la confirmación. Reintenta la misma operación.');
   const updated=value.invoice;
   if(n===epoch.current){setResult(previous=>previous?{...previous,invoices:previous.invoices.map(i=>i.id===updated.id?updated:i)}:null);setPending(null);setNotice('RIF guardado');}
  }catch(e){if(n===epoch.current){if(!posted||e instanceof Rejected)setPending(null);setError(e instanceof Error?e.message:'No se confirmó la operación.');}}
  finally{locked.current=false;if(n===epoch.current)setBusy(false);}
 }
 return <section className={styles.page} aria-label="Facturas borrador"><div className={styles.heading}><div><h2>Facturas borrador</h2><p>Selecciona el receptor RIF de una factura preparada en Odoo. Guardar no emite ni timbra la factura.</p></div><button disabled={busy||!!pending} onClick={()=>void reload()}>Actualizar borradores</button></div>
 {error&&<p role="alert">{error}</p>}{notice&&<p role="status">{notice}</p>}{pending&&<p role="status">Operación pendiente de confirmar. <button disabled={busy} onClick={()=>void send(pending)}>Reintentar la misma operación</button></p>}
 {!data&&!error&&<p role="status">Consultando borradores…</p>}
 {data&&<><p><strong>{data.companyName}</strong> · {data.total} facturas preparadas</p>{(data.truncated||data.entriesTruncated)&&<p role="status">La consulta está limitada. No se muestran todos los registros; completa la revisión en Odoo.</p>}
 {!data.invoices.length?<p>No hay facturas borrador preparadas en este alcance.</p>:<div className={styles.list}>{data.invoices.map(i=>{const options=data.entries.filter(e=>e.routeId===i.routeId);const choice=choices[i.id]??i.rifId??'';return <article className={styles.card} key={i.id}><div className={styles.heading}><h3>{i.label}</h3><span className={styles.badge}>Borrador</span></div><dl><div><dt>Ruta</dt><dd>{i.routeName}</dd></div><div><dt>Comprador comercial</dt><dd>{i.buyerName}</dd></div><div><dt>Receptor actual</dt><dd>{i.receiverName}</dd></div><div><dt>Importe</dt><dd>{i.amountTotal} {i.currency}</dd></div><div><dt>RIF seleccionado</dt><dd>{i.rifId?(data.entries.find(e=>e.id===i.rifId)?.name??i.receiverName):'Sin seleccionar'}</dd></div></dl>{!readOnly&&data.canManage&&data.role==='accounting'&&<div className={styles.controls}><label>RIF de {i.label}<select value={choice} disabled={busy||!!pending||!options.length} onChange={e=>setChoices(previous=>({...previous,[i.id]:e.target.value}))}><option value="">Selecciona un RIF de esta ruta</option>{i.rifId&&!options.some(e=>e.id===i.rifId)&&<option value={i.rifId} disabled>Selección anterior no disponible</option>}{options.map(e=><option key={e.id} value={e.id}>{e.name} · {e.receiverName}</option>)}</select></label><button aria-label={`Guardar RIF de ${i.label}`} disabled={busy||!!pending||!choice||choice===i.rifId||!options.some(e=>e.id===choice)} onClick={()=>scope&&void send({commandId:crypto.randomUUID(),expectedScope:scope,invoiceId:i.id,expectedRevision:i.revision,expectedFinancialToken:i.financialToken,rifId:choice})}>Guardar RIF</button>{!options.length&&<p>No hay RIF activos disponibles para esta ruta.</p>}</div>}</article>;})}</div>}</>}
 </section>;
}
