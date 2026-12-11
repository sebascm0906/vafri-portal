'use client';
import {useEffect,useRef,useState,type ReactNode} from 'react';
import Link from 'next/link';
import {useInShell} from '@/ui/shell-context';
import {parseRequest,parseRequests,parseWorkspace,ReservationAccessError,scopeKey,type ReservationScope,type Reservation,type Workspace} from './contract';
import {reservationRequest,ReservationRequestError,WAREHOUSE_ACTION_TIMEOUT_MS} from './client';
import {readAttempt,prepareAttempt,recordReceipt,recordRejection,recordConflict,archiveResolved,serializedAttempt,type Attempt} from './journal';
import {ScopeFlight} from './scope-flight';
import {VendorRequests,stateLabel} from './VendorRequests';
import {WarehouseReservations} from './WarehouseReservations';
import {WarehouseDetail} from './WarehouseDetail';
import {describeRejection,sentBodyProblems} from './quickCapture';
import {shortageLines,type ShortLine} from '@/lib/pieces';
import styles from '../supply/Supply.module.css';
import req from './Requests.module.css';
export type Command=(action:string,payload:Record<string,unknown>)=>Promise<Reservation|null>;
export type OpenWarehouseRequest={request:Reservation;linkId:number};
type WarehouseDetailView=OpenWarehouseRequest & {onBack:()=>void;onUpdated:(r:Reservation)=>void};
export function ReservationWorkspace({scope,legacy,onAccessDenied,companyTabs,warehouseDetail}:{scope:ReservationScope;legacy?:ReactNode;onAccessDenied?:()=>void;companyTabs?:ReactNode;warehouseDetail?:WarehouseDetailView}){
 const inShell=useInShell();
 const [shortage,setShortage]=useState<ShortLine[]|null>(null);
 const [workspace,setWorkspace]=useState<Workspace|null>(null),[rows,setRows]=useState<Reservation[]>([]),[cursor,setCursor]=useState<number|null>(null),[error,setError]=useState(''),[busy,setBusy]=useState(true),[denied,setDenied]=useState(false),[pending,setPending]=useState<Attempt|null>(null),[reload,setReload]=useState(0),[deskReload,setDeskReload]=useState(0);
 // Almacén lists refresh on their own counter: reloading the workspace would unmount the open request.
 const refresh=()=>scope.role==='warehouse'?setDeskReload(n=>n+1):setReload(n=>n+1);
 const flights=useRef(new ScopeFlight()),working=useRef(false),mounted=useRef(true);
 // Expiry is excluded: the sliding session must not reset the list. Global session expiry unmounts this view.
 const authority=JSON.stringify([{...scope,expiresAt:0},scope.csrfToken]);
 const prefix=scope.role==='warehouse'?'warehouse/':'';
 useEffect(()=>{if(denied)onAccessDenied?.();},[denied,onAccessDenied]);
 useEffect(()=>{mounted.current=true;return()=>{mounted.current=false;flights.current.close();};},[]);
 useEffect(()=>{
  let active=true;const ticket=flights.current.begin(authority);setBusy(true);setError('');setRows([]);setCursor(null);setWorkspace(null);
  const timer=setTimeout(()=>{if(ticket.current()){flights.current.close();setError('La consulta tardó demasiado. Intenta nuevamente.');setBusy(false);}},20000);
  void(async()=>{try{
   setPending(readAttempt(localStorage,scope));
   const w=parseWorkspace(await reservationRequest(scope,prefix+'workspace',undefined,ticket.signal),scope);if(!ticket.current())return;setWorkspace(w);
   // Almacén loads each view (Recibidas, En preparación…) itself; the seller sees all of their requests.
   if(w.enabled&&scope.role==='seller'){const result=parseRequests(await reservationRequest(scope,prefix+'requests?order=newest',undefined,ticket.signal),scope);if(ticket.current()){setRows(result.items);setCursor(result.nextCursor);}}
  }catch(e){if(ticket.current()){if(e instanceof ReservationAccessError){ticket.deny();setDenied(true);setWorkspace(null);setRows([]);}else setError(e instanceof Error?e.message:'No se pudo consultar.');}}
  finally{clearTimeout(timer);if(ticket.current())setBusy(false);}})();
  return()=>{active=false;clearTimeout(timer);flights.current.close();};
 },[authority,reload]);
 async function command(action:string,payload:Record<string,unknown>){
  if(working.current||denied)return null;let done:Reservation|null=null;working.current=true;setBusy(true);setError('');const ticket=flights.current.begin(authority);
  try{done=await serializedAttempt(scope,async()=>{
   const a=prepareAttempt(localStorage,scope,action,payload);if(mounted.current&&ticket.current())setPending(a);
   try{
    const send=()=>reservationRequest(scope,action,a.body,ticket.signal,action.startsWith('warehouse/')?WAREHOUSE_ACTION_TIMEOUT_MS:undefined);
    let raw:unknown;
    try{raw=await send();}
    catch(e){
     // Unknown result in Almacén: ask again with the same folio once. Odoo returns the saved result
     // if it already applied it (or waits for that first attempt), so nothing is applied twice.
     if(!(scope.role==='warehouse'&&e instanceof ReservationRequestError&&e.uncertain&&ticket.current()))throw e;
     raw=await send();
    }
    const r=parseRequest(raw,scope);
    if(r.requestId.toLowerCase()!==String(a.body.requestId).toLowerCase()||(scope.role==='warehouse'&&(r.assignmentId!==a.body.assignmentId||!r.fractions.some(f=>f.linkId===a.body.linkId))))throw Error('El resultado no corresponde al folio.');
    recordReceipt(localStorage,scope,a.id,r);
    // Almacén sees the result on the request screen itself: a confirmed receipt needs no extra «Continuar».
    if(scope.role==='warehouse')archiveResolved(localStorage,scope,a.id);
    if(ticket.current()&&mounted.current){setPending(readAttempt(localStorage,scope));if(!warehouseDetail)refresh();}
    return r;
   }catch(e){if(e instanceof ReservationRequestError&&e.code==='idempotency_conflict')recordConflict(localStorage,scope,a.id);else if(e instanceof ReservationRequestError&&!e.uncertain)recordRejection(localStorage,scope,a.id,e.code,e.detail);throw e;}
  });}catch(e){if(ticket.current()&&mounted.current){
   if(e instanceof ReservationAccessError){ticket.deny();setDenied(true);setRows([]);setWorkspace(null);}
   else{setError(e instanceof Error?e.message:'No se confirmó el resultado.');try{setPending(readAttempt(localStorage,scope));}catch{setDenied(true);}}
  }}finally{working.current=false;if(mounted.current)setBusy(false);}
  return done;
 }
 async function recover(){
  if(!pending||pending.conflictCode||working.current||denied)return;
  if(pending.status==='pending'){const body={...pending.body};delete body[pending.action==='requests'?'requestId':'operationId'];const result=await command(pending.action,body);
   if(result&&warehouseDetail){
    if(result.requestId===warehouseDetail.request.requestId&&body.linkId===warehouseDetail.linkId)warehouseDetail.onUpdated(result);
    else warehouseDetail.onBack();
   }
   return;
  }
  const expected=pending;working.current=true;setBusy(true);setError('');const ticket=flights.current.begin(authority);
  try{await serializedAttempt(scope,async()=>{
   const head=readAttempt(localStorage,scope);if(!head||head.id!==expected.id||head.status==='pending')throw Error('El intento guardado cambió. Actualiza la consulta.');
   const w=parseWorkspace(await reservationRequest(scope,prefix+'workspace',undefined,ticket.signal),scope);
   if(!w.enabled)throw Error('El flujo está deshabilitado. Conservamos el resultado; revisa tu acceso antes de continuar.');
   const result=scope.role==='seller'?parseRequests(await reservationRequest(scope,'requests?order=newest',undefined,ticket.signal),scope):null;
   if(!ticket.current()||!mounted.current)return;
   archiveResolved(localStorage,scope,head.id);
   setWorkspace(w);if(result){setRows(result.items);setCursor(result.nextCursor);}else refresh();setPending(null);
  });}catch(e){if(ticket.current()&&mounted.current){
   if(e instanceof ReservationAccessError){ticket.deny();setDenied(true);setWorkspace(null);setRows([]);}
   else setError(e instanceof Error?e.message:'No se pudo consultar. Conservamos el resultado anterior.');
  }}finally{working.current=false;if(ticket.current()&&mounted.current)setBusy(false);}
 }
 async function more(){if(cursor===null||busy)return;const ticket=flights.current.begin(authority);setBusy(true);try{const p=parseRequests(await reservationRequest(scope,prefix+'requests?'+(scope.role==='seller'?'order=newest&':'')+'after='+cursor+'&limit=50',undefined,ticket.signal),scope);if(ticket.current()){if(p.nextCursor!==null&&(scope.role==='seller'?p.nextCursor>=cursor:p.nextCursor<=cursor))throw Error('Paginación inválida.');setRows(old=>[...old,...p.items.filter(x=>!old.some(y=>y.requestId===x.requestId))]);setCursor(p.nextCursor);}}catch(e){if(ticket.current()){if(e instanceof ReservationAccessError){ticket.deny();setDenied(true);setRows([]);}else setError('No se pudo consultar la siguiente página.');}}finally{if(ticket.current())setBusy(false);}}
 if(denied)return <main className={styles.page}><h1>Acceso por verificar</h1><p>Tu sesión o permiso cambió. Vuelve al acceso único.</p><Link href="/">Ir al acceso único</Link></main>;
 if(workspace&&!workspace.enabled)return <>{legacy??<p>Este flujo aún no está habilitado.</p>}</>;
 const Container=warehouseDetail?"div":"main";
 return <Container className={warehouseDetail?undefined:`${styles.page} ${req.page}`}>{scope.role==='seller'&&!inShell&&<header className={styles.header}><Link href="/">VAFRI · Cambiar acceso</Link><Link href="/vendedor/minialmacen">Mi minialmacén</Link></header>}
 {!warehouseDetail&& <div className={req.pageHead}><div><h1>{scope.role==='seller'?'Solicitar mercancía':'Solicitudes de mercancía'}</h1>{workspace?.routeName?<p>{workspace.routeName}</p>:scope.role==='warehouse'&&<p>{companyTabs?'Todas tus bodegas, por empresa':'Tus bodegas autorizadas'}</p>}</div><button type="button" className={req.refresh} disabled={busy} onClick={()=>{setError('');refresh();}}>{busy?'Actualizando…':'Actualizar'}</button></div>
}
 {companyTabs}
 {busy&&<p role="status" className={req.srOnly}>Consultando o guardando…</p>}
 {error&&<p role="alert" className={styles.notice}>{error}</p>}
 {pending&&(()=>{const ok=pending.status==='confirmed'&&!pending.conflictCode;const no=pending.status==='rejected'&&!pending.conflictCode;const sent=pending.action==='requests';
  const title=pending.conflictCode?'Folio en conflicto':pending.status==='pending'?(busy?'Enviando…':'Resultado por confirmar'):ok?(sent?'Solicitud enviada a Almacén':'Cambio registrado'):'No se aplicó';
  return <section className={req.pending} data-tone={ok?'ok':no||pending.conflictCode?'bad':'wait'} aria-live="polite"><h2>{title}</h2>
  {pending.conflictCode?<p>El folio corresponde a otra operación o versión. Conservamos el intento original. Revisa el folio anterior con Almacén antes de continuar; no se creará ni reenviará otra solicitud automáticamente. ({pending.conflictCode})</p>
   :pending.status==='pending'?<p>{busy?'Enviando a Odoo…':'No sabemos si llegó. Reintenta: se usa el mismo folio y las mismas cantidades, así no se duplica.'}</p>
   :<p>{retainedResult(pending)}</p>}
  {(()=>{const lines=pending.status==='rejected'&&pending.action==='requests'?shortageLines((pending.receipt as {detail?:unknown}|undefined)?.detail):[];
   return lines.length?<button type="button" className={req.submit} disabled={busy} onClick={()=>{setShortage(lines);void recover().catch(e=>setError(String(e)));}}>Ajustar a lo disponible</button>:null;})()}
  {!pending.conflictCode&&<button type="button" className={ok?req.submit:req.secondary} disabled={busy} onClick={()=>void recover().catch(e=>setError(String(e)))}>{pending.status==='pending'?'Reintentar mismo folio':'Continuar'}</button>}
  {(()=>{const r=pending.receipt as {folio?:unknown}|undefined;const folio=typeof r?.folio==='string'?r.folio:rows.find(x=>x.requestId===String(pending.body.requestId??''))?.folio;
   return ok&&folio?<p className={req.folioLabel}><strong>Folio {folio}</strong></p>:null;})()}
  <p className={req.folio}>Código interno (para soporte): <code>{pending.id}</code></p></section>;})()}
 {workspace?.enabled&&(scope.role==='seller'?<VendorRequests scope={scope} capabilities={workspace.capabilities} rows={rows} command={command} shortage={shortage} onShortageApplied={()=>setShortage(null)} disabled={busy||!!pending} onDenied={()=>{setDenied(true);setRows([]);}}/>:
  warehouseDetail?warehouseDetail.request.fractions.filter(f=>f.linkId===warehouseDetail.linkId).map(f=>
   <WarehouseDetail key={f.linkId} scope={scope} request={warehouseDetail.request} fraction={f} capabilities={workspace.capabilities} command={command} disabled={busy||!!pending} onBack={warehouseDetail.onBack} onDenied={()=>setDenied(true)} onUpdated={warehouseDetail.onUpdated}/>):
  <WarehouseReservations scope={scope} capabilities={workspace.capabilities} reloadKey={deskReload} command={command} disabled={busy||!!pending} onDenied={()=>{setDenied(true);setRows([]);}}/>)}
 {legacy&&<details className={req.folio} style={{marginTop:24}}><summary>Consultar y recuperar folios anteriores</summary>{legacy}</details>}
 {cursor!==null&&<button type="button" className={req.quiet} disabled={busy} onClick={()=>void more()}>Ver más solicitudes</button>}
 </Container>;
}

function retainedResult(attempt:Attempt){
 const receipt=attempt.receipt;if(!receipt||typeof receipt!=='object')return 'Resultado guardado; consulta la versión vigente.';
 const row=receipt as Record<string,unknown>;
 if(attempt.status==='rejected'&&typeof row.code==='string'){
  const named=describeRejection(row.detail);
  const why=named?[named]:attempt.action==='requests'&&row.code==='invalid_request'?sentBodyProblems(attempt.body):[];
  return (why.length?'Odoo no la aceptó. '+why.join(' '):new ReservationRequestError(row.code,false).message)+(attempt.action==='requests'?' Nada quedó reservado; corrige y vuelve a enviar.':'')+' ('+row.code+')';
 }
 const state=typeof row.state==='string'?(stateLabel[row.state]??row.state):'registrada';
 return attempt.action==='requests'?`Quedó ${state.toLowerCase()}. Almacén la prepara y confirma las cantidades finales.`:`Estado actual: ${state}.`;
}
