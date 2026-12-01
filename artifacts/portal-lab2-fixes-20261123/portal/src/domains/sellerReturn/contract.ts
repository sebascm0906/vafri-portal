/** «Solicitar regreso» of the web seller (Odoo `/portal/seller/return`, module vafri_seller_web_return). */
export type ReturnLine={productId:string;name:string;quantity:number};
export type ReturnStatus={journeyId:string;state:'active'|'return_requested'|'difference'|'received'|'closed';revision:number;lines:ReturnLine[];blocker:string|null};

const STATES=['active','return_requested','difference','received','closed'] as const;
const isObj=(v:unknown):v is Record<string,unknown>=>typeof v==='object'&&v!==null&&!Array.isArray(v);

export function parseReturn(v:unknown):ReturnStatus{
 if(!isObj(v)||typeof v.journeyId!=='string'||!STATES.includes(v.state as never)||typeof v.revision!=='number'||!Array.isArray(v.lines)||!(v.blocker===null||typeof v.blocker==='string'))throw new Error('invalid_return');
 const lines=v.lines.map(l=>{if(!isObj(l)||typeof l.productId!=='string'||typeof l.name!=='string'||typeof l.quantity!=='number'||!Number.isInteger(l.quantity)||l.quantity<0)throw new Error('invalid_return');return {productId:l.productId,name:l.name,quantity:l.quantity};});
 return {journeyId:v.journeyId,state:v.state as ReturnStatus['state'],revision:v.revision,lines,blocker:v.blocker as string|null};
}

export const BLOCKER:Record<string,string>={
 pending_supply:'Tienes una solicitud de mercancía sin terminar. Espera a que Almacén la surta o cancélala.',
 pending_deliveries:'Hay ventas sin entregar. Registra la entrega antes de regresar.',
 stock_difference:'Lo que hay en tu carga no cuadra con tus ventas. Llama a Almacén.',
 stock_reserved:'Hay piezas apartadas en tu carga. Termina esas ventas antes de regresar.',
 journal_attribution_ambiguous:'Tu carga necesita revisión de Gerencia antes del regreso.',
 invalid_state:'Tu carga ya no permite solicitar el regreso.'};

export const ERROR:Record<string,string>={...BLOCKER,
 app_queue_unconfirmed:'Confirma que tu app ya envió todo.',
 journal_mismatch:'Hay operaciones que Odoo todavía no recibe. Abre la app, espera a que envíe todo y vuelve a intentar.',
 idempotency_conflict:'Ya se envió un regreso con otros datos. Toca «Actualizar».',
 assignment_required:'Necesitas una carga vigente para solicitar el regreso.',
 unsupported_rif_scope:'Tu carga no usa el cierre por ruta; solicita el regreso desde la app.',
 forbidden:'Tu acceso no permite solicitar el regreso de esta carga.',
 scope_mismatch:'La carga cambió. Toca «Actualizar».'};

export const STATE_LABEL:Record<ReturnStatus['state'],string>={active:'En ruta',return_requested:'Regreso solicitado',difference:'Diferencia en el conteo',received:'Recibido en almacén',closed:'Semana cerrada'};

export const totalPieces=(s:ReturnStatus)=>s.lines.reduce((n,l)=>n+l.quantity,0);
