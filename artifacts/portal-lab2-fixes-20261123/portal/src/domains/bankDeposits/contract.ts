import type {PortalScope} from '@/auth/portal-api';

/** Depósitos (owner 2026-11-28). Wire contract of /settlement/bank-deposits/* (Odoo vafri_bank_deposit). */
export type Journal={id:number;name:string;bank:string|null;last4:string|null};
export type Collection={id:string;orderName:string;customerName:string;sellerName:string;load:string|null;method:'cash'|'transfer';reference:string;amountCents:number;date:string};
export type OpenInvoice={id:number;name:string;partner:string;partnerId:number;date:string;total:number;residual:number};
export type Deposit={id:number;kind:'collections'|'invoice_payment';state:'confirmed'|'cancelled';date:string;journal:Journal;amountCents:number;collectedCents:number;
 differenceCents:number;differenceReason:string|null;reference:string;proofAvailable:boolean;partner:string|null;invoices:{id:number;name:string;paymentState:string}[];
 collections:Collection[];actor:string;cancelReason:string|null;cfdiError:string|null};
/** Credit invoice collected by the seller on route (vafri_credit_sale): reconciled when its invoice payment is recorded. */
export type CreditCollection={id:string;invoiceId:number;invoiceName:string;customerName:string;sellerName:string;amountCents:number;method:'cash'|'transfer';reference:string;date:string;proofAvailable:boolean};
export type Workspace={schemaVersion:1;scope:PortalScope;role:string;ready:{clearingJournal:boolean;differenceAccount:boolean;bankAccounts:boolean};
 journals:Journal[];pending:Collection[];openInvoices:OpenInvoice[];deposits:Deposit[];creditCollections:CreditCollection[]};
export type GlobalRecord={id:number;period:string;state:'posted'|'sent'|'error';error:string|null;actor:string;total:number;invoices:number;uuid:string|null};
export type GlobalPreview={schemaVersion:1;scope:PortalScope;period:string;closed:boolean;record:GlobalRecord|null;
 candidates:{order:string;customer:string;total:number;method:string;collectedOn:string}[]};

const obj=(x:unknown):x is Record<string,unknown>=>!!x&&typeof x==='object'&&!Array.isArray(x);
const str=(x:unknown):x is string=>typeof x==='string';
const int=(x:unknown):x is number=>Number.isSafeInteger(x);
const cents=(x:unknown)=>int(x)&&Number(x)>=0;
export const sameScope=(v:unknown,scope:PortalScope)=>obj(v)&&v.identityId===scope.identityId&&v.accessId===scope.accessId&&v.companyId===scope.companyId;
const journal=(j:unknown)=>obj(j)&&int(j.id)&&str(j.name)&&(j.bank===null||str(j.bank))&&(j.last4===null||str(j.last4));
const collection=(c:unknown)=>obj(c)&&['id','orderName','customerName','sellerName','reference','date'].every(k=>str(c[k]))&&['cash','transfer'].includes(String(c.method))&&cents(c.amountCents);
const fail=():never=>{throw new Error('No se pudo validar la respuesta de Odoo para esta empresa.');};

export function parseWorkspace(v:unknown,scope:PortalScope):Workspace{
 if(!obj(v)||v.schemaVersion!==1||!sameScope(v.scope,scope)||!str(v.role)||!obj(v.ready))return fail();
 if(!Array.isArray(v.journals)||!v.journals.every(journal))return fail();
 if(!Array.isArray(v.pending)||!v.pending.every(collection))return fail();
 if(!Array.isArray(v.openInvoices)||!v.openInvoices.every(i=>obj(i)&&int(i.id)&&str(i.name)&&str(i.partner)&&int(i.partnerId)&&typeof i.total==='number'&&typeof i.residual==='number'))return fail();
 if(!Array.isArray(v.deposits)||!v.deposits.every(d=>obj(d)&&int(d.id)&&['collections','invoice_payment'].includes(String(d.kind))&&['confirmed','cancelled'].includes(String(d.state))&&journal(d.journal)&&cents(d.amountCents)&&Array.isArray(d.collections)&&d.collections.every(collection)))return fail();
 // Older servers omit route credit collections: an empty list, never a failure.
 const credit=Array.isArray(v.creditCollections)?v.creditCollections.filter(c=>obj(c)&&str(c.id)&&int(c.invoiceId)&&str(c.invoiceName)&&str(c.customerName)&&str(c.sellerName)&&cents(c.amountCents)&&['cash','transfer'].includes(String(c.method))):[];
 return {...(v as unknown as Workspace),creditCollections:credit as CreditCollection[]};
}

export function parseGlobal(v:unknown,scope:PortalScope):GlobalPreview{
 if(!obj(v)||v.schemaVersion!==1||!sameScope(v.scope,scope)||!str(v.period)||typeof v.closed!=='boolean'||!Array.isArray(v.candidates))return fail();
 if(v.record!==null&&!(obj(v.record)&&int(v.record.id)&&['posted','sent','error'].includes(String(v.record.state))))return fail();
 return v as unknown as GlobalPreview;
}

export const MESSAGES:Record<string,string>={
 collection_not_pending:'Algún cobro ya se depositó o dejó de estar aplicado. Consulta de nuevo.',
 difference_reason_required:'El monto no coincide con los cobros elegidos: escribe el motivo de la diferencia.',
 difference_account_missing:'Falta configurar la cuenta de diferencias de depósito (la define el contador).',
 clearing_journal_missing:'Falta configurar el diario «Cobros por depositar» de esta empresa.',
 misc_journal_missing:'La empresa no tiene diario de operaciones varias.',
 invoice_not_open:'Alguna factura ya está pagada o no es de un mismo cliente.',
 amount_exceeds_residual:'El monto supera el saldo de las facturas elegidas.',
 period_not_closed:'La factura global solo se emite cuando el mes ya terminó.',
 nothing_to_invoice:'No hay ventas sin factura cobradas en ese mes.',
 already_issued:'La factura global de ese mes ya se emitió.',
 invalid_state:'El depósito ya estaba cancelado.',
 idempotency_conflict:'Esa operación ya se registró con otros datos. Consulta de nuevo.',
 scope_mismatch:'Cambió tu acceso o empresa. Ingresa nuevamente.',
 forbidden:'Tu acceso no permite esta operación.',unauthenticated:'Tu sesión venció. Ingresa nuevamente.',
 invalid_request:'Revisa los datos capturados (la ficha debe ser una foto PNG o JPG).',
 reason_required:'Escribe el motivo de la devolución.',
};

export const money=(cents:number)=>(cents/100).toLocaleString('es-MX',{style:'currency',currency:'MXN'});
export const pesos=(v:number)=>v.toLocaleString('es-MX',{style:'currency',currency:'MXN'});
export const day=(iso:string)=>iso.split('-').reverse().join('/');
/** «$1,234.50» or «1234.5» typed by the clerk → integer cents, or null when it is not a valid amount. */
export function toCents(text:string):number|null{
 const clean=text.replace(/[$,\s]/g,'');
 if(!/^\d+(\.\d{1,2})?$/.test(clean))return null;
 const value=Math.round(Number(clean)*100);
 return value>0?value:null;
}
export function previousMonth(today=new Date()):string{
 const d=new Date(today.getFullYear(),today.getMonth()-1,1);
 return `${d.getFullYear()}-${String(d.getMonth()+1).padStart(2,'0')}`;
}
