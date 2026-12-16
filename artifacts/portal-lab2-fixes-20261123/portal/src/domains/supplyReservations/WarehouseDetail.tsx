'use client';
// One Almacén request on its own screen (owner 2026-11-28). Recibida → «Comenzar preparación» (moves it to
// En preparación and downloads the SOL PDF) → one row per product with Pidió · Disponible · Surtir and «Listo»
// → «Terminar solicitud»: moves the stock and departs the load in one all-or-nothing confirmation.
import {useEffect,useMemo,useRef,useState} from 'react';
import {CARRIERS,parseProducts,ReservationAccessError,type Fraction,type Product,type Reservation,type ReservationScope} from './contract';
import {downloadRequestPdf,reservationRequest} from './client';
import type {Command} from './Workspace';
import {Clave,qty,when} from './Slip';
import {addedLine,allReady,checkTyped,clearPrep,defaultQuantity,finishLines,initialLines,lineProblem,loadPrep,needsReason,prepKey,reasonOf,reasonOptions,savePrep,shortage,type PrepLine} from './preparation';
import {blockingLabel} from './labels';
import req from './Requests.module.css';
import desk from './Desk.module.css';
import {unitLabel} from '@/lib/pieces';

export const kindLabel=(r:Reservation)=>r.purpose==='resupply'?'Resurtido de camioneta':`Para ${r.customerName}, ${r.fulfillment==='parcel'?`por ${r.carrier?CARRIERS[r.carrier]:'paquetería'}`:'en la camioneta'}`;
const STATE_LABEL:Record<Fraction['state'],string>={reserved:'Recibida',preparing:'En preparación',confirmed:'Terminada',released:'Liberada sin traslado',cancelled:'Cancelada por el vendedor'};
const storage=()=>{try{return typeof window!=='undefined'?window.localStorage:undefined;}catch{return undefined;}};

type Props={scope:ReservationScope;request:Reservation;fraction:Fraction;capabilities:string[];command:Command;disabled:boolean;onBack:()=>void;onDenied:()=>void;onUpdated:(r:Reservation)=>void};

export function WarehouseDetail(props:Props){
 const {scope,request:r,fraction:f,onBack}=props;
 const [pdfBusy,setPdfBusy]=useState(false),[pdfError,setPdfError]=useState('');
 async function pdf(){if(!r.folio)return;setPdfBusy(true);setPdfError('');try{await downloadRequestPdf(scope,r.requestId,r.folio);}catch(e){setPdfError(e instanceof Error?e.message:'No se pudo generar el PDF.');}finally{setPdfBusy(false);}}
 return <article className={desk.detail} aria-labelledby="solicitud-folio">
  <button type="button" className={desk.back} onClick={onBack}>← Solicitudes</button>
  <header className={desk.detailHead}>
   <div className={desk.detailTitle}><h2 id="solicitud-folio">{r.folio??'Folio en proceso'}</h2><span className={desk.badge} data-state={f.state}>{STATE_LABEL[f.state]}</span></div>
   <dl className={desk.facts}>
    <div><dt>Vendedor</dt><dd>{r.sellerName||'—'}</dd></div>
    <div><dt>Ruta</dt><dd>{r.routeName}</dd></div>
    <div><dt>Tipo</dt><dd>{kindLabel(r)}</dd></div>
    <div><dt>Recibida</dt><dd>{when(r.createdAt)}</dd></div>
    <div><dt>Bodega</dt><dd>{f.physicalWarehouseName}</dd></div>
    <div><dt>Sale hacia</dt><dd>{f.destination?.name??'Sin destino configurado'}</dd></div>
   </dl>
   {r.folio&&<div className={desk.pdfRow}><button type="button" className={desk.pdfButton} disabled={pdfBusy} onClick={()=>void pdf()}>{pdfBusy?'Generando PDF…':'Descargar PDF'}</button>{pdfError&&<span role="alert" className={req.folioError}>{pdfError}</span>}</div>}
  </header>
  {f.blockingReason&&<p role="alert" className={req.error}>{blockingLabel(f.blockingReason)}</p>}
  {f.state==='reserved'?<Received {...props} onPdf={pdf}/>:f.state==='preparing'?<Preparation key={f.revision} {...props}/>:<Finished request={r} fraction={f}/>}
  <details className={req.folio}><summary>Código interno</summary><code>{r.requestId}</code></details>
 </article>;
}

function Received({request:r,fraction:f,capabilities,command,disabled,onUpdated,onPdf}:Props&{onPdf:()=>Promise<void>}){
 const [note,setNote]=useState('');
 const body={requestId:r.requestId,assignmentId:r.assignmentId,linkId:f.linkId,revision:f.revision};
 async function start(){
  setNote('');
  const next=await command('warehouse/start',body);
  if(!next)return;
  onUpdated(next);
  // Owner: starting prints the slip for the physical check.
  if(r.folio)void onPdf();else setNote('El PDF estará disponible cuando la solicitud tenga folio.');
 }
 return <section className={desk.block} aria-label="Productos solicitados">
  <ProductTable fraction={f}/>
  {f.canStart&&capabilities.includes('supply.start')?<div className={desk.actionBar}>
   <button type="button" className={req.submit} disabled={disabled} onClick={()=>void start()}>Comenzar preparación</button>
   <p className={req.note}>Pasa a «En preparación» y descarga el PDF para imprimirlo y revisar físicamente.</p></div>
   :<p className={req.note}>Tu acceso no puede comenzar esta solicitud.</p>}
  {note&&<p className={req.note}>{note}</p>}
 </section>;
}

function ProductTable({fraction:f}:{fraction:Fraction}){
 return <table className={`${req.table} ${desk.table}`}><thead><tr><th scope="col">Producto</th><th scope="col">Pidió</th><th scope="col">Disponible</th></tr></thead>
  <tbody>{f.originalLines.map(l=>{const a=f.availability?.[String(l.productId)];const short=a!==undefined&&a<l.quantity;return <tr key={l.productId}>
   <th scope="row"><Clave name={l.productName} code={l.productCode} catalogKey={l.catalogKey} formula={l.formula} brand={l.brand}/>{short&&<span className={desk.short}>Faltante</span>}</th>
   <td>{qty(l.quantity)} <span className={req.uom}>{unitLabel(l.uom)}</span></td><td data-short={short||undefined}>{a===undefined?'—':qty(a)}</td></tr>;})}</tbody></table>;
}

function Preparation({scope,request:r,fraction:f,capabilities,command,disabled,onDenied,onUpdated}:Props){
 const key=prepKey(r,f);
 const [lines,setLines]=useState<PrepLine[]>(()=>loadPrep(storage(),key,initialLines(f)));
 const [notice,setNotice]=useState<Record<number,string>>({});
 const [adding,setAdding]=useState(false),[review,setReview]=useState(false);
 useEffect(()=>{savePrep(storage(),key,lines);},[key,lines]);
 const update=(id:number,fn:(l:PrepLine)=>PrepLine)=>setLines(old=>old.map(l=>l.productId===id?fn(l):l));
 const ready=lines.filter(l=>l.ready).length;
 const canFinish=allReady(lines)&&f.canConfirm&&capabilities.includes('supply.confirm');
 const allZero=lines.every(l=>Number(l.input)===0);
 const body={requestId:r.requestId,assignmentId:r.assignmentId,linkId:f.linkId,revision:f.revision};
 async function finish(){
  const next=await command('warehouse/finish',{...body,lines:finishLines(lines)});
  // Not applied: the reason is shown at the top of the page (with «Continuar»), so bring it into view.
  if(!next){setReview(false);try{window.scrollTo({top:0,behavior:'smooth'});}catch{/* ignore */}return;}
  clearPrep(storage(),key);onUpdated(next);
 }
 function typed(l:PrepLine,value:string){
  const {line,message}=checkTyped(l,value);
  update(l.productId,()=>line);
  setNotice(n=>{const next={...n};if(message)next[l.productId]=message;else delete next[l.productId];return next;});
 }
 if(review)return <section className={req.review} aria-label="Revisión final" role="region">
  <h3 className={desk.reviewTitle}>{allZero?'Terminar sin surtir':'Terminar solicitud'}</h3>
  <p>{allZero?'No se surte ningún producto: se libera la reserva y no sale mercancía.':`Se moverá la mercancía de ${f.physicalWarehouseName} hacia ${f.destination?.name??'su destino'} y la carga sale con estas cantidades. Es definitivo y se aplica completo o nada.`}{r.fulfillment==='parcel'?' La salida no confirma la entrega al cliente.':''}</p>
  <table className={req.table}><thead><tr><th scope="col">Producto</th><th scope="col">Pidió</th><th scope="col">Surtir</th></tr></thead><tbody>{lines.map(l=><tr key={l.productId} data-short={(l.requested!==null&&Number(l.input)<l.requested)||undefined}>
   <th scope="row"><Clave name={l.productName} code={l.productCode} catalogKey={l.catalogKey} formula={l.formula} brand={l.brand}/>{needsReason(l)&&<span className={req.uom}>{reasonOf(l)}</span>}</th>
   <td>{l.requested===null?'—':qty(l.requested)}</td><td>{qty(Number(l.input))} <span className={req.uom}>{unitLabel(l.uom)}</span></td></tr>)}</tbody></table>
  <div className={req.reviewActions}><button type="button" className={req.submit} disabled={disabled||!canFinish} onClick={()=>void finish()}>{allZero?'Confirmar sin traslado':'Confirmar y mover mercancía'}</button>
  <button type="button" className={req.secondary} disabled={disabled} onClick={()=>setReview(false)}>Volver a revisar</button></div>
 </section>;
 return <section className={desk.block} aria-label="Preparación">
  <div className={desk.progress}><strong>{ready} de {lines.length} listos</strong><span className={desk.progressBar} aria-hidden="true"><span style={{width:`${lines.length?ready/lines.length*100:0}%`}}/></span></div>
  <ul className={desk.prepLines}>{lines.map(l=>{const problem=lineProblem(l);const def=defaultQuantity(l);return <li key={l.productId} className={desk.prepLine} data-ready={l.ready||undefined}>
   <div className={desk.prepProduct}><Clave name={l.productName} code={l.productCode} catalogKey={l.catalogKey} formula={l.formula} brand={l.brand}/>
    {l.added&&<span className={desk.addedTag}>Agregado por Almacén</span>}{shortage(l)&&<span className={desk.short}>Faltante</span>}</div>
   <div className={desk.prepNumbers}>
    <div className={desk.cell}><span className={desk.cellLabel}>Pidió</span><span className={desk.cellValue}>{l.requested===null?'—':qty(l.requested)}</span></div>
    <div className={desk.cell}><span className={desk.cellLabel}>Disponible</span><span className={desk.cellValue} data-short={shortage(l)||undefined}>{l.available===null?'—':qty(l.available)}</span></div>
    <label className={desk.cell}><span className={desk.cellLabel}>Surtir <span className={req.uom}>{unitLabel(l.uom)}</span></span>
     <input className={desk.qtyInput} type="number" inputMode="numeric" min="0" step={1} max={l.available??undefined} value={l.input} disabled={disabled||l.ready}
      aria-label={`Surtir ${l.productName}`} aria-invalid={!!problem&&!!l.input||undefined} placeholder={def===null?'0':String(def)} onChange={e=>typed(l,e.target.value)}/></label>
   </div>
   {notice[l.productId]&&<p role="alert" className={desk.lineAlert}>{notice[l.productId]}</p>}
   {needsReason(l)&&!l.added&&<div className={desk.reasonRow}>
    <label className={desk.reasonField}><span>Motivo</span><select value={l.reasonKind} disabled={disabled||l.ready} onChange={e=>update(l.productId,x=>({...x,reasonKind:e.target.value,ready:false}))}>
     <option value="">Elige el motivo</option>{reasonOptions(l).map(o=><option key={o} value={o}>{o}</option>)}</select></label>
    {l.reasonKind&&<input className={desk.reasonText} value={l.reasonText} maxLength={300} disabled={disabled||l.ready} aria-label={`Detalle del motivo de ${l.productName}`} placeholder={l.reasonKind==='Otro'?'Escribe el motivo':'Detalle (opcional)'} onChange={e=>update(l.productId,x=>({...x,reasonText:e.target.value,ready:false}))}/>}
   </div>}
   <div className={desk.lineActions}>
    {l.ready?<button type="button" className={desk.readyOn} disabled={disabled} aria-pressed="true" onClick={()=>update(l.productId,x=>({...x,ready:false}))}>✓ Listo · Editar</button>
     :<button type="button" className={desk.readyOff} disabled={disabled||!!problem} aria-pressed="false" onClick={()=>{update(l.productId,x=>({...x,ready:true}));setNotice(n=>{const next={...n};delete next[l.productId];return next;});}}>Listo</button>}
    {l.added&&!l.ready&&<button type="button" className={req.remove} disabled={disabled} onClick={()=>setLines(old=>old.filter(x=>x.productId!==l.productId))}>Quitar</button>}
    {!l.ready&&problem&&l.input!==''&&<span className={desk.problem}>{problem}</span>}
   </div>
  </li>;})}</ul>
  {adding?<AddProduct scope={scope} fraction={f} exclude={lines.map(l=>l.productId)} onDenied={onDenied} onPick={p=>{setLines(old=>[...old,addedLine(p)]);setAdding(false);}} onClose={()=>setAdding(false)}/>
   :<button type="button" className={desk.addButton} disabled={disabled} onClick={()=>setAdding(true)}>+ Agregar producto</button>}
  <div className={desk.finishBar}>
   <button type="button" className={req.submit} disabled={disabled||!canFinish} onClick={()=>setReview(true)}>Terminar solicitud</button>
   <p className={req.note}>{canFinish?'Revisa el resumen antes de confirmar.':!f.canConfirm?'Esta solicitud no se puede terminar desde tu acceso.':`Marca «Listo» en cada producto (faltan ${lines.length-ready}).`}</p>
  </div>
 </section>;
}

function AddProduct({scope,fraction:f,exclude,onPick,onClose,onDenied}:{scope:ReservationScope;fraction:Fraction;exclude:number[];onPick:(p:Product)=>void;onClose:()=>void;onDenied:()=>void}){
 const [query,setQuery]=useState(''),[items,setItems]=useState<Product[]>([]),[loading,setLoading]=useState(false),[error,setError]=useState('');
 const live=useRef(scope);live.current=scope;const scopeKey=JSON.stringify({...scope,expiresAt:0});
 const input=useRef<HTMLInputElement>(null);useEffect(()=>{input.current?.focus();},[]);
 useEffect(()=>{if(!query.trim()){setItems([]);return;}const abort=new AbortController();setLoading(true);setError('');
  const timer=setTimeout(()=>{void reservationRequest(live.current,`warehouse/products?linkId=${f.linkId}&after=0&limit=20&q=${encodeURIComponent(query.trim())}`,undefined,abort.signal).then(v=>setItems(parseProducts(v,live.current).items)).catch(e=>{if(abort.signal.aborted)return;if(e instanceof ReservationAccessError)onDenied();else setError('No se pudieron consultar los productos de esta bodega.');}).finally(()=>{if(!abort.signal.aborted)setLoading(false);});},220);
  return()=>{clearTimeout(timer);abort.abort();};
  // eslint-disable-next-line react-hooks/exhaustive-deps
 },[query,f.linkId,scopeKey]);
 const shown=useMemo(()=>items.filter(p=>!exclude.includes(p.id)),[items,exclude]);
 return <div className={desk.addBox}>
  <label className={req.field}>Agregar producto de esta bodega<input ref={input} type="search" value={query} maxLength={100} placeholder="Nombre o clave" onChange={e=>setQuery(e.target.value)}/></label>
  {loading&&<p role="status" className={req.note}>Buscando…</p>}{error&&<p role="alert" className={req.error}>{error}</p>}
  {!loading&&query.trim()&&!shown.length&&!error&&<p className={req.note}>Sin coincidencias.</p>}
  {shown.length>0&&<ul className={req.addList}>{shown.slice(0,8).map(p=><li key={p.id}><div className={req.product}><Clave name={p.name} code={p.code} catalogKey={p.key} formula={p.formula} brand={p.brand}/><span className={req.uom}>{p.available===undefined?p.uom:`Disponible ${qty(p.available)} ${unitLabel(p.uom)}`}</span></div>
   <button type="button" className={req.quiet} disabled={p.available!==undefined&&p.available<=0} aria-label={`Agregar ${p.name}`} onClick={()=>onPick(p)}>{p.available!==undefined&&p.available<=0?'Sin existencia':'Agregar'}</button></li>)}</ul>}
  <button type="button" className={req.quiet} onClick={onClose}>Cancelar</button>
 </div>;
}

function Finished({request:r,fraction:f}:{request:Reservation;fraction:Fraction}){
 const final=new Map((f.finalLines??[]).map(l=>[l.productId,l]));
 const original=new Map(f.originalLines.map(l=>[l.productId,l]));
 const ids=[...new Set([...f.originalLines.map(l=>l.productId),...(f.finalLines??[]).map(l=>l.productId)])];
 return <section className={desk.block} aria-label="Resultado">
  <p className={desk.outcome} data-state={f.state}>{f.state==='confirmed'?`Salida confirmada${f.pickingId?` · movimiento #${f.pickingId}`:''}${f.updatedAt?` · ${when(f.updatedAt)}`:''}`:f.state==='released'?'Terminada sin traslado: se liberó la reserva.':'El vendedor canceló la solicitud y la reserva quedó libre.'}</p>
  <table className={`${req.table} ${desk.table}`}><thead><tr><th scope="col">Producto</th><th scope="col">Pidió</th><th scope="col">Surtido</th></tr></thead><tbody>{ids.map(id=>{const o=original.get(id),x=final.get(id);const l=(x??o)!;const short=!!o&&!!x&&x.quantity<o.quantity;return <tr key={id} data-short={short||undefined}>
   <th scope="row"><Clave name={l.productName} code={l.productCode} catalogKey={l.catalogKey} formula={l.formula} brand={l.brand}/>{x?.reason&&<span className={req.uom}>{x.reason}</span>}</th>
   <td>{o?qty(o.quantity):'—'}</td><td>{x?qty(x.quantity):'—'} <span className={req.uom}>{unitLabel(l.uom)}</span></td></tr>;})}</tbody></table>
  {r.fulfillment==='parcel'&&f.state==='confirmed'&&<p className={req.note}>La salida por paquetería no confirma la entrega al cliente.</p>}
 </section>;
}
