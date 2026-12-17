'use client';
import {useEffect,useRef,useState} from 'react';
import {CARRIERS,type Carrier,parseProducts,parseCustomers,ReservationAccessError,type ReservationScope,type Reservation,type Product,type Customer} from './contract';
import {reservationRequest} from './client';
import type {Command} from './Workspace';
import {ProductPicker} from './ProductPicker';
import {BulkPaste,type BulkLine} from './BulkPaste';
import {MAX_LINE_QUANTITY,MAX_REQUEST_LINES,slipProblems} from './quickCapture';
import type {ShortLine} from '@/lib/pieces';
import req from './Requests.module.css';
import {Clave,FolioBar,Track,qty,when} from './Slip';
import {unitLabel} from '@/lib/pieces';
export function VendorRequests({scope,capabilities,rows,command,disabled,onDenied,shortage=null,onShortageApplied}:{scope:ReservationScope;capabilities:string[];rows:Reservation[];command:Command;disabled:boolean;onDenied:()=>void;shortage?:ShortLine[]|null;onShortageApplied?:()=>void}){
 const [purpose,setPurpose]=useState('resupply'),[customer,setCustomer]=useState(''),[mode,setMode]=useState('truck'),[carrier,setCarrier]=useState<Carrier|''>(''),[query,setQuery]=useState(''),[customerQuery,setCustomerQuery]=useState('');
 const [products,setProducts]=useState<Product[]>([]),[customers,setCustomers]=useState<Customer[]>([]),[selected,setSelected]=useState<Record<number,{product:Product;quantity:string;seq:number}>>({}),[error,setError]=useState(''),[loading,setLoading]=useState(false),[cursor,setCursor]=useState<number|null>(null),[customerCursor,setCustomerCursor]=useState<number|null>(null);
 // The sliding session renews scope.expiresAt on every session check (owner 2026-11-28: «se sigue refrescando»):
 // lists depend on who/where only, and requests read the latest scope, so nothing reloads while typing.
 const live=useRef(scope);live.current=scope;const scopeKey=JSON.stringify({...scope,expiresAt:0});
 const paging=useRef(false),generation=useRef(0),customerGeneration=useRef(0),focusProduct=useRef<number|null>(null),searchInput=useRef<HTMLInputElement|null>(null),seq=useRef(0),quantityInputs=useRef(new Map<number,HTMLInputElement>());
 const [pagingBusy,setPagingBusy]=useState(false);
 const [resultsQuery,setResultsQuery]=useState(''),[productError,setProductError]=useState('');
 useEffect(()=>{const id=focusProduct.current;if(id!==null){quantityInputs.current.get(id)?.focus();focusProduct.current=null;}},[selected]);
 useEffect(()=>{const g=++generation.current;const abort=new AbortController();setLoading(true);setProductError('');setProducts([]);setCursor(null);const timer=setTimeout(()=>{void reservationRequest(live.current,'products?after=0&limit=50&q='+encodeURIComponent(query),undefined,abort.signal).then(v=>{const p=parseProducts(v,live.current);if(g===generation.current&&!abort.signal.aborted){setProducts(p.items);setResultsQuery(query);setCursor(p.nextCursor);}}).catch(e=>{if(g===generation.current&&!abort.signal.aborted){if(e instanceof ReservationAccessError)onDenied();else setProductError('No se pudo consultar el catálogo autorizado.');}}).finally(()=>{if(g===generation.current)setLoading(false);});},180);return()=>{clearTimeout(timer);abort.abort();};},[query,scopeKey]);
 useEffect(()=>{if(purpose!=='customer')return;let active=true;const cg=++customerGeneration.current;const abort=new AbortController();setCustomers([]);setCustomerCursor(null);const timer=setTimeout(()=>{void reservationRequest(live.current,'customers?after=0&limit=50&q='+encodeURIComponent(customerQuery),undefined,abort.signal).then(v=>{const p=parseCustomers(v,live.current);if(active&&cg===customerGeneration.current){setCustomers(p.items);setCustomerCursor(p.nextCursor);}}).catch(e=>{if(active){if(e instanceof ReservationAccessError)onDenied();else setError('No se pudieron consultar los clientes autorizados.');}});},180);return()=>{active=false;abort.abort();clearTimeout(timer);};},[purpose,customerQuery,scopeKey]);
 async function more(kind:'products'|'customers'){
  const after=kind==='products'?cursor:customerCursor;if(after===null||paging.current)return;paging.current=true;setPagingBusy(true);const g=generation.current,cg=customerGeneration.current;
  try{const raw=await reservationRequest(scope,`${kind}?after=${after}&limit=50&q=${encodeURIComponent(kind==='products'?query:customerQuery)}`);if(g!==generation.current||cg!==customerGeneration.current)return;
   if(kind==='products'){const p=parseProducts(raw,scope);if(p.nextCursor!==null&&p.nextCursor<=after)throw Error('cursor');setProducts(old=>[...old,...p.items.filter(x=>!old.some(y=>y.id===x.id))]);setCursor(p.nextCursor);}else{const p=parseCustomers(raw,scope);if(p.nextCursor!==null&&p.nextCursor<=after)throw Error('cursor');setCustomers(old=>[...old,...p.items.filter(x=>!old.some(y=>y.id===x.id))]);setCustomerCursor(p.nextCursor);}
  }catch(e){if(g===generation.current&&cg===customerGeneration.current){if(e instanceof ReservationAccessError)onDenied();else setError('No se pudo cargar la siguiente página.');}}finally{paging.current=false;setPagingBusy(false);}
 }
 async function send(){setError('');const rows=Object.values(selected).sort((a,b)=>b.seq-a.seq);
  if(!rows.length){setError('Agrega al menos un producto.');return;}
  const problems=slipProblems(rows);
  if(problems.length){setError(`No se envió. Corrige ${problems.length===1?'esto':'estos renglones'}: ${problems.slice(0,8).join(' · ')}${problems.length>8?` · y ${problems.length-8} más.`:''}`);return;}
  const lines=rows.map(({product,quantity})=>({productId:product.id,quantity:Number(quantity)}));
  if(purpose==='customer'&&(!customer||!customers.some(c=>c.id===Number(customer)))){setError('Selecciona un cliente autorizado para esta solicitud.');return;}
  if(purpose==='customer'&&mode==='parcel'&&!carrier){setError('Elige la paquetería: Paquete Express o Tres Guerras.');return;}
  await command('requests',{purpose,lines,...(purpose==='customer'?{customerId:Number(customer),fulfillment:mode,...(mode==='parcel'?{carrier}:{})}:{})});
 }
 // Newest line first, right under the search: no scrolling down and back up between claves (owner 2026-12-02).
 const items=Object.values(selected).sort((a,b)=>b.seq-a.seq);
 const backToSearch=()=>{if(query!==''){generation.current++;setLoading(true);setQuery('');}searchInput.current?.focus();};
 // «Ajustar a lo disponible» (production 04/12): each short line goes down to what Odoo said is free; none left → removed.
 const [adjusted,setAdjusted]=useState('');
 useEffect(()=>{if(!shortage)return;let lowered=0,removed=0;const next={...selected};
  for(const l of shortage){const line=next[l.productId];if(!line)continue;const n=Math.floor(l.available);
   if(n>=1){next[l.productId]={...line,quantity:String(n)};lowered++;}else{delete next[l.productId];removed++;}}
  setSelected(next);
  setAdjusted(`Ajustamos ${lowered} ${lowered===1?'producto':'productos'} a lo disponible${removed?` y quitamos ${removed} sin existencia`:''}. Revisa y vuelve a enviar.`);
  onShortageApplied?.();},[shortage,selected,onShortageApplied]);
 const addMany=(lines:BulkLine[])=>setSelected(old=>{const next={...old};for(const {product,quantity} of lines){const prev=Number(next[product.id]?.quantity)||0;next[product.id]={product,quantity:String(Math.round((prev+quantity)*1000)/1000),seq:++seq.current};}return next;});
 const lookup=async(clave:string,signal:AbortSignal)=>parseProducts(await reservationRequest(live.current,'products?after=0&limit=100&q='+encodeURIComponent(clave),undefined,signal),live.current).items;
 const pieces=items.reduce((n,{quantity})=>n+(Number(quantity)||0),0);
 // Pieces are whole: the unit's rounding is 0.01 in Odoo 19, so stepping by it turned 10 into 9.99 (production 03/12).
 const step=(product:Product,quantity:string,dir:number)=>{const n=Math.round(Number(quantity)||0);const next=Math.min(MAX_LINE_QUANTITY,Math.max(0,n+dir));setSelected(old=>({...old,[product.id]:{product,quantity:next?String(next):'',seq:old[product.id]?.seq??++seq.current}}));};
 const choosePurpose=(value:string)=>{setPurpose(value);setCustomer('');setCustomerQuery('');};
 const finalFor=(r:Reservation,productId:number)=>{const rows=r.fractions.flatMap(f=>f.finalLines??[]).filter(l=>l.productId===productId);return rows.length?rows.reduce((n,l)=>n+l.quantity,0):null;};
 return <div className={req.stack}>
 <section className={req.sheet} aria-labelledby="nueva-solicitud"><h2 id="nueva-solicitud" className={req.sectionTitle}>Nueva solicitud</h2>
 <p className={req.intro}>Almacén revisa las cantidades y confirma la salida a tu camioneta. Se reservan todas las cantidades o ninguna.</p>
 <fieldset className={req.form} disabled={disabled||!capabilities.includes('supply.reserve')}>
 <div role="radiogroup" aria-label="Tipo de solicitud" className={req.segment}>
  {[['resupply','Mi camioneta'],['customer','Para un cliente']].map(([value,label])=><label key={value} className={req.segmentItem}><input type="radio" name="purpose" value={value} checked={purpose===value} onChange={()=>choosePurpose(value)}/><span>{label}</span></label>)}
 </div>
 {purpose==='customer'&&<div className={req.customer}>
  <label className={req.field}>Buscar cliente<input value={customerQuery} placeholder="Nombre del cliente" onChange={e=>{customerGeneration.current++;setCustomerQuery(e.target.value);setCustomer('');}}/></label>
  <label className={req.field}>Cliente autorizado<select value={customer} onChange={e=>setCustomer(e.target.value)}><option value="">Selecciona un cliente</option>{customers.map(c=><option key={c.id} value={c.id}>{c.name}</option>)}</select></label>
  {customerCursor!==null&&<button type="button" className={req.quiet} disabled={pagingBusy} onClick={()=>void more('customers')}>Más clientes</button>}
  <div role="radiogroup" aria-label="Modalidad" className={req.segment}>
   {[['truck','En mi camioneta'],['parcel','Paquetería']].map(([value,label])=><label key={value} className={req.segmentItem}><input type="radio" name="mode" value={value} checked={mode===value} onChange={()=>setMode(value)}/><span>{label}</span></label>)}
  </div>
  {mode==='parcel'&&<><label className={req.field}>Paquetería<select value={carrier} onChange={e=>setCarrier(e.target.value as Carrier|'')}><option value="">Elige la paquetería</option>{(Object.keys(CARRIERS) as Carrier[]).map(k=><option key={k} value={k}>{CARRIERS[k]}</option>)}</select></label>
  <p className={req.note}>Paquetería registra la salida de almacén; no confirma la entrega al cliente.</p></>}
 </div>}
 <ProductPicker inputRef={searchInput} query={query} resultsQuery={resultsQuery} options={products} loading={loading} disabled={disabled} error={productError} onQueryChange={value=>{generation.current++;setLoading(true);setQuery(value);}} onSelect={product=>{focusProduct.current=product.id;setSelected(old=>old[product.id]?{...old}:{...old,[product.id]:{product,quantity:'',seq:++seq.current}});}}/>
 {cursor!==null&&<button type="button" className={req.quiet} disabled={pagingBusy} onClick={()=>void more('products')}>Más productos</button>}
 <BulkPaste lookup={lookup} onAdd={addMany} disabled={disabled}/>
 <div className={req.slip}>
  <h3 className={req.slipTitle}>Tu solicitud</h3>{items.length>0&&<p className={req.note}>Escribe la cantidad y oprime Enter para buscar la siguiente clave. La última pieza agregada queda arriba.</p>}
  {!items.length?<p className={req.empty}>Busca un producto por nombre o clave y agrégalo aquí.</p>:<ul className={req.slipLines}>{items.map(({product,quantity})=><li key={product.id} className={req.slipLine}>
   <div className={req.product}><Clave name={product.name} code={product.code} catalogKey={product.key} formula={product.formula} brand={product.brand}/><span className={req.uom}>{unitLabel(product.uom)}</span></div>
   <div className={req.stepper}><button type="button" aria-label={`Menos ${product.name}`} onClick={()=>step(product,quantity,-1)}>−</button><input ref={node=>{if(node)quantityInputs.current.set(product.id,node);else quantityInputs.current.delete(product.id);}} aria-label={`Cantidad de ${product.name}`} type="number" inputMode="numeric" placeholder="0" min={1} max={MAX_LINE_QUANTITY} step={1} value={quantity} onKeyDown={e=>{if(e.key==='Enter'){e.preventDefault();backToSearch();}}} onChange={e=>setSelected(old=>({...old,[product.id]:{product,quantity:e.target.value,seq:old[product.id]?.seq??++seq.current}}))}/><button type="button" aria-label={`Más ${product.name}`} onClick={()=>step(product,quantity,1)}>+</button></div>
   <button type="button" className={req.remove} aria-label={`Quitar ${product.name}`} onClick={()=>setSelected(old=>{const next={...old};delete next[product.id];return next;})}>Quitar</button>
  </li>)}</ul>}
 </div>
 <div className={req.submitBar}>{items.length>0&&<p className={req.total}><strong>{items.length} {items.length===1?'producto':'productos'}</strong><span>{qty(pieces)} en total</span></p>}{items.length>MAX_REQUEST_LINES&&<p role="status" className={req.error}>Máximo {MAX_REQUEST_LINES} productos por solicitud: quita {items.length-MAX_REQUEST_LINES} y mándalos en otra.</p>}<button type="button" className={req.submit} onClick={()=>void send()}>Reservar solicitud completa</button></div>
 </fieldset>{adjusted&&<p role="status" className={req.note}>{adjusted}</p>}{error&&<p role="alert" className={req.error}>{error}</p>}</section>
 <section aria-labelledby="mis-solicitudes"><h2 id="mis-solicitudes" className={req.sectionTitle}>Mis solicitudes</h2>{!rows.length?<p className={req.empty}>Aún no hay solicitudes en este recorrido. La primera que envíes aparecerá aquí con su avance.</p>:<ul className={req.requests}>{rows.map(r=>{const done=r.state==='completed';return <li key={r.requestId} className={req.request} data-state={r.state}>
  <div className={req.requestTop}><h3>{r.purpose==='resupply'?'Resurtido de camioneta':`Para ${r.customerName}`}</h3><p>{when(r.createdAt)}{r.purpose==='customer'?(r.fulfillment==='parcel'?`, por ${r.carrier?CARRIERS[r.carrier]:'paquetería'}`:', en tu camioneta'):''}</p></div>
  <Track state={r.state}/>
  <table className={req.table}><thead><tr><th scope="col">Producto</th><th scope="col">Pedido</th>{done&&<th scope="col">Surtido</th>}</tr></thead><tbody>{r.originalLines.map(l=>{const fin=finalFor(r,l.productId);return <tr key={`${l.linkId}:${l.productId}`} data-short={done&&fin!==null&&fin<l.quantity||undefined}><th scope="row"><Clave name={l.productName} code={l.productCode} catalogKey={l.catalogKey} formula={l.formula} brand={l.brand}/></th><td>{qty(l.quantity)} <span className={req.uom}>{unitLabel(l.uom)}</span></td>{done&&<td>{fin===null?'—':qty(fin)}</td>}</tr>;})}</tbody></table>
  {r.fractions.length>1&&<ul className={req.fractions}>{r.fractions.map(f=><li key={f.linkId}>{f.physicalWarehouseName}: {stateLabel[f.state]??f.state}</li>)}</ul>}
  <div className={req.requestFoot}>
   <FolioBar scope={scope} request={r}/>
   {r.canCancel&&capabilities.includes('supply.cancel-own')&&<button type="button" className={req.cancel} disabled={disabled} onClick={()=>void command('cancel',{requestId:r.requestId,revision:r.revision})}>Cancelar solicitud y liberar su reserva</button>}
  </div>
 </li>;})}</ul>}</section>
 </div>;
}
export const stateLabel:Record<string,string>={reserved:'Reservada',preparing:'En preparación',completed:'Surtida',cancelled:'Cancelada',released:'Liberada',confirmed:'Movimiento confirmado'};
