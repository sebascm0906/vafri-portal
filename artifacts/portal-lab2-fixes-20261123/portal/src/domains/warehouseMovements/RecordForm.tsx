'use client';
import {productName} from '../productName';
import {useContext,useEffect,useRef,useState} from 'react';
import {PortalApi,type PortalScope} from '@/auth/portal-api';
import {PortalWorkspaceContext} from '@/auth/portal-workspace-context';
import {MESSAGES,errorMessage,money,quantity} from './contract';
import {clearPending,readPending,savePending,validateCommand,withCommandLock,type Command} from './pending';
import {sendCommand,validProducts,type Product} from './commands';
import s from './WarehouseMovements.module.css';
import {piecesProblem,unitLabel} from '@/lib/pieces';
export type RecordProps={scope:PortalScope;canRecord:boolean;currency:string;warehouses:{id:string;label:string}[];onDone:(message:string)=>void};
const STORAGE_ERROR='No se pudo verificar el registro pendiente en este navegador. No enviaremos otro registro hasta recuperarlo.';

/** Always mounted within the keyed scope: recovery survives capability changes without granting a new capture. */
export function RecordForm({scope,canRecord,currency,warehouses,onDone}:RecordProps){
 const workspace=useContext(PortalWorkspaceContext);
 const [pending,setPending]=useState<string|null>(null),[ready,setReady]=useState(false),[storageError,setStorageError]=useState('');
 const [kind,setKind]=useState<'entry'|'adjustment'|null>(null),[busy,setBusy]=useState(false),[error,setError]=useState('');
 const [warehouseId,setWarehouseId]=useState(warehouses[0]?.id??'');
 const [search,setSearch]=useState(''),[found,setFound]=useState<Product[]|null>(null),[product,setProduct]=useState<Product|null>(null),[searching,setSearching]=useState(false);
 const [amount,setAmount]=useState(''),[sense,setSense]=useState<'add'|'remove'>('remove'),[cost,setCost]=useState('');
 const [supplier,setSupplier]=useState(''),[reference,setReference]=useState(''),[reason,setReason]=useState('');
 const mounted=useRef(false),searchEpoch=useRef(0),searchController=useRef<AbortController|null>(null);
 const eligible=useRef({canRecord,warehouses});
 useEffect(()=>{eligible.current={canRecord,warehouses};},[canRecord,warehouses]);
 useEffect(()=>{
  mounted.current=true;
  const read=()=>{try{setPending(readPending(scope));setStorageError('');}catch{setStorageError(STORAGE_ERROR);}setReady(true);};
  read();window.addEventListener('storage',read);
  return()=>{mounted.current=false;searchController.current?.abort();window.removeEventListener('storage',read);};
 },[scope]);
 const blockNavigation=workspace?.setPending;
 useEffect(()=>{blockNavigation?.(busy||pending!==null);return()=>blockNavigation?.(false);},[busy,pending,blockNavigation]);
 const allowed=canRecord&&warehouses.length>0;
 function open(next:'entry'|'adjustment'){
  if(!allowed||!ready||pending||storageError)return;
  setWarehouseId(warehouses[0].id);setKind(next);setError('');setProduct(null);setFound(null);setSearch('');setAmount('');setCost('');setSupplier('');setReference('');setReason('');setSense('remove');
 }
 async function find(){
  if(search.trim().length<2||searching||!allowed)return;
  searchController.current?.abort();const controller=new AbortController();searchController.current=controller;const epoch=++searchEpoch.current;
  setSearching(true);setError('');setFound(null);
  try{
   const r=await fetch('/portal/warehouse-movements/products?'+new URLSearchParams({q:search.trim()}),{credentials:'same-origin',cache:'no-store',signal:AbortSignal.any([controller.signal,AbortSignal.timeout(30000)]),headers:{'X-Vafri-Company':scope.companyId,'X-Vafri-Identity':scope.identityId,'X-Vafri-Access':scope.accessId}});
   const v:unknown=await r.json();if(!mounted.current||epoch!==searchEpoch.current||controller.signal.aborted)return;
   if(!r.ok)throw Error(r.status===401||r.status===403?MESSAGES.forbidden:'No se pudo buscar el producto. Intenta nuevamente.');
   const parsed=validProducts(v,scope);if(!parsed)throw Error('No se pudo validar el alcance de la búsqueda.');setFound(parsed);
  }catch(e){if(mounted.current&&epoch===searchEpoch.current&&!controller.signal.aborted)setError(e instanceof Error?e.message:'No se pudo buscar el producto.');}
  finally{if(mounted.current&&epoch===searchEpoch.current&&!controller.signal.aborted)setSearching(false);}
 }
 const n=Number(amount),c=cost.trim()===''?0:Number(cost);
 const valid=allowed&&warehouses.some(w=>w.id===warehouseId)&&!!product&&Number.isFinite(n)&&Number.isInteger(n)&&n>0&&n<1e9
  &&Math.abs(n/product.uomRounding-Math.round(n/product.uomRounding))<1e-7&&reason.trim().length<=1000
  &&(kind==='entry'?Number.isFinite(c)&&c>=0&&c<1e9&&!!supplier.trim()&&supplier.trim().length<=120&&!!reference.trim()&&reference.trim().length<=120:!!reason.trim());
 async function submit(recover=false){
  if(busy||storageError||!ready||(!recover&&!valid))return;
  setBusy(true);setError('');
  try{
   await withCommandLock(scope,async()=>{
    if(!mounted.current)return;
    let payload=readPending(scope);
    if(recover&&!payload){setPending(null);return;}
    if(!recover&&payload){setPending(payload);throw Error('Hay un registro pendiente. Recupéralo antes de capturar otro.');}
    const session=await new PortalApi().restore();
    if(!mounted.current)return;
    const active=session.activeAccess;
    const companyAllowed=active&&('companyId' in active&&active.companyId===scope.companyId||active.companies?.some(c=>c.id===scope.companyId));
    if(session.identityId!==scope.identityId||active?.id!==scope.accessId||!['management','submanagement'].includes(active?.role??'')||!companyAllowed)throw Error(MESSAGES.forbidden);
    if(!payload){
     if(!eligible.current.canRecord||!eligible.current.warehouses.some(w=>w.id===warehouseId)||!product||!kind)throw Error(MESSAGES.forbidden);
     const base={requestId:crypto.randomUUID(),warehouseId,productId:product.id,quantity:kind==='adjustment'&&sense==='remove'?-n:n,reason:reason.trim(),expectedScope:{identityId:scope.identityId,accessId:scope.accessId,companyId:scope.companyId}};
     const command:Command=kind==='entry'?{...base,action:'entry',unitCost:c,supplier:supplier.trim(),reference:reference.trim()}:{...base,action:'adjustment'};
     payload=JSON.stringify(command);savePending(scope,payload);setPending(payload);
    }
    const outcome=await sendCommand(scope,payload,session.csrfToken);
    if(!mounted.current)return;
    if(outcome.status==='confirmed'){
     clearPending(scope,payload);setPending(null);setKind(null);
     onDone(`${outcome.record.action==='entry'?'Entrada registrada':'Ajuste registrado'}: ${quantity(outcome.record.quantity)} ${unitLabel(outcome.record.uom)} de ${productName(outcome.record.productName)}.`);
    }else if(outcome.status==='rejected'){
     clearPending(scope,payload);setPending(null);setKind(null);setError(errorMessage(outcome.code,'El registro fue rechazado sin modificar existencias.'));
    }else setError(errorMessage(outcome.code,'No se confirmó el resultado. Conservamos el registro; reintenta el mismo para recuperarlo.'));
   });
  }catch(e){if(mounted.current){
   try{setPending(readPending(scope));}catch{setStorageError(STORAGE_ERROR);}
   setError(e instanceof Error&&Object.values(MESSAGES).includes(e.message)?e.message:'No se confirmó el resultado. Conservamos el registro pendiente para evitar duplicados.');
  }}finally{if(mounted.current)setBusy(false);}
 }
 if(!ready)return <p role="status">Consultando registro pendiente…</p>;
 if(storageError)return <p role="alert" className={s.error}>{storageError}</p>;
 if(pending){
  const cmd=validateCommand(pending,scope);
  return <section className={s.record} aria-label="Registro pendiente"><h2>Registro pendiente de confirmar</h2>
   <p>{cmd.action==='entry'?'Entrada de proveedor':'Ajuste de inventario'} · {quantity(cmd.quantity)} unidades. El resultado se recuperará con el mismo identificador; no captures otro registro para sustituirlo.</p>
   {error&&<p role="alert" className={s.error}>{error}</p>}
   <button type="button" disabled={busy} onClick={()=>void submit(true)}>{busy?'Recuperando…':'Reintentar el mismo registro'}</button>
  </section>;
 }
 if(!allowed)return null;
 if(!kind)return <div className={s.actions}><button type="button" onClick={()=>open('entry')}>Registrar entrada</button><button type="button" onClick={()=>open('adjustment')}>Registrar ajuste</button>{error&&<p role="alert" className={s.error}>{error}</p>}</div>;
 return <section className={s.record} aria-label={kind==='entry'?'Registrar entrada':'Registrar ajuste'}>
  <h2>{kind==='entry'?'Registrar entrada de proveedor':'Registrar ajuste de inventario'}</h2>
  <p>El registro modifica la existencia de la bodega seleccionada y conserva tu nombre y el motivo.</p>
  <form onSubmit={e=>{e.preventDefault();void submit();}}>
   <fieldset disabled={busy} className={s.recordGrid}>
    <label>Bodega<select value={warehouseId} onChange={e=>setWarehouseId(e.target.value)} required>{warehouses.map(w=><option key={w.id} value={w.id}>{w.label}</option>)}</select></label>
    <div className={s.productPick}><label>Buscar producto<input type="search" value={product?product.name:search} maxLength={120} onChange={e=>{++searchEpoch.current;searchController.current?.abort();setSearching(false);setProduct(null);setFound(null);setSearch(e.target.value);}}/></label>
     {!product&&<button type="button" className={s.secondary} disabled={searching||search.trim().length<2} onClick={()=>void find()}>{searching?'Buscando…':'Buscar'}</button>}
    </div>
    {!product&&found&&<ul className={s.found} aria-label="Productos encontrados">{found.length?found.map(p=><li key={p.id}><button type="button" onClick={()=>{setProduct(p);setCost(String(p.standardPrice));setFound(null);}}>{p.name} · {unitLabel(p.uom)}</button></li>):<li>Sin productos para esta búsqueda.</li>}</ul>}
    {kind==='adjustment'&&<label>Movimiento<select value={sense} onChange={e=>setSense(e.target.value as 'add'|'remove')}><option value="remove">Restar (salida)</option><option value="add">Sumar (entrada)</option></select></label>}
    <label>Cantidad{product?` (${unitLabel(product.uom)})`:''}<input type="number" inputMode="numeric" min={1} step={1} value={amount} onChange={e=>setAmount(e.target.value)} required/></label>{amount.trim()&&piecesProblem(amount)&&<span role="alert">{piecesProblem(amount)}</span>}
    {kind==='entry'&&<><label>Costo unitario ({currency}, sin IVA)<input type="number" min={0} step="any" value={cost} onChange={e=>setCost(e.target.value)}/></label>
     <label>Proveedor<input value={supplier} maxLength={120} onChange={e=>setSupplier(e.target.value)} required/></label>
     <label>Factura o remisión<input value={reference} maxLength={120} onChange={e=>setReference(e.target.value)} required/></label></>}
    <label className={s.wide}>{kind==='entry'?'Notas (opcional)':'Motivo del ajuste'}<textarea value={reason} maxLength={1000} onChange={e=>setReason(e.target.value)} required={kind==='adjustment'}/></label>
   </fieldset>
   {kind==='entry'&&valid&&<p>Valor de la entrada: <strong>{money(n*c,currency)}</strong></p>}
   {error&&<p role="alert" className={s.error}>{error}</p>}
   <div className={s.actions}><button type="button" className={s.secondary} disabled={busy} onClick={()=>setKind(null)}>Cancelar</button>
    <button disabled={!valid||busy}>{busy?'Registrando…':kind==='entry'?'Confirmar entrada':'Confirmar ajuste'}</button></div>
  </form>
 </section>;
}
