import {useEffect,useRef,useState} from 'react';
import type {Contact} from './real-api';
import s from './CustomerDirectory.module.css';
type Props={customers:Contact[];companyId:string;status:'loading'|'error'|'ready';onVisits:()=>void;onApplications:()=>void;searchContacts?:(query:string)=>Promise<Contact[]>;contactsOnly?:boolean};
const normalize=(text:string)=>text.normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLocaleLowerCase('es-MX').trim();
export function CustomerDirectory({customers,companyId,status,onVisits,onApplications,searchContacts,contactsOnly=false}:Props){
 const [search,setSearch]=useState('');
 const [selectedId,setSelectedId]=useState<string|null>(null);
 const visible=customers.filter(customer=>normalize(`${customer.name} ${customer.id}`).includes(normalize(search)));
 const selected=customers.find(customer=>customer.id===selectedId);
 // contactsOnly: the authorized list and its editable file live in the shared customer workspace above.
 return <section className={s.directory} aria-label={contactsOnly?'Contactos sin autorizar':'Clientes autorizados'}>
  <div className={s.intro}><div><p className={s.eyebrow}>Directorio · Empresa {companyId}</p><p>{contactsOnly?'Busca contactos existentes que aún no están autorizados, para revisar duplicados antes de aprobar altas.':'Consulta los clientes autorizados para esta empresa. La autorización no concede crédito.'}</p></div><div className={s.actions}><button type="button" onClick={onApplications}>Revisar altas</button><button type="button" onClick={onVisits}>Ir a visitas extraordinarias</button></div></div>
  {status==='loading'&&<p role="status">Consultando clientes…</p>}
  {status==='error'&&<p role="alert">No se pudo consultar el directorio. Pulsa Actualizar para reintentar.</p>}
  {status==='ready'&&!contactsOnly&&<>
   <label className={s.search}>Buscar cliente<input type="search" value={search} placeholder="Nombre o referencia" onChange={event=>setSearch(event.target.value)}/></label>
   <p className={s.count} role="status">{visible.length} de {customers.length} clientes</p>
   {!customers.length?<p>No hay clientes autorizados para esta empresa.</p>:!visible.length?<p>No encontramos coincidencias. Prueba otro nombre o referencia.</p>:<div className={s.layout}>
    <ul className={s.list}>{visible.map(customer=><li key={customer.id}><button type="button" aria-label={`Ver ${customer.name}`} aria-pressed={customer.id===selectedId} onClick={()=>setSelectedId(customer.id)}><span className={s.name}>{customer.name}</span><span className={s.address}>{customer.address||'Domicilio no disponible'}</span><span className={s.reference}>{customer.id}</span></button></li>)}</ul>
    <section className={s.detail} aria-label="Detalle del cliente">{selected?<><p className={s.eyebrow}>Cliente autorizado</p><h2>{selected.name}</h2><dl><dt>Referencia</dt><dd>{selected.id}</dd><dt>Domicilio registrado</dt><dd>{selected.address||'No disponible'}</dd>{selected.phone&&<><dt>Teléfono</dt><dd>{selected.phone}</dd></>}</dl><p className={s.note}>Consulta básica. La edición de datos y el historial comercial aún no están disponibles aquí.</p></>:<p>Selecciona un cliente para consultar su domicilio y referencia.</p>}</section>
   </div>}
  </>}
  {status==='ready'&&searchContacts&&<ContactLookup searchContacts={searchContacts}/> }
 </section>;
}

function ContactLookup({searchContacts}:{searchContacts:(query:string)=>Promise<Contact[]>}) {
 const [query,setQuery]=useState('');
 const [contacts,setContacts]=useState<Contact[]>([]);
 const [selectedId,setSelectedId]=useState<string|null>(null);
 const [status,setStatus]=useState<'idle'|'loading'|'ready'|'error'>('idle');
 const generation=useRef(0);
 useEffect(()=>()=>{generation.current+=1;},[]);
 function reset(){generation.current+=1;setContacts([]);setSelectedId(null);setStatus('idle');}
 async function search(){
  const term=query.trim();
  if(term.length<2||term.length>100)return;
  reset();
  const ticket=generation.current;
  setStatus('loading');
  try {
   const rows=await searchContacts(term);
   if(ticket===generation.current){setContacts(rows);setStatus('ready');}
  } catch {
   if(ticket===generation.current)setStatus('error');
  }
 }
 const selected=contacts.find(contact=>contact.id===selectedId);
 return <section aria-label="Consulta de contactos">
  <h2>Buscar contactos</h2>
  <p>Consulta por nombre o teléfono. Encontrar un contacto no lo convierte en cliente autorizado ni lo habilita para visitas.</p>
  <form onSubmit={event=>{event.preventDefault();void search();}}>
   <label className={s.search}>Nombre o teléfono del contacto<input type="search" value={query} minLength={2} maxLength={100} onChange={event=>{setQuery(event.target.value);reset();}}/></label>
   <div className={s.actions}><button type="submit" disabled={status==='loading'||query.trim().length<2||query.trim().length>100}>Buscar contactos</button><button type="button" onClick={()=>{setQuery('');reset();}}>Limpiar búsqueda</button></div>
  </form>
  <p className={s.note}>De 2 a 100 caracteres. Hasta 20 contactos por búsqueda; afina el nombre o teléfono si hace falta.</p>
  {status==='loading'&&<p role="status">Buscando contactos…</p>}
  {status==='error'&&<p role="alert">No fue posible buscar contactos. Revisa la sesión y conexión.</p>}
  {status==='ready'&&<><p className={s.count} role="status">{contacts.length} contactos encontrados</p>{!contacts.length?<p>No encontramos contactos para esta búsqueda.</p>:<div className={s.layout}>
   <ul className={s.list}>{contacts.map(contact=><li key={contact.id}><button type="button" aria-label={`Ver contacto ${contact.name}`} aria-pressed={selectedId===contact.id} onClick={()=>setSelectedId(contact.id)}><span className={s.name}>{contact.name}</span><span className={s.address}>{contact.address||'Domicilio no disponible'}</span><span className={s.reference}>{contact.id}</span></button></li>)}</ul>
   <section className={s.detail} aria-label="Detalle del contacto">{selected?<><p className={s.eyebrow}>Contacto · Sólo consulta</p><h3>{selected.name}</h3><dl><dt>Referencia</dt><dd>{selected.id}</dd><dt>Domicilio registrado</dt><dd>{selected.address||'No disponible'}</dd>{selected.phone&&<><dt>Teléfono</dt><dd>{selected.phone}</dd></>}</dl></>:<p>Selecciona un contacto para consultar sus datos.</p>}</section>
  </div>}</>}
 </section>;
}
