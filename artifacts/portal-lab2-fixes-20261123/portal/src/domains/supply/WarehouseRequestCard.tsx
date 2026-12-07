import type {InboxItem,InboxScope} from './inbox';
import {PreparationForm} from './PreparationForm';
import styles from './Supply.module.css';
import {unitLabel} from '@/lib/pieces';
const dateLabel=(value:string)=>{
 const date=new Date(value);
 return Number.isNaN(date.getTime())?value:new Intl.DateTimeFormat('es-MX',{day:'numeric',month:'short',year:'numeric',hour:'2-digit',minute:'2-digit',timeZone:'America/Mexico_City'}).format(date);
};
export function WarehouseRequestCard({item,scope,csrf,onDone}:{item:InboxItem;scope:InboxScope;csrf?:string;onDone:()=>void}){
 const completed=!!item.preparations?.length&&item.preparations.every(p=>p.result);
 return <article className={`${styles.panel} ${styles.requestCard}`}>
  <header className={styles.requestHeader}>
   <div><p className={styles.cardLabel}>SOLICITUD DE RUTA</p><h2>{item.routeName}</h2><p className={styles.seller}><span>Vendedor</span>{item.sellerName}</p></div>
   <span className={`${styles.statusBadge} ${completed?styles.statusPrepared:''}`}>{completed?'Preparada':'Recibida'}</span>
  </header>
  <div className={styles.requestMeta}><span>Recibida <time dateTime={item.createdAt}>{dateLabel(item.createdAt)} · CDMX</time></span><details><summary>Ver folio completo</summary><code>{item.requestId}</code></details></div>
  <ul className={styles.requestLines}>{item.lines.map(line=>{
   const receipt=item.preparations?.find(p=>p.linkId===line.linkId)?.result;
   const result=receipt?.lines.find(l=>l.productId===line.productId);
   return <li key={`${line.linkId??line.warehouseId}:${line.productId}`}>
    <div className={styles.productHeading}><h3>{line.productName}</h3><p>{line.physicalWarehouseName} <span aria-hidden="true">·</span> {unitLabel(line.uomName)}</p></div>
    <dl className={styles.quantityGrid}>
     <div><dt>Solicitado</dt><dd>{line.quantity}</dd></div>
     <div className={result?styles.preparedQuantity:''}><dt>Preparado</dt><dd>{result?result.quantity:'—'}</dd></div>
     <div className={result&&result.missing>0?styles.missingQuantity:''}><dt>Faltante</dt><dd>{result?result.missing:'—'}</dd></div>
    </dl>
    {result?.reason&&<div className={styles.shortageNote}><strong>Motivo del faltante</strong><p>{result.reason}</p></div>}
   </li>;
  })}</ul>
  {item.preparations?.map(p=>p.result?<div className={styles.loadState} key={p.linkId}><span aria-hidden="true">{p.result.loadId?'◷':'—'}</span><div><strong>{item.lines.find(l=>l.linkId===p.linkId)?.physicalWarehouseName} · {p.result.loadId?'Carga preparada':'Sin mercancía preparada'}</strong><p>{p.result.loadId?'Consulta la aceptación y la salida en el flujo de recepción de la carga. Este comprobante conserva la preparación registrada.':'Si todavía se necesita mercancía, se deberá enviar una nueva solicitud.'}</p></div></div>:p.canPrepare&&csrf?<PreparationForm key={p.linkId} item={item} linkId={p.linkId} scope={scope} csrf={csrf} onDone={onDone}/>:null)}
 </article>;
}
