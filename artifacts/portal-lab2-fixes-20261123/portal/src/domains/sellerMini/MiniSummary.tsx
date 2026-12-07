import type {MiniSummary as Summary,Totals} from './summary';
import {unitLabel} from '@/lib/pieces';
const number=(n:number)=>new Intl.NumberFormat('es-MX',{maximumFractionDigits:6}).format(n);
function Amounts({value}:{value:Totals}){return <>Físico: {number(value.quantity)} · Reservado: {number(value.reserved)} · Disponible: {number(value.available)}</>;}
export function MiniSummary({summary,configurationStatus}:{summary?:Summary;configurationStatus?:string}){
 if(!summary)return <section aria-label="Resumen de inventario"><h2>Resumen</h2><p>Resumen no disponible. El detalle conserva su paginación; no representa el total completo.</p></section>;
 return <section aria-label="Resumen de inventario"><h2>Total de la consulta</h2>{configurationStatus&&configurationStatus!=='ready'&&<p>Cobertura incompleta: faltan ubicaciones configuradas. Estos totales sólo incluyen las ubicaciones autorizadas vinculadas.</p>}<p>Incluye todas las páginas de esta búsqueda y tu ámbito autorizado.</p>{summary.pieceTotals?<p>Piezas · <Amounts value={summary.pieceTotals}/></p>:<><p>No existe un total convertible completo a piezas. Consulta cada unidad por separado.</p><ul>{summary.byUnit.map(u=><li key={u.uomId}>{unitLabel(u.uom)} · <Amounts value={u}/></li>)}</ul></>}
 <h3>Por marca</h3>{!summary.byBrand.length&&<p>Sin existencias para esta consulta.</p>}<ul>{summary.byBrand.map(b=><li key={b.brand===null?'unregistered':'brand:'+b.brand}><strong>{b.label}</strong>{b.pieceTotals?<p>Piezas · <Amounts value={b.pieceTotals}/></p>:<ul>{b.byUnit.map(u=><li key={u.uomId}>{unitLabel(u.uom)} · <Amounts value={u}/></li>)}</ul>}</li>)}</ul></section>;
}
