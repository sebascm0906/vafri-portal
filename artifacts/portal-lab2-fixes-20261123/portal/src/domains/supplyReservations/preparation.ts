import {unitLabel} from '@/lib/pieces';
// Almacén preparation (owner 2026-11-28): one row per product with Pidió (fixed), Disponible (system stock)
// and Surtir (editable). Surtir never exceeds Disponible; when Pidió > Disponible it starts at Disponible
// with a «Faltante» badge. Every row is accepted with «Listo»; «Terminar solicitud» needs all of them.
import type {Fraction,Product,Reservation} from './contract';
import {qty} from './Slip';

export const REDUCE_REASONS=['Sin existencia suficiente','Merma o producto dañado','Ajuste acordado con el vendedor','Otro'] as const;
export const INCREASE_REASONS=['Ajuste acordado con el vendedor','Otro'] as const;
export const ADDED_REASON='Agregado por Almacén';

export type PrepLine={productId:number;productName:string;productCode:string;catalogKey?:string;formula?:string;brand?:string;uom:string;rounding:number;
 /** Seller quantity; null for a product Almacén added. */requested:number|null;
 /** Last quantity saved on the server (draft), used to decide whether a reason is needed. */saved:number|null;
 available:number|null;input:string;reasonKind:string;reasonText:string;ready:boolean;added:boolean};

const onStep=(n:number,rounding:number)=>Math.abs(n/rounding-Math.round(n/rounding))<1e-6;
/** Largest quantity ≤ n that fits the unit's rounding (Disponible may be fractional for whole units). */
export function floorTo(n:number,rounding:number){return Math.max(0,Number((Math.floor(n/rounding+1e-9)*rounding).toFixed(3)));}
export function defaultQuantity(l:Pick<PrepLine,'requested'|'available'|'rounding'>){
 if(l.requested===null)return null;
 return l.available===null?l.requested:Math.min(l.requested,floorTo(l.available,Math.max(1,l.rounding)));  // whole pieces
}
export const shortage=(l:Pick<PrepLine,'requested'|'available'>)=>l.requested!==null&&l.available!==null&&l.requested>l.available+1e-9;

export function initialLines(f:Fraction):PrepLine[]{
 const original=new Map(f.originalLines.map(l=>[l.productId,l.quantity]));
 return f.draftLines.map(d=>{
  const requested=original.get(d.productId)??null;
  const available=f.availability?.[String(d.productId)]??null;
  const base={productId:d.productId,productName:d.productName,productCode:d.productCode,catalogKey:d.catalogKey,formula:d.formula,brand:d.brand,uom:d.uom,rounding:d.rounding,requested,saved:d.quantity,available,ready:false,added:requested===null};
  const fallback=defaultQuantity(base);
  // A draft saved earlier (older screen) is kept only while it still fits Disponible.
  const keepDraft=!!d.reason&&(available===null||d.quantity<=available+1e-9);
  const quantity=keepDraft?d.quantity:(fallback??d.quantity);
  const line:PrepLine={...base,input:requested===null&&!keepDraft&&!d.quantity?'':String(quantity),reasonKind:'',reasonText:keepDraft&&requested!==null?d.reason??'':'' };
  if(keepDraft&&requested!==null&&d.reason)line.reasonKind='Otro';
  else if(shortage(line))line.reasonKind=REDUCE_REASONS[0];
  return line;
 });
}

export function addedLine(p:Product):PrepLine{
 return {productId:p.id,productName:p.name,productCode:p.code,catalogKey:p.key,formula:p.formula,brand:p.brand,uom:p.uom,rounding:p.rounding,requested:null,saved:null,available:p.available??null,input:'',reasonKind:'',reasonText:'',ready:false,added:true};
}

export function needsReason(l:PrepLine){
 const n=Number(l.input);
 return l.added||(l.requested!==null&&n!==l.requested)||(l.saved!==null&&n!==l.saved);
}
export function reasonOptions(l:PrepLine):readonly string[]{
 return l.requested!==null&&Number(l.input)>l.requested?INCREASE_REASONS:REDUCE_REASONS;
}
export function reasonOf(l:PrepLine){
 const text=l.reasonText.trim();
 if(l.added)return text?`${ADDED_REASON}: ${text}`:ADDED_REASON;
 if(!l.reasonKind)return '';
 if(l.reasonKind==='Otro')return text;
 return text?`${l.reasonKind}: ${text}`:l.reasonKind;
}

/** Why a row cannot be accepted yet (null when it can). */
export function lineProblem(l:PrepLine):string|null{
 if(l.input.trim()===''||!Number.isFinite(Number(l.input)))return 'Captura la cantidad a surtir.';
 const n=Number(l.input);
 if(n<0)return 'La cantidad no puede ser negativa.';
 if(!Number.isInteger(n))return `Usa piezas enteras (${unitLabel(l.uom)}): ${l.input.trim()} trae decimales.`;
 if(!onStep(n,l.rounding))return `Usa la unidad del producto (${unitLabel(l.uom)}).`;
 if(l.added&&n<=0)return 'Captura cuánto vas a surtir o quita el producto.';
 if(l.available!==null&&n>l.available+1e-9)return `Solo hay ${qty(l.available)} disponibles.`;
 if(needsReason(l)&&!reasonOf(l))return 'Elige el motivo del cambio.';
 return null;
}

/** Surtir typed above Disponible: tell the person and go back to the default (owner rule 5). */
export function checkTyped(l:PrepLine,value:string):{line:PrepLine;message:string|null}{
 const n=Number(value);
 if(value.trim()!==''&&Number.isFinite(n)&&l.available!==null&&n>l.available+1e-9){
  const back=defaultQuantity(l);
  const input=back===null?'':String(back);
  const reasonKind=shortage(l)?REDUCE_REASONS[0]:'';
  return {line:{...l,input,reasonKind,ready:false},message:`No puedes surtir más de lo disponible: hay ${qty(l.available)} ${l.uom}. Surtir regresó a ${input||'vacío'}.`};
 }
 const next={...l,input:value,ready:false};
 if(!needsReason(next))next.reasonKind='';
 else if(!reasonOptions(next).includes(next.reasonKind))next.reasonKind=shortage(next)&&Number(value)<(next.requested??0)?REDUCE_REASONS[0]:'';
 return {line:next,message:null};
}

export const allReady=(lines:PrepLine[])=>lines.length>0&&lines.every(l=>l.ready&&!lineProblem(l));
export function finishLines(lines:PrepLine[]){
 return lines.map(l=>({productId:l.productId,quantity:Number(l.input),reason:needsReason(l)?reasonOf(l):''}));
}

/** Unsent work survives a reload on the same device; it is tied to the server revision. */
type Store=Pick<Storage,'getItem'|'setItem'|'removeItem'>;
export const prepKey=(r:Reservation,f:Fraction)=>`vafri:almacen:prep:${r.requestId}:${f.linkId}:${f.revision}`;
export function loadPrep(store:Store|undefined,key:string,base:PrepLine[]):PrepLine[]{
 try{
  const raw=store?.getItem(key);if(!raw)return base;
  const saved=JSON.parse(raw) as PrepLine[];if(!Array.isArray(saved))return base;
  const byId=new Map(saved.map(l=>[l.productId,l]));
  const merged=base.map(b=>{const s=byId.get(b.productId);return s?{...b,input:String(s.input??b.input),reasonKind:String(s.reasonKind??''),reasonText:String(s.reasonText??''),ready:!!s.ready}:b;});
  const extra=saved.filter(s=>s&&s.added&&!base.some(b=>b.productId===s.productId)&&Number.isSafeInteger(s.productId));
  // Disponible may have changed since: a stale quantity above it is not accepted.
  return [...merged,...extra].map(l=>l.available!==null&&Number(l.input)>l.available+1e-9?checkTyped(l,l.input).line:l);
 }catch{return base;}
}
export function savePrep(store:Store|undefined,key:string,lines:PrepLine[]){try{store?.setItem(key,JSON.stringify(lines));}catch{/* private mode: keep working without it */}}
export function clearPrep(store:Store|undefined,key:string){try{store?.removeItem(key);}catch{/* ignore */}}
