// Fast capture of many lines (owner 2026-12-02: «se vuelve lenta la captura al estar regresando el cursor a la búsqueda»).
// Pure helpers: parse a pasted list «clave cantidad» and decide which product each clave names.
import {productDisplayName} from '@/lib/product-display';

export type PickProduct={id:number;name:string;code:string};
export type ListLine={row:number;raw:string;clave:string;hint:string;quantity:number|null};
export type Resolution<T extends PickProduct>=
 |{kind:'found';line:ListLine;product:T}
 |{kind:'review';line:ListLine;options:T[]}
 |{kind:'missing';line:ListLine}
 |{kind:'invalid';line:ListLine;reason:string};

/** «736-v », «736 V» and «736v» are the same clave. */
export const normalizeKey=(value:string)=>value.replace(/[\s\-./·_]+/g,'').toUpperCase();

/** The clave people know: operational names read «736V · NISSAN PLATINA»; older products only have the code. */
export function claveOf(product:PickProduct){
 const name=productDisplayName(product.name,product.code);
 const head=/^\s*([^·]+?)\s+·\s+/.exec(name)?.[1]?.trim();
 return head&&head.length<=24?head:(product.code.trim()||name.trim());
}

/** The name without the clave in front, for a short option label. */
export function restOf(product:PickProduct){
 const name=productDisplayName(product.name,product.code);
 return name.replace(/^\s*[^·]+?\s+·\s+/,'').trim()||name;
}

const QTY=/^\d+(?:\.\d+)?$/;
/** One line per product: «736V 20», «736V,20», «736V<TAB>20» (Excel) or «750P TL 12» (brand hint). */
export function parseList(text:string):ListLine[]{
 return text.split(/\r?\n/).map((raw,i)=>({raw:raw.trim(),row:i+1})).filter(l=>l.raw&&!l.raw.startsWith('#')).map(({raw,row})=>{
  const parts=raw.split(/[\t,;]+|\s+/).map(s=>s.trim()).filter(Boolean);
  const last=parts[parts.length-1]??'';
  const quantity=parts.length>1&&QTY.test(last)?Number(last):null;
  const words=quantity===null?parts:parts.slice(0,-1);
  return {row,raw,clave:words[0]??'',hint:words.slice(1).join(' '),quantity};
 });
}

/** Sum repeated claves (same clave and hint) so a pasted list never yields two slip lines for one product. */
export function mergeLines(lines:ListLine[]):ListLine[]{
 const out=new Map<string,ListLine>();
 for(const l of lines){
  const k=normalizeKey(l.clave)+'|'+normalizeKey(l.hint);const prev=out.get(k);
  if(prev&&prev.quantity!==null&&l.quantity!==null)out.set(k,{...prev,quantity:prev.quantity+l.quantity,raw:prev.raw+' + '+l.raw});
  else if(!prev)out.set(k,l);
 }
 return [...out.values()];
}

/** Decide from the server results for one clave. Only an exact clave (or code) is added without asking. */
export function resolveLine<T extends PickProduct>(line:ListLine,results:readonly T[]):Resolution<T>{
 if(!line.clave)return {kind:'invalid',line,reason:'Falta la clave.'};
 if(line.quantity===null||!(line.quantity>0))return {kind:'invalid',line,reason:'Falta la cantidad (escribe la clave y luego la cantidad).'};
 const key=normalizeKey(line.clave),hint=normalizeKey(line.hint);
 // A brand hint is a whole word of the code or name («TL» must not match «ATLANTIC»).
 const hintWords=line.hint.split(/\s+/).map(normalizeKey).filter(Boolean);
 const byHint=hintWords.length?results.filter(p=>{const words=new Set(`${p.code} ${p.name}`.split(/[\s\-·,()[\]]+/).map(normalizeKey));return hintWords.every(w=>words.has(w));}):results;
 // «47 GRANDE 20»: a clave with a space reads as clave + hint, so the joined form is also exact.
 const whole=exact(results,key+hint);if(hint&&whole.length===1)return {kind:'found',line,product:whole[0]};
 const exactHits=exact(byHint,key);
 if(exactHits.length===1)return {kind:'found',line,product:exactHits[0]};
 if(exactHits.length>1)return {kind:'review',line,options:exactHits.slice(0,6)};
 if(byHint.length)return {kind:'review',line,options:byHint.slice(0,6)};
 return {kind:'missing',line};
}
const exact=<T extends PickProduct>(list:readonly T[],key:string)=>list.filter(p=>normalizeKey(claveOf(p))===key||normalizeKey(p.code)===key);

/** Run lookups with a bounded number in flight (the portal uses 1: see BulkPaste). */
export async function inBatches<A,B>(items:readonly A[],size:number,work:(item:A)=>Promise<B>,signal?:AbortSignal):Promise<B[]>{
 const out:B[]=new Array(items.length);let next=0;
 async function worker(){while(next<items.length){if(signal?.aborted)throw new DOMException('Aborted','AbortError');const i=next++;out[i]=await work(items[i]);}}
 await Promise.all(Array.from({length:Math.min(size,items.length)},worker));
 return out;
}
