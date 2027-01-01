'use client';
import {useSyncExternalStore} from 'react';
import {SettlementWorkspace} from '../settlement/SettlementWorkspace';
import {InvoiceDiscountWorkspace} from '../invoiceDiscount/InvoiceDiscountWorkspace';
import {CompanyBillingInventory} from '../weeklyInvoicing/CompanyBillingInventory';
import {RifCatalog} from '../routeRif/RifCatalog';
import {WeeklyCloseWorkspace} from '../weeklyClose/WeeklyCloseWorkspace';
import {CustomerWorkspace} from '../customers/CustomerWorkspace';
import styles from './AccountingWorkspace.module.css';
const tabs=[['collections','Cobros'],['notes','Notas'],['close','Cierre semanal'],['rif','RIF por ruta'],['invoices','Inventario de facturación'],['discount','Descuento Mercado Libre'],['customers','Clientes']] as const;
type Tab=typeof tabs[number][0];
const subscribe=(cb:()=>void)=>{window.addEventListener('hashchange',cb);return()=>window.removeEventListener('hashchange',cb);};
const readTab=():Tab=>{const hash=window.location.hash.slice(1);return (tabs.find(([id])=>id===hash)?.[0])??'collections';};
/** Sections are chosen from the portal side menu (#hash); all stay mounted so drafts survive switching. */
export function AccountingWorkspace(){
 const active=useSyncExternalStore(subscribe,readTab,()=>'collections' as Tab);
 const label=tabs.find(([id])=>id===active)?.[1];
 return <main className={styles.workspace}>
  <div className={styles.intro}><p>FACTURACIÓN</p><h1>{label}</h1><span>Revisa los cobros, consulta saldos y da seguimiento al cierre de cada semana.</span></div>
  {/* Keep workspaces mounted: changing sections must not discard an unconfirmed operation. */}
  <div id="accounting-settlement" hidden={active!=='collections'&&active!=='notes'} className={styles.panel}><SettlementWorkspace role="accounting" view={active==='notes'?'notes':'collections'}/></div>
  <div id="accounting-close" hidden={active!=='close'} className={styles.panel}><WeeklyCloseWorkspace role="accounting"/></div>
  <div id="accounting-rif" hidden={active!=='rif'} className={styles.panel}><RifCatalog/></div>
  <div id="accounting-invoices" hidden={active!=='invoices'} className={styles.panel}><CompanyBillingInventory canConfirm/></div>
  <div id="accounting-discount" hidden={active!=='discount'} className={styles.panel}><InvoiceDiscountWorkspace/></div>
  <div id="accounting-customers" hidden={active!=='customers'} className={styles.panel}><CustomerWorkspace/></div>
 </main>;
}
