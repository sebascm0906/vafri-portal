// Pieces are whole (owner 2026-12-04: «Sí, exige piezas enteras en todos»). Units round to 0.01 in Odoo 19, so a
// rounding check alone let 9.99 pieces through; Odoo now rejects decimals and names the product in «detail».

// Owner 2026-12-07 (almacén Morelia): «26 Units» se lee raro; las piezas se muestran como «pzas».
// Every active product is in Odoo's «Units» (en_US name of «Unidades»), so the label is a presentation choice.
const PIECE_UNITS=/^(units?|unit\(s\)|unidad(es)?|piezas?|pzas?\.?|pz|pcs?)$/i;
/** Label for a unit of measure: «pzas» for pieces, the unit's own name otherwise (e.g. «Juego»). */
export function unitLabel(uom?:string|null):string{const t=(uom??'').trim();return !t||PIECE_UNITS.test(t)?'pzas':t;}

/** Attributes for a quantity field in pieces: numeric keyboard, steps of one. */
export const PIECE_INPUT={type:'number',inputMode:'numeric',step:1} as const;

export function isWholePieces(value:string|number,min=1):boolean{
 const text=String(value).trim();const n=Number(text);
 return text!==''&&Number.isFinite(n)&&Number.isInteger(n)&&n>=min;
}

/** What is wrong with a typed quantity of pieces, or null. */
export function piecesProblem(value:string,min=1):string|null{
 const text=value.trim();if(!text)return 'Captura la cantidad.';
 const n=Number(text);if(!Number.isFinite(n))return 'Captura un número de piezas.';
 if(!Number.isInteger(n))return `La cantidad ${text} trae decimales; usa piezas enteras.`;
 if(n<min)return min<=0?'La cantidad no puede ser negativa.':`Captura al menos ${min} ${min===1?'pieza':'piezas'}.`;
 return null;
}

const fmt=(n:number)=>n.toLocaleString('es-MX',{maximumFractionDigits:3});

/** Odoo names what failed in «detail»: the product and quantity, or a limit. */
export function describeQuantityDetail(detail:unknown):string|null{
 if(!detail||typeof detail!=='object')return null;
 const d=detail as Record<string,unknown>;
 const num=(v:unknown)=>typeof v==='number'&&Number.isFinite(v)?v:null;
 const str=(v:unknown)=>typeof v==='string'?v.trim():'';
 const who=str(d.productCode)?`${str(d.productCode)}${str(d.productName)?` (${str(d.productName)})`:''}`:`El producto ${num(d.productId)??''}`.trim();
 switch(d.reason){
  case 'too_many_lines':return num(d.lines)!==null&&num(d.max)!==null?`Llevaba ${d.lines} productos y el máximo es ${d.max} por solicitud.`:null;
  case 'quantity_not_whole':return num(d.quantity)!==null?`${who}: la cantidad ${d.quantity} trae decimales; deben ser piezas enteras.`:null;
  case 'quantity_invalid':{const min=num(d.min)??1,max=num(d.max);
   return `${who}: la cantidad${num(d.quantity)!==null?` ${fmt(d.quantity as number)}`:''} no es válida; ${max!==null?`debe ser de ${min} a ${fmt(max)} piezas`:`deben ser al menos ${min} ${min===1?'pieza':'piezas'}`}.`;}
  case 'duplicate_product':return `${who}: viene dos veces en la solicitud.`;
  case 'stock_insufficient':{const lines=shortageLines(d);if(!lines.length)return null;
   const shown=lines.slice(0,6).map(l=>`${l.productCode||'Producto '+l.productId} (pediste ${fmt(l.requested)}, hay ${fmt(l.available)})`).join('; ');
   return `No alcanza la existencia en ${lines.length} ${lines.length===1?'producto':'productos'}: ${shown}${lines.length>6?` y ${lines.length-6} más`:''}.`;}
  default:return null;
 }
}

export type ShortLine={productId:number;productCode:string;requested:number;available:number};
/** The products Odoo said do not fit (stock_insufficient «detail», 19.0.2.6.1+). */
export function shortageLines(detail:unknown):ShortLine[]{
 if(!detail||typeof detail!=='object')return [];
 const d=detail as Record<string,unknown>;if(d.reason!=='stock_insufficient'||!Array.isArray(d.lines))return [];
 return d.lines.flatMap(x=>{const l=x as Record<string,unknown>;
  return typeof l.productId==='number'&&typeof l.requested==='number'&&typeof l.available==='number'
   ?[{productId:l.productId,productCode:typeof l.productCode==='string'?l.productCode:'',requested:l.requested,available:Math.max(0,l.available)}]:[];});
}
