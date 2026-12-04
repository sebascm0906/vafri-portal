// Pieces are whole (owner 2026-12-04: «Sí, exige piezas enteras en todos»). Units round to 0.01 in Odoo 19, so a
// rounding check alone let 9.99 pieces through; Odoo now rejects decimals and names the product in «detail».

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
   return `${who}: la cantidad${num(d.quantity)!==null?` ${d.quantity}`:''} no es válida; ${max!==null?`debe ser de ${min} a ${max} piezas`:`deben ser al menos ${min} ${min===1?'pieza':'piezas'}`}.`;}
  case 'duplicate_product':return `${who}: viene dos veces en la solicitud.`;
  default:return null;
 }
}
