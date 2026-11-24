export type Totals={quantity:number;reserved:number;available:number};
export type UnitTotals=Totals&{uomId:number;uom:string};
export type MiniSummary={piecesComplete:boolean;pieceTotals:Totals|null;unconvertedUomIds:number[];byUnit:UnitTotals[];byBrand:{brand:string|null;label:string;pieceTotals:Totals|null;byUnit:UnitTotals[]}[]};
const bad=()=>Error('No se pudo validar el resumen completo del minialmacén.');
function obj(v:unknown):Record<string,unknown>{if(!v||typeof v!=='object'||Array.isArray(v))throw bad();return v as Record<string,unknown>;}
function totals(v:unknown):Totals{const t=obj(v);if(!['quantity','reserved','available'].every(k=>typeof t[k]==='number'&&Number.isFinite(t[k]))||Math.abs(Number(t.quantity)-Number(t.reserved)-Number(t.available))>1e-6)throw bad();return t as Totals;}
function units(v:unknown):UnitTotals[]{if(!Array.isArray(v))throw bad();const seen=new Set<number>();return v.map(x=>{const u=obj(x);const t=totals(u);if(!Number.isSafeInteger(u.uomId)||Number(u.uomId)<=0||typeof u.uom!=='string'||!u.uom||seen.has(Number(u.uomId)))throw bad();seen.add(Number(u.uomId));return {...t,uomId:Number(u.uomId),uom:u.uom};});}
export function parseSummary(value:unknown):MiniSummary{
 const v=obj(value);if(v.version!==1||v.scope!=='full_query'||typeof v.piecesComplete!=='boolean'||!Array.isArray(v.unconvertedUomIds)||v.unconvertedUomIds.some(x=>!Number.isSafeInteger(x)||x<=0)||new Set(v.unconvertedUomIds).size!==v.unconvertedUomIds.length||!Array.isArray(v.byBrand))throw bad();
 const byUnit=units(v.byUnit),unknown=v.unconvertedUomIds as number[];
 if(unknown.some(id=>!byUnit.some(u=>u.uomId===id))||v.piecesComplete!==(unknown.length===0)||(v.piecesComplete?v.pieceTotals===null:v.pieceTotals!==null))throw bad();
 const seen=new Set<string|null>();const byBrand=v.byBrand.map(x=>{const b=obj(x);if((b.brand!==null&&(typeof b.brand!=='string'||!b.brand))||typeof b.label!=='string'||!b.label||seen.has(b.brand as string|null))throw bad();seen.add(b.brand as string|null);const byUnit=units(b.byUnit);const mixed=byUnit.some(u=>unknown.includes(u.uomId));if(mixed?b.pieceTotals!==null:b.pieceTotals===null)throw bad();return {brand:b.brand as string|null,label:b.label,pieceTotals:b.pieceTotals===null?null:totals(b.pieceTotals),byUnit};});
 return {piecesComplete:v.piecesComplete,pieceTotals:v.pieceTotals===null?null:totals(v.pieceTotals),unconvertedUomIds:unknown,byUnit,byBrand};
}
