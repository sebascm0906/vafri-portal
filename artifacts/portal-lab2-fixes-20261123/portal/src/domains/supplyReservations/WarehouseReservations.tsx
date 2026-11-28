'use client';
import {useEffect,useRef,useState} from 'react';
import {CARRIERS,type Carrier,parseProducts,ReservationAccessError,type ReservationScope,type Reservation,type Fraction,type Product,type ReservationLine} from './contract';
import {reservationRequest} from './client';
import type {Command} from './Workspace';
import {stateLabel} from './VendorRequests';
import req from './Requests.module.css';
import {Clave,FolioBar,Track,qty,when} from './Slip';
export function WarehouseReservations({scope,capabilities,rows,command,disabled,onDenied}:{scope:ReservationScope;capabilities:string[];rows:Reservation[];command:Command;disabled:boolean;onDenied:()=>void}){
 // Owner 2026-11-28: see which requests go by Paquete Express, Tres Guerras or in the truck.
 const [shipping,setShipping]=useState<'all'|'truck'|Carrier|'parcel'>('all');
 const kind=(r:Reservation)=>r.fulfillment!=='parcel'?'truck':(r.carrier??'parcel');
 const shown=shipping==='all'?rows:rows.filter(r=>kind(r)===shipping);
 const counts=(k:string)=>rows.filter(r=>kind(r)===k).length;
 return <section className={req.stack} aria-label="Solicitudes de tus bodegas"><p className={req.intro}>Guardar un borrador no mueve inventario. La confirmación final ajusta la reserva y hace el traslado una sola vez; el vendedor no tiene que aceptar nada.</p>
  {rows.some(r=>r.fulfillment==='parcel')&&<label className={req.field}>Envío<select value={shipping} onChange={e=>setShipping(e.target.value as typeof shipping)}>
   <option value="all">Todas ({rows.length})</option><option value="truck">Camioneta ({counts('truck')})</option>
   {(Object.keys(CARRIERS) as Carrier[]).map(k=><option key={k} value={k}>{CARRIERS[k]} ({counts(k)})</option>)}
   {counts('parcel')>0&&<option value="parcel">Paquetería sin elegir ({counts('parcel')})</option>}</select></label>}
  {!shown.length?<p className={req.empty}>{rows.length?'No hay solicitudes con ese envío.':'No hay solicitudes para tus bodegas autorizadas. Las nuevas aparecen aquí en cuanto un vendedor las envía.'}</p>:<ul className={req.requests}>{shown.map(r=><li key={r.requestId} className={req.request} data-state={r.state}>
  <div className={req.requestTop}><h2 className={req.requestTitle}>{r.routeName}</h2><p>{r.purpose==='resupply'?'Resurtido de camioneta':`Para ${r.customerName}, ${r.fulfillment==='parcel'?`por ${r.carrier?CARRIERS[r.carrier]:'paquetería'}`:'en la camioneta'}`}{r.createdAt?`, ${when(r.createdAt)}`:''}</p></div>
  <Track state={r.state}/>
  {r.fractions.map(f=><Draft key={`${r.requestId}:${f.linkId}:${f.revision}`} scope={scope} request={r} fraction={f} capabilities={capabilities} command={command} disabled={disabled} onDenied={onDenied}/>)}
  <FolioBar scope={scope} request={r}/>
 </li>)}</ul>}</section>;
}
function Draft({scope,request:r,fraction:f,capabilities,command,disabled,onDenied}:{scope:ReservationScope;request:Reservation;fraction:Fraction;capabilities:string[];command:Command;disabled:boolean;onDenied:()=>void}){
 const [lines,setLines]=useState(f.draftLines.map(l=>({...l,input:String(l.quantity),reason:l.reason??''}))),[query,setQuery]=useState(''),[products,setProducts]=useState<Product[]>([]),[review,setReview]=useState(false),[error,setError]=useState(''),[dirty,setDirty]=useState(false);
 // A renewed session expiry must not reload the product list while Almacén is typing.
 const live=useRef(scope);live.current=scope;const scopeKey=JSON.stringify({...scope,expiresAt:0});
 useEffect(()=>{if(!f.canDraft)return;let active=true;const abort=new AbortController();const timer=setTimeout(()=>{void reservationRequest(live.current,`warehouse/products?linkId=${f.linkId}&after=0&limit=50&q=${encodeURIComponent(query)}`,undefined,abort.signal).then(v=>{const p=parseProducts(v,live.current);if(active)setProducts(p.items);}).catch(e=>{if(active){if(e instanceof ReservationAccessError)onDenied();else setError('No se pudieron consultar productos autorizados para esta fracción.');}});},180);return()=>{active=false;clearTimeout(timer);abort.abort();};},[query,f.canDraft,f.linkId,scopeKey]);
 const body={requestId:r.requestId,assignmentId:r.assignmentId,linkId:f.linkId,revision:f.revision};
 async function save(){setError('');if(lines.some(l=>!l.input||!Number.isFinite(Number(l.input))||Number(l.input)<0||Math.abs(Number(l.input)/l.rounding-Math.round(Number(l.input)/l.rounding))>1e-6||((f.draftLines.find(x=>x.productId===l.productId)?.quantity!==Number(l.input)||!Number(l.input))&&!l.reason.trim()))){setError('Revisa las cantidades y unidades. Cada cambio o retiro necesita motivo.');return;}await command('warehouse/draft',{...body,lines:lines.map(l=>({productId:l.productId,quantity:Number(l.input),reason:l.reason.trim()}))});}
 const allZero=f.draftLines.every(l=>l.quantity===0);
 const block=f.blockingReason?blockingLabel(f.blockingReason):null;
 const changed=(l:{productId:number;input:string})=>f.draftLines.find(x=>x.productId===l.productId)?.quantity!==Number(l.input)||!Number(l.input);
 return <section aria-label={f.physicalWarehouseName} className={req.fraction}>
 <div className={req.fractionHead}><h3>{f.physicalWarehouseName}</h3><span className={req.chip} data-state={f.state}>{stateLabel[f.state]}</span></div>
 <p className={req.note}>Sale hacia {f.destination?.name??'un destino sin configuración válida'}. Revisión {f.revision}.</p>
 {block&&<p role="alert" className={req.error}>{block}</p>}
 {f.finalLines?<><table className={req.table}><thead><tr><th scope="col">Producto</th><th scope="col">Surtido</th></tr></thead><tbody>{f.finalLines.map(l=><tr key={l.productId}><th scope="row"><Clave name={l.productName} code={l.productCode}/></th><td>{qty(l.quantity)} <span className={req.uom}>{l.uom}</span></td></tr>)}</tbody></table><p className={req.note}>{f.pickingId?`Movimiento confirmado por Almacén #${f.pickingId}`:'Fracción finalizada sin traslado.'}</p></>:<>
 {!(f.canDraft&&capabilities.includes('supply.draft'))&&<table className={req.table}><thead><tr><th scope="col">Producto</th><th scope="col">Pedido</th></tr></thead><tbody>{f.originalLines.map(l=><tr key={l.productId}><th scope="row"><Clave name={l.productName} code={l.productCode}/></th><td>{qty(l.quantity)} <span className={req.uom}>{l.uom}</span></td></tr>)}</tbody></table>}
 {f.canStart&&capabilities.includes('supply.start')&&<button type="button" className={req.submit} disabled={disabled} onClick={()=>void command('warehouse/start',body)}>Comenzar preparación</button>}
 {f.canDraft&&capabilities.includes('supply.draft')&&<fieldset className={req.form} disabled={disabled||review}><legend className={req.legend}>Borrador: no mueve inventario</legend>
  <ul className={req.slipLines}>{lines.map((l,i)=>{const orig=f.originalLines.find(x=>x.productId===l.productId);return <li key={l.productId} className={req.draftLine} data-changed={changed(l)||undefined}>
   <div className={req.product}><Clave name={l.productName} code={l.productCode}/><span className={req.uom}>{orig?`Pidió ${qty(orig.quantity)} ${l.uom}`:`Agregado por Almacén, ${l.uom}`}</span></div>
   <input className={req.draftQty} aria-label={`${l.productName} · ${l.uom}`} type="number" inputMode="decimal" min="0" step={l.rounding} value={l.input} onChange={e=>{setDirty(true);setLines(old=>old.map((x,j)=>i===j?{...x,input:e.target.value}:x));}}/>
   <input className={req.reason} aria-label={`Motivo de ajuste de ${l.productName}`} placeholder="Motivo, si cambias la cantidad" value={l.reason} maxLength={500} onChange={e=>{setDirty(true);setLines(old=>old.map((x,j)=>i===j?{...x,reason:e.target.value}:x));}}/>
  </li>;})}</ul>
  <p className={req.note}>Para retirar un producto, captura cero y el motivo. Los productos originales quedan en la auditoría.</p>
  <label className={req.field}>Agregar producto autorizado<input value={query} maxLength={100} placeholder="Nombre o clave" onChange={e=>setQuery(e.target.value)}/></label>
  {query.trim()&&<ul className={req.addList}>{products.filter(p=>!lines.some(l=>l.productId===p.id)).slice(0,8).map(p=><li key={p.id}><div className={req.product}><Clave name={p.name} code={p.code}/><span className={req.uom}>{p.uom}</span></div><button type="button" className={req.quiet} aria-label={`Agregar ${p.name}`} onClick={()=>{setDirty(true);setLines(old=>[...old,{productId:p.id,productName:p.name,productCode:p.code,uom:p.uom,uomId:0,rounding:p.rounding,quantity:0,input:'',reason:''}]);}}>Agregar</button></li>)}</ul>}
  <button type="button" className={req.secondary} onClick={()=>void save()}>Guardar borrador sin movimiento</button>
 </fieldset>}
 {(f.state==='preparing'||f.canConfirm||!!f.blockingReason)&&<button type="button" className={req.submit} disabled={disabled||dirty||!f.canConfirm||!capabilities.includes('supply.confirm')} onClick={()=>setReview(true)}>Revisar confirmación final</button>}{dirty&&<p className={req.note}>Guarda el borrador y revisa la versión del servidor antes de confirmar.</p>}
 {review&&<section role="region" aria-label="Revisión final" className={req.review}><h4>{allZero?'Liberar reserva sin traslado':'Confirmar movimiento real'}</h4><p>Desde {f.physicalWarehouseName} hacia {f.destination?.name}. Revisión {f.revision}.</p><table className={req.table}><tbody>{f.draftLines.map(l=><tr key={l.productId}><th scope="row"><Clave name={l.productName} code={l.productCode}/>{l.reason&&<span className={req.uom}>{l.reason}</span>}</th><td>{qty(l.quantity)} <span className={req.uom}>{l.uom}</span></td></tr>)}</tbody></table><p>{allZero?'Esta confirmación libera la reserva de esta fracción, sin mover mercancía.':'Esta confirmación ajustará la reserva y moverá estas cantidades definitivas. No requiere aceptación del vendedor.'}{r.fulfillment==='parcel'?' La salida no confirma recepción del cliente.':''}</p><div className={req.reviewActions}><button type="button" className={req.submit} disabled={disabled||!f.canConfirm} onClick={()=>void command('warehouse/confirm',body)}>{allZero?'Confirmar liberación sin traslado':'Confirmar y mover mercancía'}</button><button type="button" className={req.secondary} disabled={disabled} onClick={()=>setReview(false)}>Volver al borrador</button></div></section>}
 </>}{error&&<p role="alert" className={req.error}>{error}</p>}</section>;
}
export function blockingLabel(code:string){return ({draft_configuration_required:'Falta configuración para confirmar el movimiento. Revisa el destino y las reglas de almacén.',forbidden:'El permiso vigente no permite confirmar esta fracción.',invalid_state:'El estado actual no permite confirmar.'} as Record<string,string>)[code]??`Confirmación bloqueada: ${code}`;}
