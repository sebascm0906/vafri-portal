'use client';
import {useCallback,useContext,useEffect,useRef,useState} from 'react';
import {PortalScopeContext} from '@/auth/PortalGuard';
import {PortalApi,type PortalScope} from '@/auth/portal-api';
import {PortalWorkspaceContext} from '@/auth/portal-workspace-context';
import {EMPTY,MESSAGES,companyForBrand,localDateTime,localErrors,money,productPayload,proposeMinimum,tiers,validCheck,validOptions,validSubmit,
 suggestedLink,type Check,type FieldError,type Form,type Options,type Submit} from './contract';
import s from './ProductOnboarding.module.css';
import {unitLabel} from '@/lib/pieces';

/**
 * «Alta de productos» for Gerencia and Subgerencia (owner 2026-12-03). One product ready to operate: it appears in
 * «Solicitar mercancía» and Almacén and can be sold (Lista A and minimum in Vafri and Fricciones). Odoo first describes
 * the alta without saving («Revisar alta»); only «Confirmar alta» writes, with the same request id, so a retry never
 * duplicates the product.
 */
const headers=(scope:PortalScope)=>({'X-Vafri-Company':scope.companyId,'X-Vafri-Identity':scope.identityId,'X-Vafri-Access':scope.accessId});
const CHECK_LABELS={supplyRequest:'Aparece en «Solicitar mercancía»',warehouse:'Aparece en Almacén (Bodegas y Solicitudes)',priceVafri:'Precio en Lista A de Vafri',
 priceFricciones:'Precio en Lista A de Fricciones',minimum:'Precio mínimo en las dos empresas',stock:'Existencia inicial registrada',taxes:'IVA 16 % incluido en las dos empresas',identifier:'Identificador asignado'} as const;

export function ProductOnboarding(){
 const scope=useContext(PortalScopeContext);
 return scope?<ScopedOnboarding key={JSON.stringify([scope.identityId,scope.accessId,scope.companyId])} scope={scope}/>:null;
}

function ScopedOnboarding({scope}:{scope:PortalScope}){
 const workspace=useContext(PortalWorkspaceContext);
 const [options,setOptions]=useState<Options|null>(null),[loadError,setLoadError]=useState(''),[reload,setReload]=useState(0);
 const [form,setForm]=useState<Form>(EMPTY),[companyTouched,setCompanyTouched]=useState(false);
 // The minimum follows the proposal until the person types one; «Usar el propuesto» hands it back to the proposal.
 const [minimumEdited,setMinimumEdited]=useState(false);
 const [errors,setErrors]=useState<FieldError[]>([]),[error,setError]=useState('');
 const [check,setCheck]=useState<Check|null>(null);
 const [busy,setBusy]=useState(false);
 const [preview,setPreview]=useState<{payload:string;requestId:string;result:Extract<Submit,{ok:true}>}|null>(null);
 const [created,setCreated]=useState<Extract<Submit,{ok:true;mode:'create'}>|null>(null);
 const [unknown,setUnknown]=useState(false);
 const mounted=useRef(true),checkEpoch=useRef(0);
 useEffect(()=>{mounted.current=true;return()=>{mounted.current=false;};},[]);
 const blockNavigation=workspace?.setPending;
 useEffect(()=>{blockNavigation?.(busy||unknown);return()=>blockNavigation?.(false);},[busy,unknown,blockNavigation]);

 useEffect(()=>{
  const controller=new AbortController();
  // eslint-disable-next-line react-hooks/set-state-in-effect
  setLoadError('');
  fetch('/portal/product-onboarding',{credentials:'same-origin',cache:'no-store',signal:AbortSignal.any([controller.signal,AbortSignal.timeout(30000)]),headers:headers(scope)})
   .then(async r=>{const v:unknown=await r.json().catch(()=>null);
    if(!r.ok)throw Error(r.status===401||r.status===403?MESSAGES.forbidden:'No fue posible consultar Odoo. Intenta nuevamente.');
    if(!validOptions(v,scope))throw Error(MESSAGES.scope);
    if(!controller.signal.aborted)setOptions(v);})
   .catch(e=>{if(!controller.signal.aborted)setLoadError(e instanceof Error?e.message:String(e));});
  return()=>controller.abort();
 },[scope,reload]);

 const fieldError=(field:string)=>errors.filter(e=>e.field===field).map(e=>e.message).join(' ');
 const update=useCallback((key:keyof Form,value:string)=>{
  setForm(f=>{
   const next={...f,[key]:value};
   if(['brand','type','formula','description'].includes(key)&&!companyTouched&&options){
    const company=companyForBrand(next.brand,options);
    if(company){next.ownerCompanyId=company.id;next.linkId=suggestedLink(next,company,options);}
   }
   if(key==='productCode')next.formulaCode='';
   if(key==='ownerCompanyId'&&options){const company=options.companies.find(c=>c.id===value);next.linkId=company?suggestedLink(next,company,options):'';}
   return next;
  });
  setPreview(null);setErrors(es=>es.filter(e=>e.field!==key));setError('');
  if(['clave','brand','formula','legacyKey','fmsi','type','productCode','formulaCode'].includes(key)){checkEpoch.current++;setCheck(null);}
  if(key==='minimum')setMinimumEdited(true);
 },[companyTouched,options]);

 const blurCheck=()=>{void runCheck();};
 async function runCheck(){
  if(!options||!form.clave.trim()||!form.brand.trim())return;
  const epoch=++checkEpoch.current;
  try{
   const q=new URLSearchParams({clave:form.clave.trim(),brand:form.brand.trim(),formula:form.formula.trim(),legacyKey:form.legacyKey.trim(),
    ...(options.identifierCodes?{fmsi:form.fmsi.trim(),type:form.type.trim(),productCode:form.productCode,formulaCode:form.formulaCode}:{})});
   const r=await fetch('/portal/product-onboarding/check?'+q,{credentials:'same-origin',cache:'no-store',signal:AbortSignal.timeout(30000),headers:headers(scope)});
   const v:unknown=await r.json().catch(()=>null);
   if(!mounted.current||epoch!==checkEpoch.current)return;
   if(r.ok&&validCheck(v,scope))setCheck(v);
  }catch{/* The review repeats the check; a failed hint is not an error. */}
 }

 async function send(mode:'preview'|'create',payload:string,requestId:string){
  const session=await new PortalApi().restore();
  const active=session.activeAccess;
  const companyAllowed=active&&('companyId' in active&&active.companyId===scope.companyId||active.companies?.some(c=>c.id===scope.companyId));
  if(session.identityId!==scope.identityId||active?.id!==scope.accessId||!['management','submanagement'].includes(active?.role??'')||!companyAllowed)throw Error(MESSAGES.forbidden);
  const body=JSON.stringify({requestId,mode,product:JSON.parse(payload),expectedScope:{identityId:scope.identityId,accessId:scope.accessId,companyId:scope.companyId}});
  const r=await fetch('/portal/product-onboarding/products',{method:'POST',credentials:'same-origin',cache:'no-store',body,signal:AbortSignal.timeout(60000),
   headers:{'Content-Type':'application/json','X-Vafri-CSRF':session.csrfToken,...headers(scope)}});
  const v:unknown=await r.json().catch(()=>null);
  if(r.status===401||r.status===403)throw Error(MESSAGES.forbidden);
  if(r.status===409&&v&&typeof v==='object'&&(v as {code?:unknown}).code==='conflict')throw Error(MESSAGES.conflict);
  if(!validSubmit(v,scope,requestId,mode))throw new UnknownOutcome();
  return v;
 }

 function minimumProposal(){
  if(!options)return null;
  // Only a check of the clave/marca/fórmula on screen may carry the legacy article (it is cleared when they change).
  return proposeMinimum(form.brand,form.priceA,check?.legacyMinimum??null,options);
 }
 function effectiveForm():Form{
  const proposal=minimumProposal();
  return minimumEdited||!proposal?form:{...form,minimum:proposal.value};
 }

 async function review(){
  if(!options||busy)return;
  const current=effectiveForm();
  const local=localErrors(current,options);
  setErrors(local);setError('');setCreated(null);
  if(local.length)return;
  const payload=JSON.stringify(productPayload(current,options)),requestId=crypto.randomUUID();
  setBusy(true);
  try{
   const result=await send('preview',payload,requestId);
   if(!mounted.current)return;
   if(!result.ok){setErrors(result.errors);return;}
   setPreview({payload,requestId,result});
  }catch(e){if(mounted.current)setError(e instanceof UnknownOutcome?'No fue posible revisar el alta. Intenta nuevamente.':e instanceof Error?e.message:String(e));}
  finally{if(mounted.current)setBusy(false);}
 }

 async function confirm(){
  if(!preview||busy)return;
  setBusy(true);setError('');
  try{
   const result=await send('create',preview.payload,preview.requestId);
   if(!mounted.current)return;
   setUnknown(false);
   if(!result.ok){setErrors(result.errors);setPreview(null);return;}
   if(result.mode==='create'){setCreated(result);setPreview(null);setForm(EMPTY);setCompanyTouched(false);setMinimumEdited(false);setCheck(null);setReload(n=>n+1);}
  }catch(e){
   if(!mounted.current)return;
   if(e instanceof UnknownOutcome||(e instanceof Error&&!Object.values(MESSAGES).includes(e.message))){setUnknown(true);setError(MESSAGES.unknown);}
   else setError(e instanceof Error?e.message:String(e));
  }finally{if(mounted.current)setBusy(false);}
 }

 if(loadError)return <main className={s.page}><h1>Alta de productos</h1><p role="alert" className={s.error}>{loadError}</p></main>;
 if(!options)return <main className={s.page}><h1>Alta de productos</h1><p role="status">Consultando Odoo…</p></main>;
 const owner=options.companies.find(c=>c.id===form.ownerCompanyId);
 const suggested=companyForBrand(form.brand,options);
 const prices=tiers(form.priceA);
 const proposal=minimumProposal(),shown=effectiveForm();
 const editable=!busy&&!unknown;
 const field=(key:keyof Form,label:string,props:React.InputHTMLAttributes<HTMLInputElement>={},hint?:string,checks=false)=>
  <Field label={label} value={shown[key]} error={fieldError(key)} hint={hint} input={props} onBlur={checks?blurCheck:undefined} onChange={v=>update(key,v)}/>;
 const plan=preview?.result.plan;
 const codes=options.identifierCodes,identity=check?.identity;

 return <main className={s.page}>
  <p className={s.eyebrow}>Catálogo · {options.role==='management'?'Gerencia':'Subgerencia'}</p>
  <h1>Alta de productos</h1>
  <p className={s.notice}>Da de alta un producto listo para operarse: aparece en «Solicitar mercancía» y en Almacén, y se puede vender. Primero revisas el alta; nada se guarda hasta que confirmas.</p>
  {!options.canCreate&&<p role="alert" className={s.error}>Tu acceso no incluye Vafri y Fricciones. El alta escribe precios y mínimos en las dos empresas; pide el acceso a Gerencia.</p>}
  {created&&<section className={s.done} aria-label="Alta registrada">
   <h2>{created.replay?'El alta ya estaba registrada':'Producto dado de alta'}</h2>
   <p><strong>{created.product.displayName}</strong> · {created.summary.ownerCompanyName} · {created.summary.bodega}{created.summary.identifier&&<> · {created.summary.identifier}</>}</p>
   <ul className={s.checks}>{Object.entries(created.checks).map(([k,v])=><li key={k} className={v?s.ok:s.bad}>{v?'✓':'✗'} {CHECK_LABELS[k as keyof typeof CHECK_LABELS]??k}</li>)}</ul>
   <button type="button" className={s.secondary} onClick={()=>setCreated(null)}>Dar de alta otro producto</button>
  </section>}
  {!created&&<form className={s.form} onSubmit={e=>{e.preventDefault();void review();}} noValidate>
   <fieldset disabled={!editable||!options.canCreate||!!preview}>
    <legend>Identificación</legend>
    <div className={s.grid}>
     {field('clave','Clave *',{maxLength:40,placeholder:'736V',autoComplete:'off'},'La que conoce el equipo.',true)}
     {field('brand','Marca *',{maxLength:30,list:'onboarding-brands',autoComplete:'off'},`FORTRO: registra la submarca (${options.fortroLines.join(', ')}).`,true)}
     {field('formula','Fórmula',{maxLength:30,list:'onboarding-formulas',autoComplete:'off'},'VFC, VFB, VFR… Vacía si no aplica.',true)}
     {field('legacyKey','Clave del sistema anterior',{maxLength:40,placeholder:'0073631',autoComplete:'off'},'Opcional. Forma el código interno (MARCA-clave).',true)}
     {field('fmsi','FMSI',{maxLength:40,autoComplete:'off'},options.identifierCodes?'Si la clave ya existe, el FMSI decide si es otro producto.':'Opcional.',true)}
     {field('barcode','Código de barras',{maxLength:48,inputMode:'numeric',autoComplete:'off'},'Opcional.')}
    </div>
    <datalist id="onboarding-brands">{options.brands.map(b=><option key={b.name} value={b.name}/>)}</datalist>
    <datalist id="onboarding-formulas">{options.formulas.map(f=><option key={f} value={f}/>)}</datalist>
    {check&&check.duplicates.length>0&&<div role="alert" className={s.duplicate}><strong>Ya existe con la misma clave, marca y fórmula:</strong>
     <ul>{check.duplicates.map(d=><li key={d.id}>{d.name} · {d.code||'sin código'}{d.active?'':' (archivado)'}</li>)}</ul></div>}
    {check&&!check.duplicates.length&&check.similar.length>0&&<div className={s.similar}><strong>La misma clave existe en otras marcas o fórmulas.</strong> Revisa que no sea la misma pieza:
     <ul>{check.similar.map(d=><li key={d.id}>{d.name} · {d.brand||'sin marca'}{d.formula?` · ${d.formula}`:''} · {d.reason}</li>)}</ul></div>}
    {check&&!check.duplicates.length&&!check.similar.length&&<p className={s.clear} role="status">No hay otro producto con esa clave.</p>}
   </fieldset>
   <fieldset disabled={!editable||!options.canCreate||!!preview}>
    <legend>Descripción</legend>
    <div className={s.grid}>
     <div className={s.wide}>{field('description','Descripción o aplicación (vehículo) *',{maxLength:120,placeholder:'NISSAN PLATINA'})}</div>
     {field('type','Tipo',{maxLength:60,list:'onboarding-types'},undefined,true)}
     {field('subtype','Subtipo',{maxLength:60,list:'onboarding-subtypes'})}
    </div>
    <datalist id="onboarding-types">{options.types.map(t=><option key={t} value={t}/>)}</datalist>
    <datalist id="onboarding-subtypes">{options.subtypes.map(t=><option key={t} value={t}/>)}</datalist>
   </fieldset>
   {codes&&<fieldset disabled={!editable||!options.canCreate||!!preview}>
    <legend>Identificador</legend>
    <div className={s.grid}>
     <label className={fieldError('productCode')?s.invalid:undefined}>Código de producto
      <select value={form.productCode} onBlur={blurCheck} onChange={e=>update('productCode',e.target.value)}>
       <option value="">Según el tipo</option>{codes.products.map(p=><option key={p.code} value={p.code}>{p.code} · {p.label}</option>)}</select>
      {fieldError('productCode')&&<span className={s.fieldError}>{fieldError('productCode')}</span>}
     </label>
     <Field label="Código de fórmula" value={form.formulaCode} error={fieldError('formulaCode')} hint="2 letras o números. Vacío: según el tipo y la fórmula." onBlur={blurCheck}
      input={{maxLength:2,list:'onboarding-formula-codes',autoComplete:'off'}} onChange={v=>update('formulaCode',v.toUpperCase())}/>
    </div>
    <datalist id="onboarding-formula-codes">{(codes.formulas[form.productCode]??[]).map(f=><option key={f} value={f}/>)}</datalist>
    {identity?identity.state==='blocked'||identity.state==='support'?<p role="alert" className={s.duplicate}>{identity.message}</p>:
     <p className={s.hint} role="status" aria-label="Identificador propuesto">Identificador: <strong>{identity.identifier}</strong>
      {identity.difference&&<> · diferenciador {identity.difference}</>}. {!identity.complete&&<strong className={s.warn}>{codes.unknown} es un código que falta: complétalo antes de confirmar, después ya no cambia. </strong>}
      {identity.state==='alert'&&<strong className={s.warn}>{identity.message}</strong>}</p>:
     <p className={s.hint}>Se forma con marca, producto y fórmula, y la clave sin guiones ni espacios.</p>}
   </fieldset>}
   <fieldset disabled={!editable||!options.canCreate||!!preview}>
    <legend>Empresa y bodega</legend>
    <div className={s.grid}>
     <label className={fieldError('ownerCompanyId')?s.invalid:undefined}>Empresa *
      <select value={form.ownerCompanyId} onChange={e=>{setCompanyTouched(true);update('ownerCompanyId',e.target.value);}}>
       <option value="">Elige…</option>{options.companies.map(c=><option key={c.id} value={c.id}>{c.name}</option>)}</select>
      {fieldError('ownerCompanyId')&&<span className={s.fieldError}>{fieldError('ownerCompanyId')}</span>}
     </label>
     <label className={fieldError('linkId')?s.invalid:undefined}>Bodega *
      <select value={form.linkId} onChange={e=>{setCompanyTouched(true);update('linkId',e.target.value);}} disabled={!owner}>
       <option value="">Elige…</option>{owner?.links.map(l=><option key={l.id} value={l.id}>{l.label} ({l.location})</option>)}</select>
      {fieldError('linkId')&&<span className={s.fieldError}>{fieldError('linkId')}</span>}
     </label>
    </div>
    <p className={s.hint}>Se sugiere por la marca: {options.vafriBrands.join(', ')} van a Vafri, Bodega 1; las demás, a Fricciones, Bodega 2.{options.secondBodega&&` Lo ${options.secondBodega.brand} que no es tacón ni pasta tacón va a Vafri, Bodega 2.`}
     {suggested&&owner&&suggested.id!==owner.id&&<strong className={s.warn}> La marca {form.brand.trim().toUpperCase()} normalmente va a {suggested.name}.</strong>}</p>
   </fieldset>
   <fieldset disabled={!editable||!options.canCreate||!!preview}>
    <legend>Precios (MXN, IVA incluido)</legend>
    <div className={s.grid}>
     {field('cost','Costo *',{inputMode:'decimal',placeholder:'28.46'})}
     {field('priceA','Precio Lista A *',{inputMode:'decimal',placeholder:'73.00'},prices?`Lista B ${money(prices.B)} · Lista C ${money(prices.C)} (hoy inactivas).`:'Se registra en la Lista A de Vafri y de Fricciones.')}
     {field('minimum','Precio mínimo *',{inputMode:'decimal',placeholder:'47.89'},'Ninguna venta baja de este precio. Se propone solo y lo puedes cambiar.')}
    </div>
    <p className={s.hint} role="status" aria-label="Origen del precio mínimo">
     {!proposal?'El mínimo se propone al capturar la marca y la Lista A.':<>
      Mínimo propuesto: <strong>{money(proposal.value)}</strong> · origen: <strong className={s.origin}>{proposal.label}</strong>. {proposal.detail}
      {minimumEdited&&<> <strong className={s.warn}>Lo editaste a mano.</strong>{' '}
       <button type="button" className={s.link} onClick={()=>{setMinimumEdited(false);setErrors(es=>es.filter(e=>e.field!=='minimum'));setPreview(null);}}>Usar el propuesto</button></>}</>}
    </p>
   </fieldset>
   <fieldset disabled={!editable||!options.canCreate||!!preview}>
    <legend>Inventario</legend>
    <div className={s.grid}>
     {field('weightKg','Peso (kg)',{inputMode:'decimal',placeholder:'0.150'},'Opcional. El 0.01 del sistema anterior no es un peso real.')}
     {field('initialQuantity','Existencia inicial (piezas enteras)',{inputMode:'numeric',placeholder:'0'},owner?`Opcional. Entra a ${owner.links.find(l=>l.id===form.linkId)?.label??'la bodega elegida'}.`:'Opcional.')}
    </div>
    {options.aliasesEnabled&&<label className={`${s.wide} ${fieldError('aliases')?s.invalid:''}`}>Claves equivalentes
     <textarea value={form.aliases} maxLength={800} onChange={e=>update('aliases',e.target.value)} placeholder={'736E\n0073631'}/>
     <small>Opcional. Una por renglón: otras claves con las que el equipo busca esta pieza.</small>
     {fieldError('aliases')&&<span className={s.fieldError}>{fieldError('aliases')}</span>}</label>}
   </fieldset>
   {errors.some(e=>e.field==='')&&<p role="alert" className={s.error}>{errors.filter(e=>e.field==='').map(e=>e.message).join(' ')}</p>}
   {errors.length>0&&!errors.some(e=>e.field==='')&&<p role="alert" className={s.error}>Revisa los campos marcados.</p>}
   {error&&<p role="alert" className={s.error}>{error}</p>}
   {!preview&&<div className={s.actions}><button disabled={!editable||!options.canCreate}>{busy?'Revisando…':'Revisar alta'}</button></div>}
  </form>}
  {plan&&preview&&<section className={s.preview} aria-label="Revisión del alta">
   <h2>Revisa el alta</h2>
   <p>Todavía no se guarda nada. Si algo no es correcto, corrige y revisa otra vez.</p>
   <dl className={s.summary}>
    <div><dt>Producto</dt><dd>{plan.name}{plan.formula?` · ${plan.formula}`:''}</dd></div>
    {plan.identifier&&<div><dt>Identificador</dt><dd>{plan.identifier}</dd></div>}
    <div><dt>Código interno</dt><dd>{plan.code}</dd></div>
    <div><dt>Plantilla</dt><dd>{plan.template.action==='extend'?`Se agrega la fórmula ${plan.formula} a «${plan.template.name}»`:plan.template.variant?`Nueva, con la fórmula ${plan.formula} como variante`:'Nueva'}</dd></div>
    <div><dt>Marca · clave</dt><dd>{plan.brand} · {plan.clave}{plan.legacyKey?` (sistema anterior ${plan.legacyKey})`:''}</dd></div>
    <div><dt>Empresa y bodega</dt><dd>{plan.ownerCompany.name} · {plan.link.label} ({plan.link.location})</dd></div>
    <div><dt>Costo</dt><dd>{money(plan.prices.cost)}</dd></div>
    <div><dt>Lista A</dt><dd>{money(plan.prices.A)} <small>(B {money(plan.prices.B)} · C {money(plan.prices.C)})</small></dd></div>
    <div><dt>Precio mínimo</dt><dd>{money(plan.prices.minimum)} <small>{Number(plan.minimumProposal.value)===Number(plan.prices.minimum)
     ?`(origen: ${plan.minimumProposal.label})`:`(editado a mano; propuesto ${money(plan.minimumProposal.value)}, ${plan.minimumProposal.label})`}</small></dd></div>
    <div><dt>Listas</dt><dd>{plan.lists.map(l=>`${l.listName}`).join(' · ')}</dd></div>
    <div><dt>Impuestos</dt><dd>{plan.taxes.map(t=>`${t.name} (${t.companyName})`).join(' · ')}</dd></div>
    <div><dt>Existencia inicial</dt><dd>{plan.initialQuantity} {unitLabel(plan.uom)}</dd></div>
    <div><dt>Peso</dt><dd>{plan.weightKg?`${plan.weightKg} kg`:'Sin capturar'}</dd></div>
    {(plan.type||plan.subtype)&&<div><dt>Tipo · subtipo</dt><dd>{[plan.type,plan.subtype].filter(Boolean).join(' · ')}</dd></div>}
    {plan.barcode&&<div><dt>Código de barras</dt><dd>{plan.barcode}</dd></div>}
    {plan.aliases.length>0&&<div><dt>Claves equivalentes</dt><dd>{plan.aliases.join(', ')}</dd></div>}
    <div><dt>Copia unidad, categoría y clave SAT de</dt><dd>{plan.reference.name} <small>({plan.reference.category||'sin categoría'} · {unitLabel(plan.reference.uom)})</small></dd></div>
   </dl>
   {plan.warnings.length>0&&<ul className={s.warnings}>{plan.warnings.map(w=><li key={w}>{w}</li>)}</ul>}
   {plan.similar.length>0&&<details className={s.similar}><summary>Productos con la misma clave ({plan.similar.length})</summary>
    <ul>{plan.similar.map(d=><li key={d.id}>{d.name} · {d.brand||'sin marca'}{d.formula?` · ${d.formula}`:''} · {d.reason}</li>)}</ul></details>}
   {error&&<p role="alert" className={s.error}>{error}</p>}
   <div className={s.actions}>
    <button type="button" className={s.secondary} disabled={busy||unknown} onClick={()=>{setPreview(null);setError('');}}>Corregir</button>
    <button type="button" disabled={busy} onClick={()=>void confirm()}>{busy?'Registrando…':unknown?'Reintentar la misma alta':'Confirmar alta'}</button>
   </div>
  </section>}
  <section className={s.recent} aria-label="Altas recientes">
   <h2>Altas recientes</h2>
   {!options.recent.length?<p className={s.empty}>Todavía no hay altas desde el portal.</p>:
    <div className={s.tableWrap} tabIndex={0} role="region" aria-label="Tabla de altas recientes"><table><caption>Últimas altas registradas desde el portal</caption>
     <thead><tr><th scope="col">Fecha</th><th scope="col">Producto</th><th scope="col">Marca</th><th scope="col">Empresa · bodega</th><th scope="col">Lista A</th><th scope="col">Mínimo</th><th scope="col">Registró</th></tr></thead>
     <tbody>{options.recent.map(r=><tr key={r.productId+r.createdAt}><td>{localDateTime(r.createdAt)}</td><td>{r.name}</td><td>{r.brand}{r.formula?` · ${r.formula}`:''}</td>
      <td>{r.ownerCompanyName} · {r.bodega}</td><td className={s.num}>{money(r.priceA)}</td><td className={s.num}>{money(r.minimum)}{r.minimumSource&&<small className={s.source}>{r.minimumSource}</small>}</td><td>{r.actorName}</td></tr>)}</tbody></table></div>}
  </section>
 </main>;
}
class UnknownOutcome extends Error{constructor(){super('unknown');}}
function Field({label,value,error,hint,input,onBlur,onChange}:{label:string;value:string;error:string;hint?:string;input:React.InputHTMLAttributes<HTMLInputElement>;onBlur?:()=>void;onChange:(value:string)=>void}){
 return <label className={error?s.invalid:undefined}>{label}
  <input {...input} value={value} onChange={e=>onChange(e.target.value)} onBlur={onBlur} aria-invalid={!!error}/>
  {hint&&<small>{hint}</small>}{error&&<span className={s.fieldError}>{error}</span>}
 </label>;
}
