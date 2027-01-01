'use client';
import {productName} from '../productName';
import {useCallback,useContext,useEffect,useMemo,useRef,useState} from 'react';
import {PortalScopeContext} from '@/auth/PortalGuard';
import {parsePortalSession} from '@/auth/portal-api';
import {parseApplication,parseConfirmation,parseWorkspace,record,sameScope,validPercent,type ApplyCommand,type DiscountItem,type DiscountCommand,type DiscountWorkspace} from './contract';
import styles from './InvoiceDiscountWorkspace.module.css';
type PendingAction={kind:'confirm';command:DiscountCommand}|{kind:'apply';command:ApplyCommand};
const hasApplied=(item:DiscountItem)=>item.application?.status==='applied'||item.application?.status==='stale';
class Rejected extends Error{constructor(public status:number,public code:string){super(({revision_conflict:'El borrador cambió. Actualiza las decisiones y revisa el porcentaje antes de confirmar.',command_conflict:'La decisión ya existe con otros datos. Actualiza para revisar.',invalid_request:'Revisa el porcentaje: de 0 a menos de 100, con hasta dos decimales.',forbidden:'Tu acceso no permite registrar decisiones.',scope_mismatch:'Tu acceso cambió. Ingresa nuevamente.'} as Record<string,string>)[code]??'No se registró la decisión. Actualiza antes de continuar.');}}
async function checked(response:Response):Promise<unknown>{if(!response.ok){let code='';try{const v:unknown=await response.json();if(record(v)&&typeof v.code==='string')code=v.code;}catch{}if(response.status>=400&&response.status<500)throw new Rejected(response.status,code);throw Error('No se pudo confirmar el resultado. Reintenta la misma decisión.');}return response.json();}
export function InvoiceDiscountWorkspace(){
 const context=useContext(PortalScopeContext),identityId=context?.identityId,accessId=context?.accessId,companyId=context?.companyId;
 const scope=useMemo(()=>identityId&&accessId&&companyId?{identityId,accessId,companyId}:undefined,[identityId,accessId,companyId]);
 // A keyed scope boundary prevents even one render of a prior identity's inputs or notices.
 return <DiscountPanel key={JSON.stringify(scope)} scope={scope}/>;
}
function DiscountPanel({scope}:{scope:React.ContextType<typeof PortalScopeContext>}){
 const [data,setData]=useState<DiscountWorkspace|null>(null),[choices,setChoices]=useState<Record<string,string>>({}),[pending,setPending]=useState<PendingAction|null>(null),[busy,setBusy]=useState(false),[error,setError]=useState(''),[notice,setNotice]=useState(''),[mustReload,setMustReload]=useState(false),[accessLost,setAccessLost]=useState(false);
 const epoch=useRef(0),locked=useRef(false),abort=useRef<AbortController|null>(null);
 const load=useCallback(async()=>{const n=++epoch.current;abort.current?.abort();const controller=new AbortController();abort.current=controller;if(!scope)return;
  try{const value=parseWorkspace(await checked(await fetch('/invoice-discount/workspace',{credentials:'same-origin',cache:'no-store',signal:controller.signal})),scope);if(n===epoch.current)setData(value);}catch(e){if(n===epoch.current)setError(e instanceof Error?e.message:'No fue posible consultar las decisiones.');}
 },[scope]);
 const cancel=useCallback(()=>{++epoch.current;abort.current?.abort();},[]);
 // load updates state only after the asynchronous HTTP response; scope changes remount this panel.
 // eslint-disable-next-line react-hooks/set-state-in-effect
 useEffect(()=>{void load();return cancel;},[load,cancel]);
 function reload(){setData(null);setChoices({});setError('');setNotice('');setMustReload(false);void load();}
 async function send(action:PendingAction){
  const {command}=action;
  if(locked.current||accessLost||mustReload||!scope||!sameScope(command.expectedScope,scope)||!data)return;
  const original=data.items.find(i=>i.id===command.requestId);if(!original||hasApplied(original)||(action.kind==='apply'&&(original.status!=='confirmed'||original.application?.status!=='ready')))return;
  locked.current=true;setBusy(true);setPending(action);setError('');setNotice('');const n=epoch.current;const wasUncertain=pending!==null;let posted=false;
  const loseAccess=()=>{setData(null);setChoices({});setPending(null);setAccessLost(true);};
  try{
   const session=parsePortalSession(await checked(await fetch('/portal/session',{credentials:'same-origin',cache:'no-store'})));
   if(n!==epoch.current)return;
   if(session.identityId!==scope.identityId||session.activeAccess?.id!==scope.accessId||session.activeAccess.companyId!==scope.companyId||session.activeAccess.role!=='accounting'||!session.activeAccess.available||Date.parse(session.expiresAt)<=Date.now()){loseAccess();throw Error('Tu acceso cambió. Ingresa nuevamente.');}
   posted=true;const value=await checked(await fetch(action.kind==='apply'?'/invoice-discount/apply':'/invoice-discount/commands',{method:'POST',credentials:'same-origin',cache:'no-store',headers:{'Content-Type':'application/json','X-Vafri-CSRF':session.csrfToken},body:JSON.stringify(command)}));
   if(n!==epoch.current)return;
   const updated=action.kind==='apply'?parseApplication(value,action.command,original):parseConfirmation(value,action.command,original);
   if(record(value)&&value.replayed===true){
    // A replay proves the original decision, not that its snapshot is still current.
    setPending(null);setData(null);setChoices({});setMustReload(true);setNotice('Decisión anterior recuperada. Consultando el estado actual…');
    try{
     const current=parseWorkspace(await checked(await fetch('/invoice-discount/workspace',{credentials:'same-origin',cache:'no-store'})),scope);
     if(n===epoch.current){setData(current);setMustReload(false);setNotice('Decisión anterior recuperada. Estado actual actualizado.');}
    }catch{if(n===epoch.current){setNotice('');setError('Se recuperó la decisión anterior, pero no se pudo consultar el estado actual. Actualiza las decisiones antes de continuar.');}}
    return;
   }
   setData(previous=>previous?{...previous,items:previous.items.map(i=>i.id===updated.id?updated:i)}:null);setPending(null);setChoices(previous=>({...previous,[updated.id]:''}));setNotice(action.kind==='apply'?'Descuento aplicado al borrador':'Decisión registrada');
  }catch(e){if(n===epoch.current){if((!posted&&!wasUncertain)||(posted&&e instanceof Rejected))setPending(null);if(e instanceof Rejected){if(posted)setMustReload(true);if(e.status===401||e.status===403)loseAccess();}setError(!posted&&wasUncertain&&e instanceof Rejected&&e.status!==401&&e.status!==403?'No se pudo verificar la sesión. Reintenta la misma operación; conservamos sus datos.':e instanceof Error?e.message:'No se pudo confirmar el resultado.');}}
  finally{locked.current=false;if(n===epoch.current)setBusy(false);}
 }
 return <section className={styles.page} aria-label="Descuento Mercado Libre">
  <div className={styles.heading}><div><p className={styles.eyebrow}>DECISIÓN DE FACTURACIÓN</p><h2>Descuento Mercado Libre</h2><p>Lista A por defecto · descuento antes de IVA. Registrar esta decisión no aplica el descuento a las líneas, no contabiliza ni timbra el borrador.</p></div><button disabled={busy||!!pending||accessLost||!scope} onClick={()=>void reload()}>Actualizar decisiones</button></div>
  {error&&<p role="alert" className={styles.alert}>{error}</p>}{notice&&<p role="status" className={styles.notice}>{notice}</p>}
  {pending&&<div role="status" className={styles.alert}><p>Resultado pendiente de confirmar. Conservamos la misma operación y sus datos para evitar duplicados.</p><button disabled={busy} onClick={()=>void send(pending)}>{pending.kind==='apply'?'Reintentar la misma aplicación':'Reintentar la misma decisión'}</button></div>}
  {!data&&!error&&<p role="status">{scope?'Consultando decisiones…':'Selecciona un acceso de Facturación.'}</p>}
  {data&&<><p><strong>{data.companyName}</strong> · {data.total} borradores preparados</p>{data.truncated&&<p role="status">La consulta está limitada. Completa la revisión en Odoo.</p>}
   {!data.items.length?<p>No hay decisiones pendientes en este alcance.</p>:<div className={styles.list}>{data.items.map(item=><article className={styles.card} key={item.id}>
    <div className={styles.heading}><h3>{item.label}</h3><span className={styles.badge}>{item.status==='applied'?'Aplicado al borrador':item.status==='confirmed'?'Decisión registrada':item.status==='stale'?'Requiere revisión':'Por confirmar'}</span></div>
    {item.status==='stale'&&!hasApplied(item)&&<p className={styles.alert}>Decisión anterior invalidada por cambios en el borrador. Revisa sus datos actuales y define de nuevo el porcentaje final.</p>}
    <dl><div><dt>Receptor</dt><dd>{item.receiverName}</dd></div><div><dt>Importe actual del borrador</dt><dd>{item.amountTotal} {item.currency}</dd></div><div><dt>Porcentaje sugerido</dt><dd>{item.suggestedPercent}%</dd></div></dl>
    {item.finalPercent!==null&&<div className={styles.audit}><p>{item.status==='stale'?'Decisión anterior':'Porcentaje registrado'}: <strong>{item.finalPercent}%</strong></p><dl><div><dt>Registró</dt><dd>{item.confirmedBy}</dd></div><div><dt>Fecha</dt><dd><time dateTime={item.confirmedAt!}>{new Date(item.confirmedAt!).toLocaleString('es-MX')}</time></dd></div></dl>{!hasApplied(item)&&<p>La decisión queda vinculada a este borrador; su aplicación a las líneas requiere un paso posterior.</p>}</div>}
    {!hasApplied(item)&&<div className={styles.controls}><label htmlFor={`discount-${item.id}`}>Porcentaje final antes de IVA<input id={`discount-${item.id}`} type="text" inputMode="decimal" autoComplete="off" placeholder="Escribe el porcentaje" aria-describedby={`discount-help-${item.id}`} value={choices[item.id]??''} disabled={busy||!!pending||mustReload} onChange={e=>setChoices(previous=>({...previous,[item.id]:e.target.value}))}/></label><button disabled={busy||!!pending||mustReload||!validPercent(choices[item.id]??'')} onClick={()=>scope&&void send({kind:'confirm',command:{commandId:crypto.randomUUID(),expectedScope:scope,requestId:item.id,expectedRevision:item.revision,expectedFinancialToken:item.financialToken,finalPercent:choices[item.id]}})}>Registrar decisión</button><p id={`discount-help-${item.id}`}>El 50% es una sugerencia. Indica de 0 a menos de 100, con hasta dos decimales y punto decimal.</p></div>}
    {item.application?.status==='blocked'&&<p className={styles.alert}>{item.application.reason==='confirmation_required'?'Registra primero el porcentaje final para aplicar al borrador.':item.application.reason==='configuration_required'||item.application.reason==='unsupported_invoice'?'Revisa en Odoo la configuración de Lista A, precios e impuestos; este borrador todavía no admite la aplicación.':'El borrador cambió. Actualiza y revisa su estado en Odoo.'}</p>}
    {item.status==='confirmed'&&item.application?.status==='ready'&&<div className={styles.application}><h4>Aplicar la decisión registrada</h4><p>Esta acción reemplaza los precios con la Lista A configurada y aplica el {item.finalPercent}% antes de IVA, una sola vez y únicamente al borrador. No contabiliza ni timbra la factura.</p><button disabled={busy||!!pending||mustReload} onClick={()=>scope&&void send({kind:'apply',command:{commandId:crypto.randomUUID(),expectedScope:scope,requestId:item.id,expectedRevision:item.revision,expectedFinancialToken:item.financialToken}})}>Aplicar al borrador</button></div>}
    {hasApplied(item)&&item.application&&<div className={styles.application}><h4>Aplicación al borrador</h4>{item.application.status==='stale'&&<p className={styles.alert}>El borrador cambió después de aplicar. Requiere revisión en Odoo; no se puede volver a aplicar ni registrar otra decisión aquí. Los importes siguientes son el comprobante histórico.</p>}<dl><div><dt>Aplicó</dt><dd>{item.application.appliedBy}</dd></div><div><dt>Fecha de aplicación</dt><dd><time dateTime={item.application.appliedAt!}>{new Date(item.application.appliedAt!).toLocaleString('es-MX')}</time></dd></div></dl><div className={styles.tableScroll}><table><caption>Importes al aplicar · {item.currency}</caption><thead><tr><th>Concepto</th><th>Antes</th><th>Después</th></tr></thead><tbody>{([['untaxed','Subtotal'],['tax','IVA'],['total','Total']] as const).map(([key,label])=><tr key={key}><th scope="row">{label}</th><td>{item.application?.before?.[key]}</td><td>{item.application?.after?.[key]}</td></tr>)}</tbody></table></div><div className={styles.tableScroll}><table><caption>Líneas aplicadas · {item.currency}</caption><thead><tr><th>Producto</th><th>Cantidad</th><th>Precio unitario sin IVA</th><th>Descuento</th><th>Subtotal</th><th>Total</th></tr></thead><tbody>{item.application.lines.map(line=><tr key={line.id}><th scope="row">{productName(line.name)}</th><td>{line.quantity}</td><td>{line.priceUnit}</td><td>{line.discountPercent}%</td><td>{line.subtotal}</td><td>{line.total}</td></tr>)}</tbody></table></div></div>}
   </article>)}</div>}
  </>}
 </section>;
}
