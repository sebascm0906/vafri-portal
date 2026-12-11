'use client';
// «Pegar o subir una lista»: many claves at once, and a clear list of what was not found.
import {useEffect,useRef,useState} from 'react';
import type {Product} from './contract';
import {claveOf,restOf,inBatches,mergeLines,parseList,resolveLine,MAX_REQUEST_LINES,type Resolution} from './quickCapture';
import {qty} from './Slip';
import {readFirstSheet,sheetToList,SheetError} from './xlsx';
import req from './Requests.module.css';

export type BulkLine={product:Product;quantity:number};
type Outcome={added:number;pieces:number;review:Extract<Resolution<Product>,{kind:'review'}>[];missing:Resolution<Product>[];};

export function BulkPaste({lookup,onAdd,disabled}:{lookup:(clave:string,signal:AbortSignal)=>Promise<Product[]>;onAdd:(lines:BulkLine[])=>void;disabled:boolean}){
 const [text,setText]=useState(''),[busy,setBusy]=useState(false),[progress,setProgress]=useState(''),[outcome,setOutcome]=useState<Outcome|null>(null),[error,setError]=useState(''),[copied,setCopied]=useState(false);
 const abort=useRef<AbortController|null>(null);
 useEffect(()=>()=>abort.current?.abort(),[]);
 async function run(){
  const lines=mergeLines(parseList(text));if(!lines.length){setError('Pega al menos un renglón: clave y cantidad.');return;}
  if(lines.length>300){setError('Máximo 300 renglones por lista.');return;}
  abort.current?.abort();const ctl=new AbortController();abort.current=ctl;
  setBusy(true);setError('');setOutcome(null);setCopied(false);let done=0;setProgress(`Buscando 0 de ${lines.length}…`);
  try{
   // One lookup at a time: each request renews the same portal session row, and parallel ones collide in Odoo
   // (serialization retries of seconds). Sequential lookups take ~0.1 s each.
   const results=await inBatches(lines,1,async line=>{
    const r=line.clave&&line.quantity!==null?resolveLine(line,await lookup(line.clave,ctl.signal)):resolveLine(line,[]);
    done++;setProgress(`Buscando ${done} de ${lines.length}…`);return r;
   },ctl.signal);
   if(ctl.signal.aborted)return;
   const found=results.flatMap(r=>r.kind==='found'?[{product:r.product,quantity:r.line.quantity as number}]:[]);
   if(found.length)onAdd(found);
   const review=results.filter((r):r is Extract<Resolution<Product>,{kind:'review'}>=>r.kind==='review');
   const missing=results.filter(r=>r.kind==='missing'||r.kind==='invalid');
   setOutcome({added:found.length,pieces:found.reduce((n,f)=>n+f.quantity,0),review,missing});
   // Leave in the box only what still needs work, so a corrected retry never adds a line twice.
   setText([...review,...missing].map(r=>r.line.raw).join('\n'));
  }catch(e){if(!ctl.signal.aborted)setError(e instanceof Error&&e.message?'No se pudo consultar el catálogo autorizado. Revisa tu conexión y vuelve a intentar.':'No se pudo consultar.');}
  finally{if(abort.current===ctl){setBusy(false);setProgress('');}}
 }
 function choose(r:Extract<Resolution<Product>,{kind:'review'}>,product:Product|null){
  // «Ninguna» moves the line to «No encontradas» and keeps it in the box.
  if(!product){setOutcome(o=>o&&{...o,review:o.review.filter(x=>x!==r),missing:[...o.missing,{kind:'missing',line:r.line}]});return;}
  onAdd([{product,quantity:r.line.quantity as number}]);
  setOutcome(o=>o&&{...o,added:o.added+1,pieces:o.pieces+(r.line.quantity as number),review:o.review.filter(x=>x!==r)});
  setText(t=>t.split('\n').filter(l=>l.trim()!==r.line.raw).join('\n'));
 }
 async function readFile(file:File|undefined){
  if(!file)return;setError('');
  const excel=/\.xlsx?$/i.test(file.name)||/spreadsheetml|ms-excel/.test(file.type);
  if(file.size>(excel?2_000_000:200_000)){setError(`El archivo es muy grande (máximo ${excel?'2 MB':'200 KB'}).`);return;}
  if(!excel){setText(await file.text());return;}
  try{const list=sheetToList(await readFirstSheet(await file.arrayBuffer()));if(!list){setError('La primera hoja del Excel está vacía.');return;}setText(list);}
  catch(e){setError(e instanceof SheetError?e.message:'No se pudo leer el Excel. Guárdalo como .xlsx o .csv y vuelve a intentar.');}
 }
 const missingText=outcome?.missing.map(r=>r.line.raw).join('\n')??'';
 return <details className={req.bulk}>
  <summary>Pegar o subir una lista de claves</summary>
  <p className={req.note}>Una clave por renglón: clave y cantidad en piezas enteras, por ejemplo <code>736V 20</code>. De Excel copia o sube solo clave y cantidad (o clave, marca y cantidad), sin precio ni descripción; del archivo se lee la primera hoja. Si una clave existe en varias marcas, agrega la marca: <code>750P TL 12</code>. Máximo {MAX_REQUEST_LINES} claves por solicitud.</p>
  <label className={req.field}>Lista de claves y cantidades<textarea rows={8} value={text} disabled={disabled||busy} spellCheck={false} onChange={e=>setText(e.target.value)} placeholder={'736V 20\n1036S 10\n750P TL 12'}/></label>
  <div className={req.bulkActions}>
   <label className={req.secondary}>Subir Excel, .csv o .txt<input type="file" accept=".xlsx,.xls,.csv,.txt,text/csv,text/plain,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet,application/vnd.ms-excel" className={req.srOnly} disabled={disabled||busy} onChange={e=>{void readFile(e.target.files?.[0]);e.target.value='';}}/></label>
   <button type="button" className={req.submit} disabled={disabled||busy||!text.trim()} onClick={()=>void run()}>{busy?'Buscando…':'Buscar y agregar'}</button>
  </div>
  <p role="status" aria-live="polite" className={req.note}>{progress}{outcome&&!busy?`Agregamos ${outcome.added} ${outcome.added===1?'clave':'claves'} (${qty(outcome.pieces)} ${outcome.pieces===1?'pieza':'piezas'}) a tu solicitud. Por elegir: ${outcome.review.length}. No encontradas o con error: ${outcome.missing.length}.`:''}</p>
  {error&&<p role="alert" className={req.error}>{error}</p>}
  {outcome&&outcome.review.length>0&&<section aria-label="Claves por elegir"><h4 className={req.bulkTitle}>Elige cuál es</h4><ul className={req.bulkList}>{outcome.review.map(r=><li key={r.line.row}>
   <p><strong>{r.line.raw}</strong> · {r.options.length} {r.options.length===1?'parecida':'posibles'}</p>
   {r.note&&<p className={req.note}>{r.note}</p>}
   <div className={req.bulkOptions}>{r.options.map(p=><button key={p.id} type="button" className={req.secondary} disabled={disabled} onClick={()=>choose(r,p)}><span className={req.clave}>{claveOf(p)}</span> {restOf(p)} · {qty(r.line.quantity as number)}<small className={req.bulkCode}>{p.code}</small></button>)}
    <button type="button" className={req.quiet} onClick={()=>choose(r,null)}>Ninguna</button></div>
  </li>)}</ul></section>}
  {outcome&&outcome.missing.length>0&&<section aria-label="Claves no encontradas"><h4 className={req.bulkTitle}>No encontradas o con error ({outcome.missing.length})</h4>
   <p className={req.note}>Las que dicen el motivo no se agregaron: corrígelas en el cuadro y vuelve a buscar. Las demás no están en tu catálogo autorizado o la clave es otra (por ejemplo, la de la tienda en línea); pásalas a Almacén para darlas de alta o registrar su clave equivalente.</p>
   <ul className={req.bulkList}>{outcome.missing.map(r=><li key={r.line.row}><code>{r.line.raw}</code>{r.kind==='invalid'?` — ${r.reason}`:''}</li>)}</ul>
   <button type="button" className={req.quiet} onClick={()=>{void navigator.clipboard?.writeText(missingText).then(()=>setCopied(true)).catch(()=>setCopied(false));}}>{copied?'Copiadas':'Copiar estos renglones'}</button>
  </section>}
 </details>;
}
