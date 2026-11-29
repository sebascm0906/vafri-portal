'use client';
import {useEffect,useRef,useState,useContext,useCallback} from 'react';
import Link from 'next/link';
import {usePortalSession} from '@/auth/use-portal-session';
import {PortalWorkspaceContext} from '@/auth/portal-workspace-context';
import type {PortalSession} from '@/auth/portal-api';
import {ImportClient,ImportError,canUseImports,errorText} from './client';
import type {Action,Detail,Workspace} from './contract';
import {ImportCase,stateName} from './ImportCase';
import s from './Imports.module.css';
export function ImportsWorkspace({embedded=false}:{embedded?:boolean}){return embedded?<EmbeddedWorkspace/>:<StandaloneWorkspace/>;}
function EmbeddedWorkspace(){const context=useContext(PortalWorkspaceContext);if(!context)return <p role="alert">Ingresa desde el portal autorizado.</p>;const session=context.session;return <SessionWorkspace session={session} embedded setPending={context.setPending}/>;}
function StandaloneWorkspace(){const {session,loading,error}=usePortalSession();if(loading)return <main className={s.page}><p role="status">Verificando acceso…</p></main>;return <SessionWorkspace session={session} error={error}/>;}
function SessionWorkspace({session,error,embedded=false,setPending}:{session:PortalSession|null;error?:string;embedded?:boolean;setPending?:(pending:boolean)=>void}){
 const [openedAt]=useState(()=>Date.now());
 if(!session||!canUseImports(session)||!Number.isFinite(Date.parse(session.expiresAt))||Date.parse(session.expiresAt)<=openedAt)return <main className={s.page}><h1>Acceso a Pedimentos</h1><p>{error||'Selecciona un acceso vigente de Gerencia, Subgerencia o Facturación.'}</p><Link href="/">Ir al acceso único</Link></main>;
 const a=session.activeAccess!;
 return <CompanyWorkspace key={`${session.identityId}:${a.id}:${a.companyId}:${session.csrfToken}`} session={session} embedded={embedded} setPending={setPending}/>;
}
function CompanyWorkspace({session,embedded=false,setPending}:{session:PortalSession;embedded?:boolean;setPending?:(pending:boolean)=>void}){
 const access=session.activeAccess!;
 const companies=access.companies?.length?access.companies:access.companyId?[{id:access.companyId,name:access.companyName}]:[];
 const [companyId,setCompanyId]=useState(access.companyId||'');
 const [locked,setLocked]=useState(false);
 const lock=useCallback((value:boolean)=>{setLocked(value);setPending?.(value);},[setPending]);
 return <main className={`${s.page} ${embedded?s.embedded:''}`}><header className={s.header}><div><p className={s.eyebrow}>Importaciones</p><h1>Pedimentos</h1><p>Expedientes, evidencia y doble captura</p></div>{!embedded&&<div className={s.headerActions}><Link href="/vafri" onClick={e=>{if(locked)e.preventDefault();}}>Menú VAFRI</Link><Link href="/" onClick={e=>{if(locked)e.preventDefault();}}>Cambiar acceso</Link></div>}</header>
 {!embedded&&<div className={s.companyBar}><label>Empresa<select value={companyId} disabled={locked} onChange={e=>setCompanyId(e.target.value)}><option value="" disabled>Selecciona una empresa</option>{companies.map(c=><option key={c.id} value={c.id}>{c.name}</option>)}</select></label><p>El servidor valida la empresa importadora y tus permisos. Este módulo no registra entradas de inventario.</p></div>}
 {companyId&&companies.some(c=>c.id===companyId)&&<Connected key={companyId} session={session} companyId={companyId} setLocked={lock}/>}
 </main>;
}
function Connected({session,companyId,setLocked}:{session:PortalSession;companyId:string;setLocked:(value:boolean)=>void}){
 const [client]=useState(()=>new ImportClient({identityId:session.identityId,accessId:session.activeAccess!.id,companyId,role:session.activeAccess!.role},session.csrfToken));
 const [workspace,setWorkspace]=useState<Workspace|null>(null),[detail,setDetail]=useState<Detail|null>(null),[loading,setLoading]=useState(true),[busy,setBusy]=useState(false),[error,setError]=useState(''),[message,setMessage]=useState(''),[creating,setCreating]=useState(false),[partnerId,setPartnerId]=useState(''),[conflict,setConflict]=useState(false);
 const alive=useRef(true),generation=useRef(0),busyRef=useRef(false);
 useEffect(()=>{let active=true;alive.current=true;client.activate();client.workspace().then(w=>{if(active)setWorkspace(w);}).catch(e=>{if(active)setError(errorText(e));}).finally(()=>{if(active)setLoading(false);});return ()=>{active=false;alive.current=false;client.dispose();};},[client]);
 useEffect(()=>{setLocked(busy||!!client.pending);return()=>setLocked(false);},[busy,client,error,setLocked]);
 useEffect(()=>{const warn=(e:BeforeUnloadEvent)=>{if(client.pending||busyRef.current){e.preventDefault();e.returnValue='';}};window.addEventListener('beforeunload',warn);return()=>window.removeEventListener('beforeunload',warn);},[client]);
 async function refresh(){if(client.pending||busyRef.current)return;setError('');setLoading(true);setDetail(null);try{const w=await client.workspace();if(alive.current){setWorkspace(w);setConflict(false);}}catch(e){if(alive.current)setError(errorText(e));}finally{if(alive.current)setLoading(false);}}
 async function open(id:string){if(client.pending||busyRef.current)return;const token=++generation.current;setDetail(null);setError('');setLoading(true);try{const d=await client.detail(id);if(alive.current&&generation.current===token)setDetail(d);}catch(e){if(alive.current&&generation.current===token)setError(errorText(e));}finally{if(alive.current&&generation.current===token)setLoading(false);}}
 function accept(d:Detail){setDetail(d);setCreating(false);setMessage('Cambios guardados.');setWorkspace(w=>w?{...w,capabilities:d.capabilities,cases:[{...d.case,declarationCount:d.case.declarations.length},...w.cases.filter(c=>c.id!==d.case.id)]}:w);}
 async function send(action:Action,data:Record<string,unknown>):Promise<boolean>{if(busyRef.current)return false;busyRef.current=true;setBusy(true);setError('');setMessage('');try{const d=await client.command(action,action==='create_case'?data:{...data,caseId:detail!.case.id},action==='create_case'?0:detail!.case.revision);if(!alive.current)return false;accept(d);return true;}catch(e){if(alive.current){setError(errorText(e));if(e instanceof ImportError&&e.status===409)setConflict(true);if(e instanceof ImportError&&(e.status===401||e.status===403)){setWorkspace(null);setDetail(null);}}return false;}finally{busyRef.current=false;if(alive.current)setBusy(false);}}
 async function retry(){if(busyRef.current)return;busyRef.current=true;setBusy(true);setError('');try{const d=await client.retry();if(alive.current)accept(d);}catch(e){if(alive.current){setError(errorText(e));if(e instanceof ImportError&&e.status===409)setConflict(true);if(e instanceof ImportError&&(e.status===401||e.status===403)){setWorkspace(null);setDetail(null);}}}finally{busyRef.current=false;if(alive.current)setBusy(false);}}
 async function download(id:string,name:string){try{const blob=await client.document(id);if(!alive.current)return;const url=URL.createObjectURL(blob);const a=document.createElement('a');a.href=url;a.download=name.replace(/[\\/]/g,'_');a.click();setTimeout(()=>URL.revokeObjectURL(url),1000);}catch(e){if(alive.current)setError(errorText(e));}}
 return <>
 {error&&<div className={s.error} role="alert"><p>{error}</p>{client.pending?<button disabled={busy} onClick={()=>void retry()}>Reintentar operación pendiente</button>:<button disabled={busy} className={s.secondary} onClick={()=>void refresh()}>Actualizar expediente y lista</button>}</div>}
 {client.pending&&!busy&&<p className={s.notice}>Conserva esta pantalla abierta hasta confirmar la operación. El reintento conserva su identificador y no duplica el registro.</p>}
 {message&&<p role="status" className={s.success}>{message}</p>}
 {loading&&<p role="status">Consultando expedientes…</p>}
 {workspace&&workspace.importingCompanyId===companyId&&<>
 {workspace.notices.filter(notice=>!detail||!((detail.case.policyNotice&&(notice===detail.case.policyNotice||notice.startsWith('Recepción bloqueada:')))||(detail.case.costPolicyNotice&&(notice===detail.case.costPolicyNotice||notice.startsWith('Costeo final bloqueado:'))))).map((notice,i)=><p key={i} className={s.help}>{notice}</p>)}
 <fieldset disabled={busy||!!client.pending||loading||conflict} className={s.workspace} aria-busy={busy}>
 <aside className={s.sidebar}><div className={s.sectionHeading}><h2>Expedientes</h2><button className={s.secondary} onClick={()=>void refresh()}>Actualizar</button></div>{workspace.capabilities.createCase&&<button onClick={()=>{setCreating(true);setDetail(null);}}>Nuevo expediente</button>}
 {!workspace.cases.length&&<p className={s.empty}>Aún no hay expedientes para esta empresa.</p>}
 <nav aria-label="Expedientes de importación">{workspace.cases.map(c=><button key={c.id} className={detail?.case.id===c.id?s.selectedCase:s.caseButton} onClick={()=>void open(c.id)}><strong>{c.name}</strong><span>{c.partnerName}</span><small>{stateName(c.state)} · {c.declarationCount} pedimentos</small></button>)}</nav></aside>
 <div className={s.content}>{creating?<form className={s.form} onSubmit={async e=>{e.preventDefault();const f=new FormData(e.currentTarget);await send('create_case',{name:f.get('name'),partnerId,purchaseOrderIds:f.getAll('purchaseOrderIds')});}}><p className={s.eyebrow}>Nuevo expediente</p><h2>Organiza un embarque</h2><label>Nombre o referencia<input name="name" required/></label><label>Proveedor<select required value={partnerId} onChange={e=>setPartnerId(e.target.value)}><option value="">Selecciona proveedor</option>{workspace.options.partners.map(p=><option key={p.id} value={p.id}>{p.name}</option>)}</select></label><fieldset><legend>Órdenes de compra del proveedor</legend>{workspace.options.purchaseOrders.filter(p=>p.partnerId===partnerId).map(p=><label className={s.check} key={p.id}><input type="checkbox" name="purchaseOrderIds" value={p.id}/>{p.name}</label>)}</fieldset><div className={s.actions}><button type="submit">Crear expediente</button><button type="button" className={s.secondary} onClick={()=>setCreating(false)}>Cancelar</button></div></form>:detail?<ImportCase key={detail.case.id} detail={detail} options={workspace.options} send={send} download={download}/>:<div className={s.empty}><h2>Selecciona un expediente</h2><p>Consulta sus documentos y completa tu captura independiente. La recepción física permanece bloqueada.</p></div>}</div>
 </fieldset></>}
 {workspace&&workspace.importingCompanyId!==companyId&&<p className={s.notice}>Selecciona la empresa importadora configurada para consultar Pedimentos.</p>}
 </>;
}
