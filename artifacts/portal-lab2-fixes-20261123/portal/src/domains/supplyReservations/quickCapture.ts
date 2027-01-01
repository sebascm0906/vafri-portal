// Fast capture of many lines (owner 2026-12-02: «se vuelve lenta la captura al estar regresando el cursor a la búsqueda»).
// Pure helpers: parse a pasted list «clave cantidad» and decide which product each clave names.
import {productDisplayName} from '@/lib/product-display';
import {describeQuantityDetail} from '@/lib/pieces';

/** key: printed catalog key (Odoo 19.0.1.1.5+); brand: catalog brand. Both optional: older servers omit them. */
export type PickProduct={id:number;name:string;code:string;/** Old «CAT-…» code (Odoo 19.0.1.1.7+), never shown: only recognizes pasted lists. */internalCode?:string;key?:string;brand?:string};
export type ListLine={row:number;raw:string;clave:string;hint:string;quantity:number|null;error?:string};
export type Resolution<T extends PickProduct>=
 |{kind:'found';line:ListLine;product:T}
 |{kind:'review';line:ListLine;options:T[];note?:string}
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

/** Odoo accepts at most 300 products per request (owner 2026-12-04, was 100) and 100,000 whole pieces per product
 * (owner 2026-12-05, was 1,000: rivets are ordered by the thousands). Free stock is checked when reserving. */
export const MAX_REQUEST_LINES=300,MAX_LINE_QUANTITY=100000;
const pieces=(n:number)=>n.toLocaleString('es-MX');
const NUMBER=/^\d+(?:[.,]\d+)?$/;

/** Pieces are whole: «20» and «20.00» (Excel format) are 20; «10.98» or «0» are errors, never quantities. */
export function wholeQuantity(text:string):{quantity:number}|{error:string}{
 const value=text.trim();
 // «6,000» from Excel is six thousand, not six: a comma before groups of three digits separates thousands.
 if(/^\d{1,3}(,\d{3})+$/.test(value))return wholeQuantity(value.replace(/,/g,''));
 if(!NUMBER.test(value))return {error:`La cantidad «${value}» no es un número.`};
 const [int,dec='']=value.split(/[.,]/);
 if(/[^0]/.test(dec))return {error:`La cantidad «${value}» trae decimales; escribe piezas enteras.`};
 const quantity=Number(int);
 if(quantity<1)return {error:'La cantidad debe ser de 1 pieza o más.'};
 if(quantity>MAX_LINE_QUANTITY)return {error:`Máximo ${pieces(MAX_LINE_QUANTITY)} piezas por renglón (trae ${pieces(quantity)}).`};
 return {quantity};
}

/**
 * One line per product: «736V 20», «736V,20», «736V<TAB>20» (Excel) or «750P TL 12» (brand hint).
 * Excel/CSV rows may have clave+cantidad or clave+marca+cantidad; any other column count is an error with its reason,
 * so a price or stock column is never read as the quantity (production 03/12: 257 renglones with prices as pieces).
 */
export function parseList(text:string):ListLine[]{
 return text.split(/\r?\n/).map((raw,i)=>({raw:raw.trim(),row:i+1})).filter(l=>l.raw&&!l.raw.startsWith('#')).map(({raw,row})=>{
  const tabular=raw.includes('\t')?'\t':raw.includes(';')?';':raw.includes(',')?',':'';
  if(tabular){
   const cols=raw.split(tabular).map(s=>s.trim()).filter(Boolean);
   const base={row,raw,clave:cols[0]??'',hint:cols.length===3?cols[1]:''};
   if(cols.length<2)return {...base,quantity:null};
   if(cols.length>3)return {...base,quantity:null,error:`Trae ${cols.length} columnas. Deja solo clave y cantidad (o clave, marca y cantidad).`};
   if(cols.length===3&&NUMBER.test(cols[1]))return {...base,quantity:null,error:'Trae dos números. Deja solo clave y cantidad (o clave, marca y cantidad).'};
   // «736V 10,5» is a decimal written with a comma, not two columns.
   if(tabular===','&&cols.length===2&&/\s\d+$/.test(cols[0])&&/^\d+$/.test(cols[1]))return {...base,quantity:null,error:`La cantidad «${cols[0].split(/\s+/).pop()},${cols[1]}» trae decimales; escribe piezas enteras.`};
   const q=wholeQuantity(cols[cols.length-1]);
   return 'error' in q?{...base,quantity:null,error:q.error}:{...base,quantity:q.quantity};
  }
  const parts=raw.split(/\s+/).filter(Boolean);
  const last=parts[parts.length-1]??'';
  if(parts.length<2||!NUMBER.test(last))return {row,raw,clave:parts[0]??'',hint:parts.slice(1).join(' '),quantity:null};
  const words=parts.slice(0,-1);
  const base={row,raw,clave:words[0],hint:words.slice(1).join(' ')};
  const numbers=words.slice(1).filter(w=>NUMBER.test(w));
  if(numbers.length)return {...base,quantity:null,error:'Trae varios números. Deja solo clave y cantidad (o clave, marca y cantidad).'};
  const q=wholeQuantity(last);
  return 'error' in q?{...base,quantity:null,error:q.error}:{...base,quantity:q.quantity};
 });
}

/** Sum repeated claves (same clave and hint) so a pasted list never yields two slip lines for one product. */
export function mergeLines(lines:ListLine[]):ListLine[]{
 const out=new Map<string,ListLine>();
 for(const l of lines){
  if(l.error||l.quantity===null){out.set('row:'+l.row,l);continue;}
  const k=normalizeKey(l.clave)+'|'+normalizeKey(l.hint);const prev=out.get(k);
  if(!prev){out.set(k,l);continue;}
  const quantity=(prev.quantity??0)+l.quantity;
  out.set(k,{...prev,quantity,raw:prev.raw+' + '+l.raw,...(quantity>MAX_LINE_QUANTITY?{quantity:null,error:`Repetida: suma ${pieces(quantity)} piezas y el máximo es ${pieces(MAX_LINE_QUANTITY)} por renglón.`}:{})});
 }
 return [...out.values()];
}

/**
 * The same limits Odoo checks before reserving (supply-reservations/2), said per product: Odoo only answers
 * «invalid_request» for the whole request (production 03/12: 257 products and quantities like 9.99).
 */
export function slipProblems(items:readonly {product:PickProduct;quantity:string}[]):string[]{
 const problems:string[]=[];
 if(items.length>MAX_REQUEST_LINES)problems.push(`Tu solicitud tiene ${items.length} productos y el máximo es ${MAX_REQUEST_LINES} por envío. Quita ${items.length-MAX_REQUEST_LINES} y mándalos en otra solicitud.`);
 for(const {product,quantity} of items){
  const label=`${product.code||claveOf(product)} (${restOf(product)})`;
  if(!quantity.trim()){problems.push(`${label}: falta la cantidad.`);continue;}
  const q=wholeQuantity(quantity);
  if('error' in q)problems.push(`${label}: ${q.error}`);
 }
 return problems;
}

/** Odoo (19.0.2.6.0+) names what failed in «detail»: the product and quantity, or the cap. */
export const describeRejection=describeQuantityDetail;

/** Why Odoo answered «invalid_request» to a kept request body, in words (Odoo itself names no line). */
export function sentBodyProblems(body:Record<string,unknown>):string[]{
 const lines=Array.isArray(body.lines)?body.lines as {quantity?:unknown}[]:[];
 const problems:string[]=[];
 if(lines.length>MAX_REQUEST_LINES)problems.push(`Llevaba ${lines.length} productos y el máximo es ${MAX_REQUEST_LINES} por solicitud.`);
 const notWhole=lines.filter(l=>typeof l.quantity!=='number'||!Number.isInteger(l.quantity)).length;
 if(notWhole)problems.push(`${notWhole} ${notWhole===1?'producto llevaba':'productos llevaban'} cantidad con decimales; deben ser piezas enteras.`);
 const tooMany=lines.filter(l=>typeof l.quantity==='number'&&l.quantity>MAX_LINE_QUANTITY).length;
 if(tooMany)problems.push(`${tooMany} ${tooMany===1?'producto pasaba':'productos pasaban'} de ${pieces(MAX_LINE_QUANTITY)} piezas.`);
 return problems;
}

/** «CAT-MEF-303-FORTRO-R1478F» → brand FORTRO, clave R1478F (operational codes: CAT-<owner>-<n>-<brand>-<clave>). */
export function catParts(code:string){
 const m=/^CAT-[^-]+-\d+-([^-]+)-(.+)$/i.exec(code.trim());
 return m?{brand:m[1].trim(),clave:m[2].trim()}:null;
}

/** Since 2027-01 `code` is the identifier; the old code travels apart and still names brand and clave. */
const oldParts=(p:PickProduct)=>catParts(p.internalCode??p.code);

/** Every spelling of a product's clave that a pasted clave may equal exactly. */
function claves(p:PickProduct){
 return [claveOf(p),p.code,p.internalCode??'',p.key??'',oldParts(p)?.clave??''].map(normalizeKey).filter(Boolean);
}
const noZeros=(k:string)=>k.replace(/^0+(?=.)/,'');

/**
 * Decide from the server results for one clave. Only an exact clave is added without asking: the clave in the name,
 * the code, the catalog key or the clave inside the CAT code (production 11/12: «R1478F FORTRO 100» has name
 * «R1478 · …» and code CAT-MEF-303-FORTRO-R1478F, and was offered as «parecida»). Excel drops leading zeros
 * («00139» → 139), so a unique match ignoring them is exact too. A brand column narrows by catalog brand or the
 * brand inside the code; when it leaves nothing but the clave exists in another brand, that is offered, never hidden.
 */
export function resolveLine<T extends PickProduct>(line:ListLine,results:readonly T[]):Resolution<T>{
 if(!line.clave)return {kind:'invalid',line,reason:'Falta la clave.'};
 if(line.error)return {kind:'invalid',line,reason:line.error};
 if(line.quantity===null||!(line.quantity>0))return {kind:'invalid',line,reason:'Falta la cantidad (escribe la clave y luego la cantidad).'};
 const key=normalizeKey(line.clave),hint=normalizeKey(line.hint);
 const hintWords=line.hint.split(/\s+/).map(normalizeKey).filter(Boolean);
 const words=(p:T)=>new Set([...`${p.code} ${p.internalCode??''} ${p.name}`.split(/[\s\-·,()[\]]+/),p.brand??'',oldParts(p)?.brand??''].map(normalizeKey).filter(Boolean));
 const byHint=hintWords.length?results.filter(p=>{const w=words(p);return hintWords.every(h=>w.has(h));}):results;
 const whole=exact(results,key+hint);if(hint&&whole.length===1)return {kind:'found',line,product:whole[0]};
 const exactHits=exact(byHint,key);
 if(exactHits.length===1)return {kind:'found',line,product:exactHits[0]};
 if(exactHits.length>1)return {kind:'review',line,options:exactHits.slice(0,6)};
 const zeroHits=byHint.filter(p=>claves(p).some(c=>noZeros(c)===noZeros(key)));
 if(zeroHits.length===1)return {kind:'found',line,product:zeroHits[0]};
 if(byHint.length)return {kind:'review',line,options:(zeroHits.length?zeroHits:byHint).slice(0,6)};
 const elsewhere=exact(results,key);
 if(hintWords.length&&elsewhere.length){
  const brands=[...new Set(elsewhere.map(p=>p.brand||oldParts(p)?.brand||'').filter(Boolean))];
  return {kind:'review',line,options:elsewhere.slice(0,6),note:`No existe en ${line.hint.trim()}${brands.length?`; existe en ${brands.join(', ')}`:''}. Elige solo si es la misma pieza.`};
 }
 return {kind:'missing',line};
}
const exact=<T extends PickProduct>(list:readonly T[],key:string)=>list.filter(p=>claves(p).includes(key));

/** Run lookups with a bounded number in flight (the portal uses 1: see BulkPaste). */
export async function inBatches<A,B>(items:readonly A[],size:number,work:(item:A)=>Promise<B>,signal?:AbortSignal):Promise<B[]>{
 const out:B[]=new Array(items.length);let next=0;
 async function worker(){while(next<items.length){if(signal?.aborted)throw new DOMException('Aborted','AbortError');const i=next++;out[i]=await work(items[i]);}}
 await Promise.all(Array.from({length:Math.min(size,items.length)},worker));
 return out;
}
