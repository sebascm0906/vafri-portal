'use client';
import {useRef,useState} from 'react';
import Link from 'next/link';
import type {PortalSession} from '@/auth/portal-api';
import s from './BillingConnected.module.css';
type Scope={identityId:string;accessId:string;companyId:string};
type Row={key:string;name:string;unit:string;date:string;quantity:number;unitTotal:number};
type Invoice={id:number;label:string;state:string;amount:number;reservation:string};
type Workspace={scope:Scope;receiverName:string;currency:string;confirmed:number;used:number;reserved:number;available:number;lines:Row[];invoices:Invoice[];quoteToken:string};
const messages:Record<string,string>={provider_unavailable:'La conexión con depósitos confirmados y entregas aún no está habilitada.',provider_invalid:'Los datos de origen necesitan revisión. No se creó una factura.',unauthenticated:'Tu sesión caducó. Ingresa nuevamente.',forbidden:'Tu acceso no permite esta operación.',scope_mismatch:'Cambió tu acceso o empresa. Ingresa nuevamente.',revision_conflict:'El saldo o los productos cambiaron. Consulta nuevamente antes de crear el borrador.',insufficient_funds:'El importe calculado por Odoo supera el saldo disponible.',quantity_conflict:'Revisa las cantidades disponibles y sus unidades.',operation_blocked:'Odoo bloqueó la operación. Consulta su estado antes de continuar.'};
class ApiError extends Error {constructor(public code:string,public status=0){super(messages[code]??'No se pudo confirmar la operación. Reintenta la misma operación para recuperar su resultado.');}}
const obj=(x:unknown):x is Record<string,unknown>=>!!x&&typeof x==='object'&&!Array.isArray(x);
const finite=(x:unknown):x is number=>typeof x==='number'&&Number.isFinite(x);
function valid(x:unknown):x is Workspace {
 return obj(x)&&obj(x.scope)&&typeof x.receiverName==='string'&&typeof x.currency==='string'&&/^[A-Z]{3}$/.test(x.currency)&&typeof x.quoteToken==='string'&&['confirmed','used','reserved','available'].every(k=>finite(x[k]))&&Array.isArray(x.lines)&&x.lines.every(r=>obj(r)&&['key','name','unit','date'].every(k=>typeof r[k]==='string')&&finite(r.quantity)&&r.quantity>0&&finite(r.unitTotal)&&r.unitTotal>=0)&&Array.isArray(x.invoices)&&x.invoices.every(r=>obj(r)&&Number.isSafeInteger(r.id)&&typeof r.label==='string'&&['draft','cancel'].includes(String(r.state))&&finite(r.amount)&&['reserved','released'].includes(String(r.reservation)));
}
export function BillingConnected({session,enabled=true}:{session:PortalSession;enabled?:boolean}) {
 const scope:Scope={identityId:session.identityId,accessId:session.activeAccess!.id,companyId:session.activeAccess!.companyId!};
 const [recipients,setRecipients]=useState<{id:string;name:string}[]|null>(null),[receiver,setReceiver]=useState('');
 const [from,setFrom]=useState(()=>`${new Date().getFullYear()}-01-01`),[to,setTo]=useState(()=>new Date().toISOString().slice(0,10));
 const [data,setData]=useState<Workspace|null>(null),[quantities,setQuantities]=useState<Record<string,string>>({});
 const [error,setError]=useState(''),[expired,setExpired]=useState(false),[busy,setBusy]=useState(false),[pending,setPending]=useState<Record<string,unknown>|null>(null),[notice,setNotice]=useState(''),[billing,setBilling]=useState(false),[cancel,setCancel]=useState<number|null>(null);
 const lock=useRef(false);
 const same=(value:unknown)=>obj(value)&&value.identityId===scope.identityId&&value.accessId===scope.accessId&&value.companyId===scope.companyId;
 async function request(path:string,body?:Record<string,unknown>){
  if(Date.parse(session.expiresAt)<=Date.now())throw new ApiError('unauthenticated',401);
  const response=await fetch(path,{credentials:'same-origin',cache:'no-store',method:body?'POST':'GET',headers:body?{'Content-Type':'application/json','X-Vafri-CSRF':session.csrfToken}:undefined,body:body?JSON.stringify(body):undefined});
  if(response.status===404)throw new ApiError('provider_unavailable',404);
  const result=await response.json();if(!response.ok)throw new ApiError(result.code,response.status);return result;
 }
 function failure(e:unknown){
  setError(e instanceof ApiError?e.message:'No se pudo confirmar la operación. Reintenta la misma operación para recuperar su resultado.');
  setData(null);
  if(e instanceof ApiError&&e.status>=400&&e.status<500)setPending(null);
  if(e instanceof ApiError&&[401,403].includes(e.status)){setExpired(true);setRecipients(null);}
 }
 async function run(action:()=>Promise<void>){if(lock.current)return;lock.current=true;setBusy(true);setError('');try{await action();}catch(e){failure(e);}finally{lock.current=false;setBusy(false);}}
 async function reload(){
  const value:unknown=await request('/billing-inventory/workspace?'+new URLSearchParams({receiverId:receiver,from,to}));
  if(!valid(value)||!same(value.scope))throw new ApiError('scope_mismatch',403);
  setData(value);setQuantities({});
 }
 async function send(body:Record<string,unknown>){
  setPending(body);
  const result=await request('/billing-inventory/commands',body);
  if(!obj(result)||!Number.isSafeInteger(result.invoiceId)||!['draft','cancel'].includes(String(result.state)))throw new ApiError('invalid_response');
  setPending(null);setCancel(null);setNotice(result.state==='draft'?`Borrador Odoo #${result.invoiceId} creado. Importe reservado.`:`Borrador Odoo #${result.invoiceId} cancelado. Reserva liberada.`);
  await reload();
 }
 const money=(v:number)=>new Intl.NumberFormat('es-MX',{style:'currency',currency:data?.currency??'MXN'}).format(v);
 const selected=data?.lines.filter(l=>Number(quantities[l.key])>0)??[];
 const estimate=selected.reduce((sum,l)=>sum+Number(quantities[l.key])*l.unitTotal,0);
 const invalid=!selected.length||selected.some(l=>!Number.isFinite(Number(quantities[l.key]))||Number(quantities[l.key])>l.quantity);
 function changed(){setData(null);setQuantities({});setNotice('');}
 if(!enabled)return <div className={s.root}>
  <p role="status">Todavía no hay una conexión habilitada con los depósitos confirmados de Cobranza y las entregas con solicitud de origen. No se muestran saldos ni productos de ejemplo.</p>
  <fieldset disabled className={s.filters}>
   <label>RIF o comercializadora<select defaultValue=""><option value="">Pendiente de conexión</option></select></label>
   <label>Desde<input type="date"/></label><label>Hasta<input type="date"/></label>
   <button>Consultar pendientes</button>
  </fieldset>
  <p>Las fechas filtrarán únicamente productos entregados pendientes de facturar, aunque aún no estén pagados.</p>
  <div className={s.metrics}>{['Depósitos confirmados','Usado','Reservado','Disponible'].map(label=><div key={label}><span>{label}</span><strong>—</strong></div>)}</div>
  <p>El disponible será depósitos confirmados menos lo usado y reservado. Crear un borrador reservará su importe; cancelarlo liberará la reserva.</p>
  <button disabled>Crear borrador y reservar</button>
 </div>;
 if(session.activeAccess?.role!=='accounting'||!session.activeAccess.available)return <p>La operación requiere un acceso vigente de Facturación.</p>;
 return <div className={s.root}>
  <p>Selecciona mercancía entregada con solicitud de origen. No necesita estar pagada. El saldo proviene de depósitos confirmados en Cobranza.</p>
  {error&&<p role="alert" className={s.error}>{error}</p>}{expired&&<Link href="/">Volver al acceso</Link>}
  {notice&&<p role="status" className={s.notice}>{notice}</p>}
  {pending&&!busy&&<button onClick={()=>void run(()=>send(pending))}>Reintentar la misma operación</button>}
  {!expired&&<fieldset disabled={busy||!!pending} className={s.filters}>
   <button onClick={()=>void run(async()=>{const result:unknown=await request('/billing-inventory/workspace');if(!obj(result)||!same(result.scope)||!Array.isArray(result.recipients)||!result.recipients.every(r=>obj(r)&&typeof r.id==='string'&&typeof r.name==='string'))throw new ApiError('scope_mismatch',403);setRecipients(result.recipients as {id:string;name:string}[]);})}>Consultar receptores</button>
   {recipients&&<><label>RIF o comercializadora<select value={receiver} onChange={e=>{setReceiver(e.target.value);changed();}}><option value="">Seleccionar receptor</option>{recipients.map(r=><option key={r.id} value={r.id}>{r.name}</option>)}</select></label>
   <label>Desde<input type="date" value={from} onChange={e=>{setFrom(e.target.value);changed();}}/></label><label>Hasta<input type="date" value={to} onChange={e=>{setTo(e.target.value);changed();}}/></label>
   <button disabled={!receiver||!from||!to||from>to} onClick={()=>void run(reload)}>Consultar pendientes</button>{recipients.length===0&&<p>No hay receptores habilitados para este acceso.</p>}</>}
  </fieldset>}
  {busy&&<p role="status">Consultando Odoo…</p>}
  {data&&!expired&&<>
   <p>Las fechas filtran productos; no cambian el saldo. Moneda: {data.currency}.</p>
   <div className={s.metrics}>{[['Depósitos confirmados',data.confirmed],['Usado',data.used],['Reservado',data.reserved],['Disponible',data.available]].map(([label,value])=><div key={label}><span>{label}</span><strong>{money(Number(value))}</strong></div>)}</div>
   <div className={s.tabs}><button onClick={()=>setBilling(false)}>Productos pendientes</button><button onClick={()=>setBilling(true)}>Continuar en Facturación ({data.invoices.length})</button></div>
   {!billing?<>
    {!data.lines.length&&<p>No hay productos pendientes para este receptor y período.</p>}
    {data.lines.map(line=><article className={s.line} key={line.key}><div><h3>{line.name}</h3><p>{line.date} · {line.unit}</p><p>Pendiente: {line.quantity} · Precio con impuestos: {money(line.unitTotal)}</p></div><label>Cantidad<input aria-label={`Cantidad de ${line.name}`} type="number" min="0" max={line.quantity} step="1" inputMode="numeric" value={quantities[line.key]??''} disabled={busy||!!pending} onChange={e=>setQuantities({...quantities,[line.key]:e.target.value})}/></label></article>)}
    <div className={s.summary}><strong>Importe estimado: {money(estimate)}</strong><p>Odoo calcula el total final y verifica el saldo antes de reservar.</p><button disabled={invalid||busy||!!pending} onClick={()=>void run(()=>send({commandId:crypto.randomUUID(),expectedScope:scope,action:'create',receiverId:receiver,from,to,quoteToken:data.quoteToken,lines:selected.map(l=>({key:l.key,quantity:Number(quantities[l.key])}))}))}>Crear borrador y reservar</button></div>
   </>:<>
    <p>Borradores sin timbrar. La edición y confirmación final requieren completar la conexión operativa.</p>
    {!data.invoices.length&&<p>No hay borradores para este receptor.</p>}
    {data.invoices.map(invoice=><article className={s.line} key={invoice.id}><div><h3>Borrador de factura · Odoo #{invoice.id}</h3><p>{invoice.state==='draft'?'Borrador · importe reservado':'Cancelado · reserva liberada'}</p><strong>{money(invoice.amount)}</strong></div>{invoice.state==='draft'&&(cancel===invoice.id?<div><p>¿Cancelar este borrador y liberar su reserva?</p><button disabled={busy||!!pending} onClick={()=>void run(()=>send({commandId:crypto.randomUUID(),expectedScope:scope,action:'cancel',invoiceId:invoice.id}))}>Confirmar cancelación</button><button onClick={()=>setCancel(null)}>Conservar borrador</button></div>:<button disabled={busy||!!pending} onClick={()=>setCancel(invoice.id)}>Cancelar borrador</button>)}</article>)}
   </>}
  </>}
 </div>;
}
