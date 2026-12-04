'use client';
import {useContext,useEffect,useRef,useState} from 'react';
import {PortalScopeContext} from '@/auth/PortalGuard';
import {parsePortalSession,type PortalScope} from '@/auth/portal-api';
import {money} from './contract';
import styles from '../fiscal/FiscalAssignment.module.css';
import s from './BillingInventory.module.css';
import {describeQuantityDetail,isWholePieces} from '@/lib/pieces';

/**
 * «Inventario Facturación» (owner 2026-11-28): Facturación decides what Vafri invoices to each
 * internal RIF and to Fricciones. It lists goods delivered and not yet invoiced to that recipient
 * (paid or not) at Lista A minus the recipient's discount; the chosen quantities become one draft
 * invoice in Odoo, and cancelling the draft releases them. Only the issuing company (Vafri).
 */
type Recipient={id:string;name:string;discountConfigured:boolean};
type Line={key:string;order:string;customer:string;name:string;unit:string;date:string;quantity:number;unitTotal:number|null};
type Invoice={id:number;label:string;state:string;amount:number;date:string};
type Workspace={receiverName:string;currency:string;discount:string|null;lines:Line[];invoices:Invoice[];quoteToken:string};
const MESSAGES:Record<string,string>={company_not_issuer:'Inventario Facturación es de Vafri: elige la pestaña Vafri.',discount_missing:'Este receptor no tiene descuento de compra configurado; no se puede facturar.',
 quantity_exceeds_pending:'La cantidad supera lo pendiente. Consulta de nuevo.',stale_revision:'Los pendientes cambiaron mientras capturabas. Consulta de nuevo antes de crear el borrador.',
 invalid_state:'El borrador ya no se puede cancelar (no está en borrador).',forbidden:'Tu acceso no permite esta operación.',unauthenticated:'Tu sesión venció. Ingresa nuevamente.'};
class ApiError extends Error{constructor(public code:string,detail?:unknown){super(describeQuantityDetail(detail)??MESSAGES[code]??'No se pudo completar la operación. Intenta de nuevo.');}}
const obj=(x:unknown):x is Record<string,unknown>=>!!x&&typeof x==='object'&&!Array.isArray(x);
const sameScope=(v:unknown,scope:PortalScope)=>obj(v)&&v.identityId===scope.identityId&&v.accessId===scope.accessId&&v.companyId===scope.companyId;
async function call(path:string,scope:PortalScope,body?:Record<string,unknown>){
 let csrf:string|undefined;
 if(body){const r=await fetch('/portal/session',{credentials:'same-origin',cache:'no-store'});if(!r.ok)throw new ApiError('unauthenticated');csrf=parsePortalSession(await r.json()).csrfToken;}
 const r=await fetch(path,{credentials:'same-origin',cache:'no-store',method:body?'POST':'GET',headers:body?{'Content-Type':'application/json','X-Vafri-CSRF':csrf!}:undefined,body:body?JSON.stringify({...body,expectedScope:scope}):undefined});
 const v:unknown=await r.json().catch(()=>null);
 if(!r.ok)throw new ApiError(obj(v)&&typeof v.code==='string'?v.code:'service_unavailable',obj(v)?v.detail:undefined);
 return v;
}
export function BillingInventory(){
 const scope=useContext(PortalScopeContext);
 const [recipients,setRecipients]=useState<Recipient[]|null>(null),[receiver,setReceiver]=useState('');
 const [from,setFrom]=useState(''),[to,setTo]=useState('');
 const [data,setData]=useState<Workspace|null>(null),[quantities,setQuantities]=useState<Record<string,string>>({});
 const [error,setError]=useState(''),[notice,setNotice]=useState(''),[busy,setBusy]=useState(false);
 const lock=useRef(false);
 useEffect(()=>{if(!scope)return;let live=true;setRecipients(null);setError('');
  call('/billing-inventory/recipients',scope).then(v=>{if(!live)return;if(!obj(v)||!sameScope(v.scope,scope)||!Array.isArray(v.recipients))throw new ApiError('invalid_response');setRecipients(v.recipients as Recipient[]);})
   .catch(e=>{if(live)setError(e instanceof Error?e.message:String(e));});return()=>{live=false;};},[scope]);
 async function run(action:()=>Promise<void>){if(lock.current)return;lock.current=true;setBusy(true);setError('');try{await action();}catch(e){setError(e instanceof Error?e.message:String(e));}finally{lock.current=false;setBusy(false);}}
 async function load(){if(!scope||!receiver)return;const q=new URLSearchParams({receiverId:receiver,...(from?{from}:{}),...(to?{to}:{})});
  const v=await call('/billing-inventory/workspace?'+q,scope);if(!obj(v)||!sameScope(v.scope,scope)||!Array.isArray(v.lines)||!Array.isArray(v.invoices))throw new ApiError('invalid_response');
  setData(v as unknown as Workspace);setQuantities({});}
 if(!scope)return null;
 const selected=data?.lines.filter(l=>Number(quantities[l.key])>0)??[];
 const invalid=!selected.length||selected.some(l=>!isWholePieces(quantities[l.key])||Number(quantities[l.key])>l.quantity)||!data?.discount;
 const estimate=selected.reduce((sum,l)=>sum+Number(quantities[l.key])*(l.unitTotal??0),0);
 return <section className={styles.page} aria-label="Inventario Facturación">
  <h2>Inventario Facturación</h2>
  <p>Elige qué factura Vafri a cada RIF y a Fricciones. Aparece la mercancía entregada que aún no se le ha facturado a ese receptor, esté pagada o no, a Lista A menos su descuento. Lo que elijas se convierte en un borrador en Odoo; si lo cancelas, la mercancía vuelve a quedar pendiente.</p>
  {error&&<p role="alert" className={s.error}>{error}</p>}{notice&&<p role="status" className={s.notice}>{notice}</p>}
  {!recipients&&!error&&<p role="status">Consultando receptores…</p>}
  {recipients&&<div className={s.filters}>
   <label>Receptor<select value={receiver} onChange={e=>{setReceiver(e.target.value);setData(null);setNotice('');}}><option value="">Elige RIF o Fricciones</option>{recipients.map(r=><option key={r.id} value={r.id}>{r.name}{r.discountConfigured?'':' (sin descuento configurado)'}</option>)}</select></label>
   <label>Entregado desde<input type="date" value={from} onChange={e=>{setFrom(e.target.value);setData(null);}}/></label>
   <label>Hasta<input type="date" value={to} onChange={e=>{setTo(e.target.value);setData(null);}}/></label>
   <button type="button" disabled={!receiver||busy||(!!from&&!!to&&from>to)} onClick={()=>void run(load)}>Consultar pendientes</button>
  </div>}
  {busy&&<p role="status">Consultando Odoo…</p>}
  {data&&<>
   <h3>{data.receiverName}{data.discount?` · Lista A − ${data.discount} %`:' · sin descuento configurado'}</h3>
   {!data.lines.length?<p className={s.empty}>No hay mercancía entregada pendiente de facturar a este receptor{from||to?' en esas fechas':''}.</p>:
   <ul className={s.lines}>{data.lines.map(l=><li key={l.key}><div><strong>{l.name}</strong><span>{l.order} · {l.customer} · entregado {l.date.split('-').reverse().join('/')}</span>
    <span>Pendiente: {l.quantity} {l.unit}{l.unitTotal!==null?` · ${money(l.unitTotal)} c/u con IVA`:''}</span></div>
    <label>Cantidad<input type="number" inputMode="numeric" min={0} max={l.quantity} step={1} aria-label={`Cantidad a facturar de ${l.name} (${l.order})`} value={quantities[l.key]??''} onChange={e=>setQuantities(q=>({...q,[l.key]:e.target.value}))}/></label>
    <button type="button" className={s.all} onClick={()=>setQuantities(q=>({...q,[l.key]:String(l.quantity)}))}>Todo</button></li>)}</ul>}
   {data.lines.length>0&&<div className={s.summary}><strong>Estimado: {money(estimate)}</strong><span>Odoo calcula el total final con impuestos al crear el borrador.</span>
    <button type="button" disabled={invalid||busy} onClick={()=>void run(async()=>{const v=await call('/billing-inventory/commands',scope,{operationId:crypto.randomUUID(),action:'create',receiverId:receiver,quoteToken:data.quoteToken,lines:selected.map(l=>({key:l.key,quantity:Number(quantities[l.key])}))});
     if(!obj(v)||typeof v.invoiceId!=='number')throw new ApiError('invalid_response');setNotice(`Borrador Odoo #${v.invoiceId} creado por ${money(Number(v.amount))}. Facturación lo confirma y timbra.`);await load();})}>Crear borrador de factura</button></div>}
   <h3>Borradores de este receptor</h3>
   {!data.invoices.length?<p className={s.empty}>Todavía no hay facturas creadas desde aquí.</p>:
   <ul className={s.lines}>{data.invoices.map(i=><li key={i.id}><div><strong>{i.label} · Odoo #{i.id}</strong><span>{i.state==='draft'?'Borrador':i.state==='posted'?'Confirmada':'Cancelada'} · {money(i.amount)} · {i.date.split('-').reverse().join('/')}</span></div>
    {i.state==='draft'&&<button type="button" className={s.cancel} disabled={busy} onClick={()=>void run(async()=>{await call('/billing-inventory/commands',scope,{operationId:crypto.randomUUID(),action:'cancel',invoiceId:i.id});setNotice(`Borrador Odoo #${i.id} cancelado; la mercancía vuelve a pendientes.`);await load();})}>Cancelar borrador</button>}</li>)}</ul>}
  </>}
 </section>;
}
