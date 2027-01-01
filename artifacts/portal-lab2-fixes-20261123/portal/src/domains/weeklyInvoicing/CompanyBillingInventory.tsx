'use client';
import {useContext,useEffect,useState} from 'react';
import {PortalScopeContext} from '@/auth/PortalGuard';
import type {PortalScope} from '@/auth/portal-api';
import {DraftDocument} from './DraftDocument';
import {BillingInventory} from './BillingInventory';
import {ConfirmStamp} from './ConfirmStamp';
import s from './CompanyBillingInventory.module.css';
type Draft={id:number;label:string;customer:string;origin:string;amount:number;currency:string;state:'draft';date:string|null};
type Workspace={scope:PortalScope;companyName:string;issuerRole:string;invoices:Draft[];total:number;truncated:boolean};
const obj=(v:unknown):v is Record<string,unknown>=>!!v&&typeof v==='object';
export function parseCompanyDrafts(v:unknown,scope:PortalScope):Workspace{
 if(!obj(v)||!obj(v.scope)||!['identityId','accessId','companyId'].every(k=>v.scope&&obj(v.scope)&&v.scope[k]===scope[k as keyof PortalScope])||typeof v.companyName!=='string'||typeof v.issuerRole!=='string'||!Number.isSafeInteger(v.total)||Number(v.total)<0||typeof v.truncated!=='boolean'||!Array.isArray(v.invoices)||v.invoices.length>200||!v.invoices.every(i=>obj(i)&&Number.isSafeInteger(i.id)&&Number(i.id)>0&&['label','customer','origin','currency'].every(k=>typeof i[k]==='string')&&i.state==='draft'&&typeof i.amount==='number'&&Number.isFinite(i.amount)&&(i.date===null||typeof i.date==='string')))throw new Error('No se pudo validar la empresa o los borradores recibidos.');
 return v as unknown as Workspace;
}
/** `canConfirm`: only Facturación confirms and stamps; Gerencia and Subgerencia consult and prepare. */
export function CompanyBillingInventory({canConfirm=false}:{canConfirm?:boolean}){
 const scope=useContext(PortalScopeContext);
 return scope?<CompanyDrafts key={`${scope.identityId}:${scope.accessId}:${scope.companyId}`} canConfirm={canConfirm}/>:null;
}
function CompanyDrafts({canConfirm}:{canConfirm:boolean}){
 const scope=useContext(PortalScopeContext);
 const [data,setData]=useState<Workspace|null>(null),[error,setError]=useState(''),[reload,setReload]=useState(0),[search,setSearch]=useState('');
 const [mode,setMode]=useState<'drafts'|'prepare'|'confirm'>('drafts');
 useEffect(()=>{if(!scope)return;let live=true;
  fetch('/billing-inventory/drafts',{credentials:'same-origin',cache:'no-store'}).then(async r=>{if(!r.ok)throw Error(r.status===403?'Tu acceso no permite consultar el inventario de facturación de esta empresa.':'No se pudo consultar el inventario de facturación.');return parseCompanyDrafts(await r.json(),scope);}).then(v=>{if(live)setData(v);}).catch(e=>{if(live)setError(e instanceof Error?e.message:'No se pudo consultar.');});return()=>{live=false;};
 },[scope,reload]);
 const current=data&&scope&&data.scope.companyId===scope.companyId&&data.scope.identityId===scope.identityId&&data.scope.accessId===scope.accessId?data:null;
 const rows=current?.invoices.filter(i=>`${i.label} ${i.customer} ${i.origin}`.toLocaleLowerCase('es-MX').includes(search.toLocaleLowerCase('es-MX')))??[];
 return <section className={s.page} aria-label="Inventario de facturación"><header className={s.header}><div><h1>Inventario de facturación</h1><p>{current?current.companyName:'Empresa seleccionada'} · Facturas pendientes de confirmar</p></div><button onClick={()=>{setData(null);setError('');setReload(n=>n+1);}}>Actualizar</button></header>
  {error&&<p role="alert" className={s.error}>{error}</p>}{!current&&!error&&<p role="status">Consultando borradores…</p>}
  {current&&<>
   {(current.issuerRole==='vafri'||canConfirm)&&<div className={s.tabs}><button aria-pressed={mode==='drafts'} onClick={()=>setMode('drafts')}>Borradores ({current.total})</button>{current.issuerRole==='vafri'&&<button aria-pressed={mode==='prepare'} onClick={()=>setMode('prepare')}>Preparar facturación a receptores</button>}{canConfirm&&<button aria-pressed={mode==='confirm'} onClick={()=>setMode('confirm')}>Confirmar y timbrar</button>}</div>}
   {mode==='confirm'&&canConfirm&&scope?<ConfirmStamp scope={scope} onChanged={()=>setReload(n=>n+1)}/>:mode==='prepare'&&current.issuerRole==='vafri'?<BillingInventory/>:<>
    <label className={s.search}>Buscar en los borradores consultados<input type="search" value={search} onChange={e=>setSearch(e.target.value)} placeholder="Cliente, documento u origen"/></label>
    <p className={s.count}>{current.total} borradores{current.truncated?' · Mostrando los primeros 200. Consulta el resto en Odoo.':''}</p>
    {rows.length?<ul className={s.list}>{rows.map(i=><li key={i.id}><div><strong>{i.customer}</strong><span>{i.label} · Odoo #{i.id}</span>{i.origin&&<span>{i.origin}</span>}</div><span>{i.date?i.date.split('-').reverse().join('/'):'Sin fecha'}</span><strong className={s.amount}>{new Intl.NumberFormat('es-MX',{style:'currency',currency:i.currency}).format(i.amount)}</strong><span className={s.badge}>Borrador</span>{scope&&<DraftDocument scope={scope} invoiceId={i.id}/>}</li>)}</ul>:<p className={s.empty}>{search?'No hay coincidencias con esta búsqueda.':'Esta empresa no tiene facturas en borrador dentro de tu alcance autorizado.'}</p>}
   </>}
  </>}
 </section>;
}
