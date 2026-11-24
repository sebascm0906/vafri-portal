'use client';
import {useContext,useEffect,useMemo,useState} from 'react';
import {PortalScopeContext} from '@/auth/PortalGuard';
import {PortalApi} from '@/auth/portal-api';
import {ROLE_LABEL} from '@/domains/customers/contract';
import {DAYS,DAY_LABEL,ERRORS,parseCandidates,parseResult,parseRoute,parseRoutes,statusText,
 type Candidate,type CompanyResult,type Day,type PlanLine,type RouteDetail,type RouteSummary} from './contract';
import styles from './RoutePlanner.module.css';

type Tab=Day|'none';
const canonical=(lines:PlanLine[])=>[...DAYS.flatMap(d=>lines.filter(l=>l.weekday===d)),...lines.filter(l=>l.weekday===null)];
const key=(lines:PlanLine[])=>JSON.stringify(canonical(lines).map(l=>[l.id,l.weekday]));
const TABS:Tab[]=['none',...DAYS];
const tabLabel=(t:Tab)=>t==='none'?'Sin día':DAY_LABEL[t];
const asDay=(t:Tab):Day|null=>t==='none'?null:t;

async function post(scope:{identityId:string;accessId:string;companyId:string},url:string,payload:string){
 const session=await new PortalApi().restore();
 if(session.identityId!==scope.identityId||session.activeAccess?.id!==scope.accessId||String(session.activeAccess.companyId)!==scope.companyId)throw new Error('forbidden');
 const r=await fetch(url,{method:'POST',credentials:'same-origin',cache:'no-store',signal:AbortSignal.timeout(30000),
  headers:{'Content-Type':'application/json','X-Vafri-CSRF':session.csrfToken,'X-Vafri-Identity':scope.identityId,'X-Vafri-Access':scope.accessId,'X-Vafri-Company':scope.companyId},body:payload});
 if(!r.ok){const code=(await r.json().catch(()=>({})))?.code as string|undefined;const e=new Error(code||'service') as Error&{status?:number};e.status=r.status;throw e;}
 return r.json();
}

export function RoutePlanner(){
 const scope=useContext(PortalScopeContext);
 const [selected,setSelected]=useState<string|null>(null),[revision,setRevision]=useState(0);
 const [result,setResult]=useState<{revision:number;data:{companyName:string;routes:RouteSummary[]}|null;error:string}|null>(null);
 useEffect(()=>{
  if(!scope||selected)return;let active=true;const abort=new AbortController();const requested=revision;
  fetch('/portal/route-plans',{credentials:'same-origin',cache:'no-store',signal:abort.signal})
   .then(async r=>{if(!r.ok)throw new Error(String(r.status));return parseRoutes(await r.json(),scope);})
   .then(data=>{if(active)setResult({revision:requested,data,error:''});})
   .catch(()=>{if(active&&!abort.signal.aborted)setResult({revision:requested,data:null,error:'No fue posible consultar las rutas.'});});
  return()=>{active=false;abort.abort();};
 },[scope,selected,revision]);
 if(!scope)return null;
 if(selected)return <section className={styles.page}><RouteEditor id={selected} onBack={()=>{setSelected(null);setRevision(v=>v+1);}}/></section>;
 const data=result?.data??null;
 return <section className={styles.page} aria-label="Rutas">
  <header className={styles.heading}><p className={styles.eyebrow}>PLANEACIÓN DE RUTAS</p><h2>Rutas{data?` · ${data.companyName}`:''}</h2>
   <p className={styles.hint}>Cada ruta se arma una sola vez y aplica en todas sus empresas.</p></header>
  {!result&&<p role="status">Consultando rutas…</p>}
  {result?.error&&<p role="alert" className={styles.error}>{result.error}</p>}
  {data&&(!data.routes.length?<p>No hay rutas activas para tu empresa.</p>:<ul className={styles.routes}>{data.routes.map(r=><li key={r.id}>
   <button type="button" onClick={()=>setSelected(r.id)}><strong>{r.name}</strong><span>{r.sellerName||'Sin vendedor'} · {r.companies.join(', ')}</span>
    <small>{r.total} clientes · {r.unassigned} sin día · {DAYS.filter(d=>r.byDay[d]).map(d=>`${DAY_LABEL[d].slice(0,3)} ${r.byDay[d]}`).join(' · ')||'sin días asignados'}</small></button></li>)}</ul>)}
 </section>;
}

function RouteEditor({id,onBack}:{id:string;onBack:()=>void}){
 const scope=useContext(PortalScopeContext)!;
 const [reload,setReload]=useState(0);
 const [loaded,setLoaded]=useState<{reload:number;route:RouteDetail|null;error:string}|null>(null);
 const [lines,setLines]=useState<PlanLine[]|null>(null);
 const [tab,setTab]=useState<Tab>('none');
 const [reason,setReason]=useState(''),[busy,setBusy]=useState(false),[error,setError]=useState(''),[notice,setNotice]=useState(''),[conflict,setConflict]=useState(false);
 const [pending,setPending]=useState<string|null>(null);
 useEffect(()=>{
  let active=true;const abort=new AbortController();const requested=reload;
  fetch(`/portal/route-plans/${encodeURIComponent(id)}`,{credentials:'same-origin',cache:'no-store',signal:abort.signal})
   .then(async r=>{if(!r.ok)throw new Error(String(r.status));return parseRoute(await r.json(),scope);})
   .then(route=>{if(active){setLoaded({reload:requested,route,error:''});setLines(route.lines);setConflict(false);}})
   .catch(()=>{if(active&&!abort.signal.aborted)setLoaded({reload:requested,route:null,error:'No fue posible abrir la ruta.'});});
  return()=>{active=false;abort.abort();};
 },[id,scope,reload]);
 const route=loaded?.route??null;
 const dirty=useMemo(()=>!!route&&!!lines&&key(lines)!==key(route.lines),[route,lines]);
 if(!route||!lines)return <><button type="button" className={styles.back} onClick={onBack}>← Volver a rutas</button>
  {loaded?.error?<p role="alert" className={styles.error}>{loaded.error}</p>:<p role="status">Abriendo ruta…</p>}</>;
 const count=(t:Tab)=>lines.filter(l=>l.weekday===asDay(t)).length;
 const shown=lines.filter(l=>l.weekday===asDay(tab));
 const edit=(next:PlanLine[])=>{setLines(next);setNotice('');setPending(null);};
 function move(line:PlanLine,delta:number){
  const same=lines!.filter(l=>l.weekday===line.weekday);const i=same.indexOf(line);const j=i+delta;if(j<0||j>=same.length)return;
  const swapped=[...same];[swapped[i],swapped[j]]=[swapped[j],swapped[i]];
  const rest=lines!.filter(l=>l.weekday!==line.weekday);edit([...rest,...swapped]);
 }
 const setDay=(line:PlanLine,value:string)=>edit([...lines.filter(l=>l!==line),{...line,weekday:value===''?null:value as Day}]);
 const remove=(line:PlanLine)=>edit(lines.filter(l=>l!==line));
 const add=(c:Candidate)=>edit([...lines,{id:c.id,name:c.name,city:c.city,address:c.address,weekday:asDay(tab),authorizedHere:true}]);
 async function save(){
  if(busy||conflict||!dirty)return;setBusy(true);setError('');
  const ordered=canonical(lines!);
  const payload=pending??JSON.stringify({operationId:crypto.randomUUID(),expectedRevision:route!.revision,lines:ordered.map(l=>({customerId:l.id,weekday:l.weekday})),reason:reason.trim()});
  setPending(payload);
  try{await post(scope,`/portal/route-plans/${encodeURIComponent(id)}/save`,payload);setReason('');setPending(null);setNotice('Ruta guardada.');setReload(v=>v+1);}
  catch(e){const err=e as Error&{status?:number};if(err.status&&err.status<500)setPending(null);if(err.message==='revision_conflict')setConflict(true);
   setError(ERRORS[err.message]??'No se confirmó el guardado. Puedes reintentar el mismo cambio.');}
  finally{setBusy(false);}
 }
 return <>
  <button type="button" className={styles.back} onClick={()=>{if(!dirty||window.confirm('Hay cambios sin guardar. ¿Salir sin guardar?'))onBack();}}>← Volver a rutas</button>
  <header className={styles.heading}><h2>{route.name}</h2><p className={styles.hint}>{route.sellerName||'Sin vendedor'} · Aplica en {route.companies.join(', ')}</p></header>
  {notice&&<p role="status" className={styles.ok}>{notice}</p>}
  <nav className={styles.tabs} aria-label="Días">{TABS.map(t=><button key={t} type="button" aria-pressed={tab===t} onClick={()=>setTab(t)}>{tabLabel(t)} ({count(t)})</button>)}</nav>
  <section className={styles.panel} aria-label={`Clientes · ${tabLabel(tab)}`}>
   {!shown.length?<p>{tab==='none'?'No hay clientes sin día.':'Sin clientes este día.'}</p>:<ol className={styles.lines}>{shown.map((l,i)=><li key={l.id}>
    <span className={styles.order}>{tab==='none'?'—':i+1}</span>
    <div className={styles.who}><strong>{l.name}</strong><small>{[l.address,l.city].filter(Boolean).join(' · ')}{!l.authorizedHere&&' · No autorizado en tu empresa'}</small></div>
    <label className={styles.daySelect}><span className={styles.sr}>Día de {l.name}</span><select value={l.weekday??''} onChange={e=>setDay(l,e.target.value)}>
     <option value="">Sin día</option>{DAYS.map(d=><option key={d} value={d}>{DAY_LABEL[d]}</option>)}</select></label>
    {tab!=='none'&&<><button type="button" aria-label={`Subir ${l.name}`} disabled={i===0} onClick={()=>move(l,-1)}>↑</button>
     <button type="button" aria-label={`Bajar ${l.name}`} disabled={i===shown.length-1} onClick={()=>move(l,1)}>↓</button></>}
    <button type="button" className={styles.remove} aria-label={`Quitar ${l.name} de la ruta`} onClick={()=>remove(l)}>Quitar</button></li>)}</ol>}
   <AddCustomer id={id} tab={tab} exclude={lines.map(l=>l.id)} onAdd={add}/>
  </section>
  <section className={styles.saveBar} aria-label="Guardar ruta">
   <label>Motivo (opcional)<input value={reason} maxLength={1000} onChange={e=>setReason(e.target.value)} placeholder="Ej. Reparto de visitas de diciembre"/></label>
   {error&&<p role="alert" className={styles.error}>{error}</p>}
   <div className={styles.actions}>
    {conflict?<button type="button" onClick={()=>{setReload(v=>v+1);setError('');}}>Recargar ruta</button>:
     <button type="button" disabled={busy||!dirty} onClick={()=>void save()}>{busy?'Guardando…':pending?'Reintentar mismo cambio':dirty?'Guardar cambios':'Sin cambios'}</button>}
   </div>
  </section>
  <PublishWeek id={id} revision={route.revision} dirty={dirty} onDone={()=>setReload(v=>v+1)}/>
  <section className={styles.panel} aria-label="Historial de la ruta"><h3>Historial</h3>
   {!route.history.length?<p>Sin cambios registrados.</p>:<ol className={styles.history}>{route.history.map(h=><li key={h.id}>
    <p><strong>{new Date(h.createdAt.replace(' ','T')+'Z').toLocaleString('es-MX')}</strong> · {h.actorName}{h.role&&ROLE_LABEL[h.role]?` (${ROLE_LABEL[h.role]})`:''}</p>
    {h.kind==='publish'?<><p>Publicó la semana del {h.weekStart}</p><ul>{h.companies.map(c=><li key={c.company}>{c.company}: {statusText(c)}</li>)}</ul></>:
     <p>{[h.added.length&&`${h.added.length} agregados`,h.removed.length&&`${h.removed.length} quitados`,h.moved.length&&`${h.moved.length} cambiados de día`,h.reordered&&`${h.reordered} reordenados`].filter(Boolean).join(' · ')}{h.reason?` · Motivo: ${h.reason}`:''}</p>}
   </li>)}</ol>}
  </section>
 </>;
}

function AddCustomer({id,tab,exclude,onAdd}:{id:string;tab:Tab;exclude:string[];onAdd:(c:Candidate)=>void}){
 const scope=useContext(PortalScopeContext)!;
 const [query,setQuery]=useState(''),[found,setFound]=useState<Candidate[]|null>(null),[error,setError]=useState('');
 async function search(){
  if(query.trim().length<2)return;setError('');
  try{const r=await fetch(`/portal/route-plans/${encodeURIComponent(id)}/candidates?q=${encodeURIComponent(query.trim())}`,{credentials:'same-origin',cache:'no-store'});
   if(!r.ok)throw new Error();setFound(parseCandidates(await r.json(),scope));}
  catch{setError('No fue posible buscar clientes.');}
 }
 const visible=(found??[]).filter(c=>!exclude.includes(c.id));
 return <div className={styles.add}>
  <form onSubmit={e=>{e.preventDefault();void search();}}><label>Agregar cliente a {tabLabel(tab)}<input value={query} maxLength={100} placeholder="Nombre, teléfono o ciudad" onChange={e=>setQuery(e.target.value)}/></label><button>Buscar</button></form>
  {error&&<p role="alert" className={styles.error}>{error}</p>}
  {found&&(!visible.length?<p>Sin coincidencias fuera de la ruta.</p>:<ul className={styles.candidates}>{visible.map(c=><li key={c.id}><button type="button" onClick={()=>onAdd(c)}>
   <strong>{c.name}</strong><small>{[c.address,c.city].filter(Boolean).join(' · ')}{c.otherRoutes.length?` · También en ${c.otherRoutes.join(', ')}`:''}</small></button></li>)}</ul>)}
 </div>;
}

function nextMonday(){const d=new Date();const day=(d.getDay()+6)%7;d.setDate(d.getDate()+7-day);return d.toLocaleDateString('en-CA');}

function PublishWeek({id,revision,dirty,onDone}:{id:string;revision:number;dirty:boolean;onDone:()=>void}){
 const scope=useContext(PortalScopeContext)!;
 const [week,setWeek]=useState(nextMonday),[busy,setBusy]=useState(false),[error,setError]=useState(''),[results,setResults]=useState<CompanyResult[]|null>(null);
 async function publish(){
  if(busy||dirty)return;setBusy(true);setError('');setResults(null);
  try{const data=await post(scope,`/portal/route-plans/${encodeURIComponent(id)}/publish`,JSON.stringify({operationId:crypto.randomUUID(),expectedRevision:revision,weekStart:week}));
   setResults((data?.publication?.companies??[]).map(parseResult));onDone();}
  catch(e){setError(ERRORS[(e as Error).message]??'No se confirmó la publicación. Intenta de nuevo.');}
  finally{setBusy(false);}
 }
 return <section className={styles.panel} aria-label="Publicar semana"><h3>Publicar semana al vendedor</h3>
  <p className={styles.hint}>Genera las visitas de la semana con los clientes que tienen día y las publica en cada empresa de la ruta. Una semana publicada ya no cambia.</p>
  <div className={styles.publish}><label>Semana que inicia el lunes<input type="date" value={week} onChange={e=>setWeek(e.target.value)}/></label>
   <button type="button" disabled={busy||dirty||!week} onClick={()=>void publish()}>{busy?'Publicando…':'Generar y publicar semana'}</button></div>
  {dirty&&<p className={styles.hint}>Guarda los cambios de la ruta antes de publicar.</p>}
  {error&&<p role="alert" className={styles.error}>{error}</p>}
  {results&&<ul className={styles.results} aria-label="Resultado por empresa">{results.map(r=><li key={r.company} data-status={r.status}><strong>{r.company}</strong>: {statusText(r)}</li>)}</ul>}
 </section>;
}
