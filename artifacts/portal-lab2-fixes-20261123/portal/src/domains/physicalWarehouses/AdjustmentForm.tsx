'use client';
import {useRef,useState} from 'react';
import {PortalApi,type PortalScope} from '@/auth/portal-api';
import {validateCount} from './adjustment';
import type {StockRow} from './contract';
import styles from './PhysicalWarehouses.module.css';
import {productName} from '../productName';
import {describeQuantityDetail,unitLabel} from '@/lib/pieces';
export function AdjustmentForm({row,warehouseId,scope,onDone,onCancel}:{row:StockRow;warehouseId:string;scope:PortalScope;onDone:()=>void;onCancel:()=>void}){
 const [count,setCount]=useState(''),[reason,setReason]=useState(''),[busy,setBusy]=useState(false),[error,setError]=useState(''),[conflict,setConflict]=useState(false);
 const pending=useRef<string|null>(null),sending=useRef(false);
 const valid=validateCount(count,row.reserved,row.uomRounding??1,reason);
 async function submit(){if(!valid||sending.current||conflict)return;sending.current=true;setBusy(true);setError('');
 try{const api=new PortalApi();const session=await api.restore();if(session.identityId!==scope.identityId||session.activeAccess?.id!==scope.accessId||String(session.activeAccess.companyId)!==scope.companyId||!['management','submanagement'].includes(session.activeAccess.role))throw Error('access');
 const payload=pending.current??JSON.stringify({requestId:crypto.randomUUID(),warehouseId,quantId:row.quantId,expectedRevision:row.revision,countedQuantity:Number(count),reason:reason.trim()});pending.current=payload;
 const response=await fetch('/portal/physical-warehouses/adjustments',{method:'POST',signal:AbortSignal.timeout(15000),credentials:'same-origin',cache:'no-store',headers:{'Content-Type':'application/json','X-Vafri-CSRF':session.csrfToken,'X-Vafri-Identity':scope.identityId,'X-Vafri-Access':scope.accessId,'X-Vafri-Company':scope.companyId},body:payload});
 if(response.status===409){setConflict(true);throw Error('conflict');}if(response.status===401||response.status===403){setConflict(true);throw Error('access');}if(!response.ok){if(response.status===422){pending.current=null;const named=describeQuantityDetail(((await response.json().catch(()=>null)) as {detail?:unknown}|null)?.detail);if(named)throw Error('detail:'+named);}throw Error('service');}
 const result=await response.json();if(result.adjustment?.requestId!==JSON.parse(payload).requestId)throw Error('service');onDone();
 }catch(e){const code=e instanceof Error?e.message:'';setError(code.startsWith('detail:')?code.slice(7):code==='conflict'?'La existencia cambió o el ajuste está bloqueado. Recarga y verifica el conteo antes de volver a enviarlo.':code==='access'?'Tu acceso ya no permite ajustes. Vuelve a ingresar.':'No se confirmó el ajuste. Puedes reintentar la misma solicitud.');}finally{sending.current=false;setBusy(false);}}
 return <section className={styles.adjustment} aria-label="Ajustar existencia"><h3>Ajustar {productName(row.name)}</h3><p>{row.location}{row.lotName?` · Lote ${row.lotName}`:''}{row.packageName?` · Paquete ${row.packageName}`:''}</p><dl className={styles.summary}><div><dt>Física actual</dt><dd>{row.quantity} {unitLabel(row.uom)}</dd></div><div><dt>Reservada</dt><dd>{row.reserved}</dd></div><div><dt>Diferencia</dt><dd>{count&&Number.isFinite(Number(count))?Number(count)-row.quantity:'—'}</dd></div></dl><form onSubmit={e=>{e.preventDefault();void submit();}}><fieldset disabled={busy||!!pending.current||conflict}><label>Cantidad contada<input type="number" inputMode="numeric" min={row.reserved} step={1} value={count} onChange={e=>setCount(e.target.value)} required/></label><label>Motivo del ajuste<textarea value={reason} onChange={e=>setReason(e.target.value)} maxLength={1000} required/></label></fieldset><p>Confirmar actualizará la existencia de esta empresa y registrará tu nombre y el motivo.</p>{error&&<p role="alert">{error}</p>}<div className={styles.pagination}><button type="button" disabled={busy||!!pending.current&&!conflict} onClick={conflict?onDone:onCancel}>{conflict?'Recargar existencias':'Cancelar'}</button><button disabled={!valid||busy||conflict}>{busy?'Registrando…':pending.current?'Reintentar mismo ajuste':'Confirmar ajuste'}</button></div></form></section>;
}
