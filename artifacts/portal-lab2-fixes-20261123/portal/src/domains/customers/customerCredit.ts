import type {PortalScope} from '@/auth/portal-api';

export type AgingBucket={key:'0_30'|'31_60'|'61_89'|'90_plus';label:string;amount:string;count:number};
export type CustomerCredit={
 revision:string;customerId:string;canEdit:boolean;company:{id:string;name:string};
 mode:'credit'|'cash';creditLimit:string|null;available:string|null;balance:string;pendingCreditOrders:string|null;salesCompany:{id:string;name:string}|null;
 term:{label:string;blockDays:number;discountDays:number};
 aging:{oldestDays:number|null;state:'green'|'yellow'|'red'|'unknown';accountState:string;missingIssueDate:boolean;buckets:AgingBucket[]};
 sales:{cashAllowed:boolean;cashReason:string;creditAllowed:boolean;creditReason:string;discountsAllowed:boolean};
};

const MONEY=/^-?(0|[1-9][0-9]*)\.[0-9]{2}$/;
const BUCKETS=['0_30','31_60','61_89','90_plus'] as const;
const invalid=()=>new Error('Respuesta de crédito no válida.');
function object(value:unknown):Record<string,unknown>{if(!value||typeof value!=='object'||Array.isArray(value))throw invalid();return value as Record<string,unknown>;}
function text(value:unknown):string{if(typeof value!=='string')throw invalid();return value;}
function bool(value:unknown):boolean{if(typeof value!=='boolean')throw invalid();return value;}
function money(value:unknown):string{if(typeof value!=='string'||!MONEY.test(value))throw invalid();return value;}
function maybeMoney(value:unknown):string|null{return value===null?null:money(value);}
function count(value:unknown):number{if(typeof value!=='number'||!Number.isInteger(value)||value<0)throw invalid();return value;}

/** Parses GET /portal/customers/:id/credit, or the `credit` object of a POST result (scope checked by the caller). */
export function parseCredit(value:unknown,scope:PortalScope,customerId:string,canEdit?:boolean):CustomerCredit{
 const b=object(value);
 if(canEdit===undefined){
  const s=object(b.scope);
  if(b.contract!=='customer-credit/1'||s.identityId!==scope.identityId||s.accessId!==scope.accessId||s.companyId!==scope.companyId||b.customerId!==customerId)throw invalid();
 }
 const company=object(b.company);if(company.id!==scope.companyId)throw invalid();
 if(b.mode!=='credit'&&b.mode!=='cash')throw invalid();
 const term=object(b.term);const aging=object(b.aging);const sales=object(b.sales);
 const state=aging.state;if(state!=='green'&&state!=='yellow'&&state!=='red'&&state!=='unknown')throw invalid();
 const oldest=aging.oldestDays===null?null:count(aging.oldestDays);
 const rawBuckets=aging.buckets;if(!Array.isArray(rawBuckets)||rawBuckets.length!==4)throw invalid();
 const buckets=rawBuckets.map((v,i)=>{const x=object(v);if(x.key!==BUCKETS[i])throw invalid();return {key:BUCKETS[i],label:text(x.label),amount:money(x.amount),count:count(x.count)};});
 const creditLimit=maybeMoney(b.creditLimit);if((b.mode==='credit')!==(creditLimit!==null))throw invalid();
 return {revision:text(b.revision),customerId,canEdit:canEdit??bool(b.canEdit),company:{id:text(company.id),name:text(company.name)},
  mode:b.mode,creditLimit,available:maybeMoney(b.available),balance:money(b.balance),pendingCreditOrders:b.pendingCreditOrders===undefined?null:money(b.pendingCreditOrders),salesCompany:(()=>{const x=b.salesCompany as Record<string,unknown>|undefined;return x&&typeof x.id==='string'&&typeof x.name==='string'?{id:x.id,name:x.name}:null;})(),
  term:{label:text(term.label),blockDays:count(term.blockDays),discountDays:count(term.discountDays)},
  aging:{oldestDays:oldest,state,accountState:text(aging.accountState),missingIssueDate:bool(aging.missingIssueDate),buckets},
  sales:{cashAllowed:bool(sales.cashAllowed),cashReason:text(sales.cashReason),creditAllowed:bool(sales.creditAllowed),creditReason:text(sales.creditReason),discountsAllowed:bool(sales.discountsAllowed)}};
}

export const LIMIT_PATTERN=/^(0|[1-9][0-9]{0,11})(\.[0-9]{1,2})?$/;
export const validLimit=(value:string)=>LIMIT_PATTERN.test(value)&&Number(value)>0;

const pesosFormat=new Intl.NumberFormat('es-MX',{style:'currency',currency:'MXN'});
export const pesos=(value:string)=>pesosFormat.format(Number(value));

/** Same wording the seller app uses for its customer state. */
export const REASON_LABEL:Record<string,string>={
 authorized:'Autorizado',
 customer_not_authorized:'Cliente no autorizado en esta empresa',
 invoice_date_missing:'Hay una factura sin fecha de emisión',
 overdue_balance:'Tiene facturas con 90 días o más desde emisión',
 authorization_required:'Requiere autorización de crédito',
 credit_limit_reached:'Llegó a su límite de crédito',
};
export const LIGHT_LABEL={green:'Verde · 0–30 días',yellow:'Amarillo · 31–60 días',red:'Rojo · 61 días o más',unknown:'Sin dato'} as const;

export const CREDIT_ERRORS:Record<string,string>={
 revision_conflict:'El crédito cambió mientras editabas. Recarga la ficha y vuelve a capturar el cambio.',
 idempotency_conflict:'Esta solicitud ya se registró con otros datos. Recarga la ficha.',
 no_changes:'No hay cambios respecto al crédito actual.',
 reason_required:'Escribe el motivo del cambio.',
 invalid_credit_limit:'Escribe un límite mayor a cero, en pesos, con hasta dos decimales y sin comas.',
 forbidden:'Tu acceso no permite cambiar el crédito de este cliente.',
};
