import React from 'react';
import {afterEach,beforeEach,expect,it,vi} from 'vitest';
import {cleanup,fireEvent,render,screen,waitFor,within} from '@testing-library/react';
import {PortalScopeContext} from '@/auth/PortalGuard';
import {PortalApi,type PortalSession} from '@/auth/portal-api';
import {portalNavigation} from '@/ui/navigation';
import {ProductOnboarding} from './ProductOnboarding';
import {EMPTY,companyForBrand,localErrors,productPayload,proposeMinimum,tiers} from './contract';

const scope={identityId:'3',accessId:'management:all',companyId:'1'};
const access={id:scope.accessId,role:'management' as const,companyId:'1',companyName:'VAFRI',label:'Gerencia',href:'/gerencia',available:true};
const session:PortalSession={identityId:'3',name:'Gerente',identityKind:'employee',expiresAt:'2099-01-01T00:00:00Z',csrfToken:'synthetic-csrf',accesses:[access],activeAccess:access};
const options={scope,role:'management',canCreate:true,aliasesEnabled:true,
 companies:[{id:'1',name:'VAFRI',role:'vafri',allowed:true,listA:{id:'6',name:'Lista A Vafri'},links:[{id:'1',label:'Bodega B1 · Bodega 1',location:'WH/Stock'}],suggestedLinkId:'1'},
  {id:'2',name:'Fricciones Valladolid',role:'fv',allowed:true,listA:{id:'9',name:'Lista A Fricciones'},links:[{id:'2',label:'Bodega B1 · Bodega 1',location:'FriccionesBC/Stock'},{id:'3',label:'Bodega B2 · Bodega 2',location:'B2FV/Stock'}],suggestedLinkId:'3'}],
 brands:[{name:'VAFRI',companyRole:'vafri'},{name:'IATCO',companyRole:'fv'}],vafriBrands:['VAFRI','FR','TL','VALEO','FV'],fortroLines:['IATCO','TAMI','DETROIT','VANTECH'],
 formulas:['VFC','VFB','VFR'],variantFormulas:['VFB','VFC','VFR'],types:['Pasta para Clutch'],subtypes:['Línea'],recent:[],
 minimumRules:{VAFRI:{discountPct:19,promptPaymentPct:19},FORTRO:{discountPct:19,promptPaymentPct:19},INDUX:{discountPct:19,promptPaymentPct:19},
  HEREMEX:{discountPct:19,promptPaymentPct:19},FV:{discountPct:19,promptPaymentPct:30},TL:{discountPct:30,promptPaymentPct:10},FR:{discountPct:30,promptPaymentPct:10},
  VALEO:{discountPct:10,promptPaymentPct:10},MIBA:{discountPct:20,promptPaymentPct:0}},
 brandSpelling:{HERMEX:'HEREMEX',SHAFFLER:'SCHAEFFLER',SCHAFFLER:'SCHAEFFLER'}};
const plan={name:'736V · NISSAN PLATINA',code:'VAFRI-0073635',clave:'736V',brand:'VAFRI',formula:'VFR',template:{action:'extend',id:'40',name:'736V · NISSAN PLATINA',variant:true},
 ownerCompany:{id:'1',name:'VAFRI',role:'vafri',suggestedRole:'vafri'},link:{id:'1',label:'Bodega B1 · Bodega 1',location:'WH/Stock'},
 reference:{id:'5',code:'VAFRI-0073631',name:'[VAFRI-0073631] 736V · NISSAN PLATINA (VFC)',uom:'Unidades',category:'All'},
 prices:{cost:'34.45',A:'87.60',B:'96.36',C:'106.00',minimum:'57.47'},
 minimumProposal:{value:'57.47',source:'legacy',label:'sistema anterior',detail:'Costo mínimo de VAFRI 0073635 VFR en el sistema anterior (precio 87.60).'},lists:[{companyName:'VAFRI',listName:'Lista A Vafri'},{companyName:'Fricciones Valladolid',listName:'Lista A Fricciones'}],
 taxes:[{companyName:'VAFRI',name:'IVA 16% incluido'},{companyName:'Fricciones Valladolid',name:'IVA 16% incluido'}],weightKg:'',initialQuantity:'12',uom:'Unidades',type:'',subtype:'',fmsi:'736V',
 legacyKey:'0073635',barcode:'',aliases:[],similar:[],warnings:[]};
const json=(value:unknown,status=200)=>new Response(JSON.stringify(value),{status});
const view=()=><PortalScopeContext.Provider value={scope}><ProductOnboarding/></PortalScopeContext.Provider>;
beforeEach(()=>{vi.spyOn(PortalApi.prototype,'restore').mockResolvedValue(session);});
afterEach(()=>{cleanup();vi.unstubAllGlobals();vi.restoreAllMocks();});

async function fill(){
 fireEvent.change(await screen.findByLabelText(/^Clave \*/),{target:{value:'736V'}});
 fireEvent.change(screen.getByLabelText(/^Marca \*/),{target:{value:'vafri'}});
 fireEvent.change(screen.getByLabelText(/^Fórmula/),{target:{value:'VFR'}});
 fireEvent.change(screen.getByLabelText(/^Clave del sistema anterior/),{target:{value:'0073635'}});
 fireEvent.change(screen.getByLabelText(/^Descripción o aplicación/),{target:{value:'Nissan Platina'}});
 fireEvent.change(screen.getByLabelText(/^Costo/),{target:{value:'34.45'}});
 fireEvent.change(screen.getByLabelText(/^Precio Lista A/),{target:{value:'87.60'}});
 fireEvent.change(screen.getByLabelText(/^Precio mínimo/),{target:{value:'57.47'}});
 fireEvent.change(screen.getByLabelText(/^Existencia inicial/),{target:{value:'12'}});
}

it('is in the Gerencia and Subgerencia menus only',()=>{
 for(const [role,href] of [['management','/gerencia/alta-productos'],['submanagement','/subgerencia/alta-productos']] as const)
  expect(portalNavigation(role,{catalog:false}).flatMap(g=>g.items).find(i=>i.id==='product-onboarding')?.href).toBe(href);
 for(const role of ['accounting','attention','seller','warehouse_view'] as const)
  expect(portalNavigation(role,{catalog:false}).flatMap(g=>g.items).some(i=>i.id==='product-onboarding')).toBe(false);
});

it('suggests company and bodega from the brand rule',()=>{
 expect(companyForBrand('vafri',options as never)?.id).toBe('1');
 expect(companyForBrand(' TL ',options as never)?.id).toBe('1');
 expect(companyForBrand('IATCO',options as never)?.id).toBe('2');
 expect(companyForBrand('',options as never)).toBeUndefined();
 expect(tiers('100')).toEqual({B:'110.00',C:'121.00'});
 expect(productPayload({...EMPTY,aliases:'736E\n 0073631 ,'}).aliases).toEqual(['736E','0073631']);
 const errors=localErrors({...EMPTY,brand:'Fortro',priceA:'10',minimum:'12',weightKg:'0.01'},options);
 expect(errors.map(e=>e.field)).toEqual(expect.arrayContaining(['clave','brand','description','minimum','weightKg']));
});

it('reviews without saving, then confirms the same request and shows the checks',async()=>{
 const posts:{mode:string;requestId:string;product:Record<string,unknown>}[]=[];
 let created=false;
 vi.stubGlobal('fetch',vi.fn(async(path:string,init?:RequestInit)=>{
  if(path==='/portal/product-onboarding')return json(created?{...options,recent:[{createdAt:'2026-12-03 20:00:00',productId:'77',name:'[VAFRI-0073635] 736V · NISSAN PLATINA (VFR)',code:'VAFRI-0073635',brand:'VAFRI',formula:'VFR',ownerCompanyName:'VAFRI',bodega:'Bodega B1 · Bodega 1',priceA:'87.60',minimum:'57.47',initialQuantity:'12',actorName:'Gerente',role:'management'}]}:options);
  if(path.startsWith('/portal/product-onboarding/check'))return json({scope,clave:'736V',brand:'VAFRI',formula:'VFR',suggestedCompanyRole:'vafri',duplicates:[],similar:[],legacyMinimum:null});
  const body=JSON.parse(String(init?.body));posts.push(body);
  expect((init?.headers as Record<string,string>)['X-Vafri-CSRF']).toBe('synthetic-csrf');
  if(body.mode==='preview')return json({ok:true,mode:'preview',scope,requestId:body.requestId,plan});
  created=true;
  return json({ok:true,mode:'create',scope,requestId:body.requestId,plan,product:{id:'77',templateId:'40',code:'VAFRI-0073635',displayName:'[VAFRI-0073635] 736V · NISSAN PLATINA (VFR)'},
   checks:{supplyRequest:true,warehouse:true,priceVafri:true,priceFricciones:true,minimum:true,stock:true,taxes:true},
   summary:{createdAt:'2026-12-03 20:00:00',productId:'77',name:'x',code:'VAFRI-0073635',brand:'VAFRI',formula:'VFR',ownerCompanyName:'VAFRI',bodega:'Bodega B1 · Bodega 1',priceA:'87.60',minimum:'57.47',initialQuantity:'12',actorName:'Gerente',role:'management'}});
 }));
 render(view());
 await fill();
 expect((screen.getByLabelText(/^Empresa \*/) as HTMLSelectElement).value).toBe('1');
 expect((screen.getByLabelText(/^Bodega \*/) as HTMLSelectElement).value).toBe('1');
 expect(screen.getByText(/Lista B \$96\.36/)).toBeTruthy();
 fireEvent.click(screen.getByRole('button',{name:'Revisar alta'}));
 const review=await screen.findByRole('region',{name:'Revisión del alta'});
 expect(within(review).getByText(/Se agrega la fórmula VFR a «736V · NISSAN PLATINA»/)).toBeTruthy();
 expect(posts[0].mode).toBe('preview');
 expect(posts[0].product).toMatchObject({clave:'736V',brand:'vafri',formula:'VFR',ownerCompanyId:'1',linkId:'1',priceA:'87.60',minimum:'57.47',initialQuantity:'12',aliases:[]});
 fireEvent.click(within(review).getByRole('button',{name:'Confirmar alta'}));
 const done=await screen.findByRole('region',{name:'Alta registrada'});
 expect(posts[1].mode).toBe('create');
 expect(posts[1].requestId).toBe(posts[0].requestId);
 expect(posts[1].product).toEqual(posts[0].product);
 expect(within(done).getByText(/Aparece en «Solicitar mercancía»/)).toBeTruthy();
 await waitFor(()=>expect(screen.getByRole('region',{name:'Tabla de altas recientes'})).toBeTruthy());
});

it('shows duplicates and server field errors next to the field',async()=>{
 vi.stubGlobal('fetch',vi.fn(async(path:string,init?:RequestInit)=>{
  if(path==='/portal/product-onboarding')return json(options);
  if(path.startsWith('/portal/product-onboarding/check'))return json({scope,clave:'736V',brand:'VAFRI',formula:'VFR',suggestedCompanyRole:'vafri',
   duplicates:[{id:'9',code:'VAFRI-0073635',name:'736V · NISSAN PLATINA',brand:'VAFRI',formula:'VFR',active:true,operational:true,bodega:'Bodega B1',reason:'Misma clave, marca y fórmula'}],similar:[],legacyMinimum:null});
  const body=JSON.parse(String(init?.body));
  return json({ok:false,mode:body.mode,scope,requestId:body.requestId,errors:[{field:'clave',message:'Ya existe un producto con la misma clave, marca y fórmula.'}]});
 }));
 render(view());
 await fill();
 fireEvent.blur(screen.getByLabelText(/^Clave \*/));
 expect((await screen.findByText(/Ya existe con la misma clave, marca y fórmula/))).toBeTruthy();
 fireEvent.click(screen.getByRole('button',{name:'Revisar alta'}));
 expect(await screen.findByText('Ya existe un producto con la misma clave, marca y fórmula.')).toBeTruthy();
 expect(screen.queryByRole('region',{name:'Revisión del alta'})).toBeNull();
});

it('never shows options of another access, and keeps the same request after an unknown outcome',async()=>{
 vi.stubGlobal('fetch',vi.fn(async()=>json({...options,scope:{...scope,companyId:'2'}})));
 render(view());
 expect((await screen.findByRole('alert')).textContent).toMatch(/alcance/);
 cleanup();
 const posts:{mode:string;requestId:string}[]=[];let fail=true;
 vi.stubGlobal('fetch',vi.fn(async(path:string,init?:RequestInit)=>{
  if(path==='/portal/product-onboarding')return json(options);
  if(path.startsWith('/portal/product-onboarding/check'))return json({scope,clave:'',brand:'',formula:'',suggestedCompanyRole:null,duplicates:[],similar:[],legacyMinimum:null});
  const body=JSON.parse(String(init?.body));posts.push(body);
  if(body.mode==='preview')return json({ok:true,mode:'preview',scope,requestId:body.requestId,plan});
  if(fail){fail=false;throw new TypeError('network');}
  return json({ok:true,mode:'create',scope,requestId:body.requestId,plan,replay:true,product:{id:'77',templateId:'40',code:'VAFRI-0073635',displayName:'736V'},
   checks:{supplyRequest:true,warehouse:true,priceVafri:true,priceFricciones:true,minimum:true,stock:true},
   summary:{createdAt:'2026-12-03 20:00:00',productId:'77',name:'x',code:'c',brand:'VAFRI',formula:'VFR',ownerCompanyName:'VAFRI',bodega:'B1',priceA:'1',minimum:'1',initialQuantity:'0',actorName:'G',role:'management'}});
 }));
 render(view());
 await fill();
 fireEvent.click(screen.getByRole('button',{name:'Revisar alta'}));
 fireEvent.click(await screen.findByRole('button',{name:'Confirmar alta'}));
 fireEvent.click(await screen.findByRole('button',{name:'Reintentar la misma alta'}));
 expect(await screen.findByText('El alta ya estaba registrada')).toBeTruthy();
 expect(posts.filter(p=>p.mode==='create').map(p=>p.requestId)).toEqual([posts[0].requestId,posts[0].requestId]);
});

it('proposes the minimum like Odoo: legacy, then brand discounts, then Lista A',()=>{
 const legacy={value:'57.47',legacyId:'1802',clave:'0073635',fmsi:'736V',formula:'VFR',brand:'VAFRI',price:'87.60',count:1};
 expect(proposeMinimum('VAFRI','',legacy,options)).toMatchObject({value:'57.47',source:'legacy',label:'sistema anterior'});
 expect(proposeMinimum('vafri','87.60',null,options)).toMatchObject({value:'57.47',source:'brand',label:'calculado por marca'});
 expect(proposeMinimum('FV','100',null,options)?.value).toBe('56.70');
 expect(proposeMinimum('TL','100',null,options)?.value).toBe('63.00');
 expect(proposeMinimum('Valeo','100',null,options)?.value).toBe('81.00');
 expect(proposeMinimum('MIBA','100',null,options)?.value).toBe('80.00');
 expect(proposeMinimum('IATCO','100',null,options)).toMatchObject({value:'65.61',detail:expect.stringMatching(/FORTRO/)});
 expect(proposeMinimum('Hermex','2.50',null,options)?.value).toBe('1.64');
 expect(proposeMinimum('PYRAMID','12.3',null,options)).toMatchObject({value:'12.30',source:'none',label:'sin descuento'});
 expect(proposeMinimum('VAFRI','',null,options)).toBeNull();
 expect(proposeMinimum('','10',null,options)).toBeNull();
});

it('fills the minimum by itself, follows Lista A and brand until edited, and shows where it comes from',async()=>{
 const posts:{mode:string;product:Record<string,unknown>}[]=[];
 vi.stubGlobal('fetch',vi.fn(async(path:string,init?:RequestInit)=>{
  if(path==='/portal/product-onboarding')return json(options);
  if(path.startsWith('/portal/product-onboarding/check')){
   const q=new URLSearchParams(path.split('?')[1]);
   const legacy=q.get('clave')==='736V'&&q.get('formula')==='VFR'?{value:'57.47',legacyId:'1802',clave:'0073635',fmsi:'736V',formula:'VFR',brand:'VAFRI',price:'87.60',count:1}:null;
   return json({scope,clave:q.get('clave'),brand:'VAFRI',formula:q.get('formula'),suggestedCompanyRole:'vafri',duplicates:[],similar:[],legacyMinimum:legacy});
  }
  const body=JSON.parse(String(init?.body));posts.push(body);
  return json({ok:true,mode:'preview',scope,requestId:body.requestId,plan:{...plan,prices:{...plan.prices,minimum:body.product.minimum}}});
 }));
 render(view());
 const minimum=await screen.findByLabelText(/^Precio mínimo/) as HTMLInputElement;
 const origin=()=>screen.getByRole('status',{name:'Origen del precio mínimo'}).textContent;
 expect(minimum.value).toBe('');
 fireEvent.change(screen.getByLabelText(/^Clave \*/),{target:{value:'NEW1'}});
 fireEvent.change(screen.getByLabelText(/^Marca \*/),{target:{value:'FV'}});
 fireEvent.change(screen.getByLabelText(/^Precio Lista A/),{target:{value:'100'}});
 expect(minimum.value).toBe('56.70');
 expect(origin()).toMatch(/calculado por marca/);
 fireEvent.change(screen.getByLabelText(/^Precio Lista A/),{target:{value:'200'}});
 expect(minimum.value).toBe('113.40');
 fireEvent.change(screen.getByLabelText(/^Marca \*/),{target:{value:'Pyramid'}});
 expect(minimum.value).toBe('200.00');
 expect(origin()).toMatch(/sin descuento/);
 // Legacy article of the same clave, marca and fórmula wins over the brand rule.
 fireEvent.change(screen.getByLabelText(/^Clave \*/),{target:{value:'736V'}});
 fireEvent.change(screen.getByLabelText(/^Marca \*/),{target:{value:'VAFRI'}});
 fireEvent.change(screen.getByLabelText(/^Fórmula/),{target:{value:'VFR'}});
 fireEvent.blur(screen.getByLabelText(/^Fórmula/));
 await waitFor(()=>expect(origin()).toMatch(/sistema anterior/));
 expect(minimum.value).toBe('57.47');
 expect(origin()).toMatch(/0073635 VFR/);
 // Edited by hand: Lista A no longer moves it; the proposal stays visible and can be taken back.
 fireEvent.change(minimum,{target:{value:'60'}});
 fireEvent.change(screen.getByLabelText(/^Precio Lista A/),{target:{value:'50'}});
 expect(minimum.value).toBe('60');
 expect(origin()).toMatch(/Lo editaste a mano/);
 fireEvent.change(screen.getByLabelText(/^Descripción o aplicación/),{target:{value:'Nissan Platina'}});
 fireEvent.change(screen.getByLabelText(/^Costo/),{target:{value:'34.45'}});
 fireEvent.click(screen.getByRole('button',{name:'Revisar alta'}));
 expect(await screen.findByText('El precio mínimo no puede ser mayor que el precio en Lista A.')).toBeTruthy();
 expect(posts).toHaveLength(0);
 fireEvent.click(screen.getByRole('button',{name:'Usar el propuesto'}));
 expect(minimum.value).toBe('57.47');
 fireEvent.change(screen.getByLabelText(/^Precio Lista A/),{target:{value:'87.60'}});
 fireEvent.click(screen.getByRole('button',{name:'Revisar alta'}));
 const review=await screen.findByRole('region',{name:'Revisión del alta'});
 expect(posts[0].product.minimum).toBe('57.47');
 expect(within(review).getByText(/origen: sistema anterior/)).toBeTruthy();
});

it('sends FV that is not tacón to Vafri, Bodega 2, and keeps a bodega chosen by hand',async()=>{
 const second={...options,secondBodega:{brand:'FV',linkId:'10',taconFormulas:['CERAMETALICO','VC-SD']},
  companies:[{...options.companies[0],links:[...options.companies[0].links,{id:'10',label:'Bodega B2 · Bodega 2',location:'B2VA/Stock'}]},options.companies[1]]};
 vi.stubGlobal('fetch',vi.fn(async()=>json(second)));render(view());
 const set=async(label:RegExp,value:string)=>fireEvent.change(await screen.findByLabelText(label),{target:{value}});
 const bodega=()=>(screen.getByLabelText(/^Bodega \*/) as HTMLSelectElement).value;
 await set(/^Marca \*/,'fv');expect(bodega()).toBe('10');
 await set(/^Fórmula/,'VC-SD');expect(bodega()).toBe('1');
 await set(/^Tipo/,'Balata');expect(bodega()).toBe('10');
 await set(/^Tipo/,'Tacón Cerametálico');expect(bodega()).toBe('1');
 await set(/^Marca \*/,'TL');expect(bodega()).toBe('1');
 await set(/^Marca \*/,'FV');await set(/^Bodega \*/,'10');await set(/^Tipo/,'Pasta Tacon');expect(bodega()).toBe('10');
});

const identifierCodes={unknown:'XX',brands:{IATCO:'IA'},products:[{code:'MC',label:'Partes de clutch'}],formulas:{MC:['DC','LD']}};
const identity={category:'IAMCDC',complete:true,clave:'15104SB20',difference:'T',identifier:'IAMCDC-15104SB20-T',state:'ok',message:'',products:[]};
async function identify(answer:Record<string,unknown>){
 const urls:string[]=[];
 vi.stubGlobal('fetch',vi.fn(async(path:string)=>{
  if(path==='/portal/product-onboarding')return json({...options,identifierCodes});
  urls.push(path);
  return json({scope,clave:'1510-4SB-20',brand:'IATCO',formula:'',suggestedCompanyRole:'fv',duplicates:[],similar:[],legacyMinimum:null,identity:{...identity,...answer}});
 }));
 render(view());
 fireEvent.change(await screen.findByLabelText(/^Clave \*/),{target:{value:'1510-4SB-20'}});
 fireEvent.change(screen.getByLabelText(/^Marca \*/),{target:{value:'IATCO'}});
 fireEvent.change(screen.getByLabelText(/^FMSI/),{target:{value:'15104SB200T'}});
 fireEvent.change(screen.getByLabelText(/^Código de producto/),{target:{value:'MC'}});
 fireEvent.change(screen.getByLabelText(/^Código de fórmula/),{target:{value:'dc'}});
 fireEvent.blur(screen.getByLabelText(/^Código de fórmula/));
 return urls;
}
it('shows the identifier Odoo proposes for the codes on screen',async()=>{
 const urls=await identify({});
 const shown=await screen.findByRole('status',{name:'Identificador propuesto'});
 expect(shown.textContent).toContain('IAMCDC-15104SB20-T');
 expect(shown.textContent).toContain('diferenciador T');
 const q=new URL(urls[0],'https://x').searchParams;
 expect([q.get('fmsi'),q.get('productCode'),q.get('formulaCode')]).toEqual(['15104SB200T','MC','DC']);
 // Any change of what forms the identifier takes the old proposal away.
 fireEvent.change(screen.getByLabelText(/^FMSI/),{target:{value:'15104SB200K'}});
 expect(screen.queryByRole('status',{name:'Identificador propuesto'})).toBeNull();
});
it('shows the alert, the missing codes and the technical support message',async()=>{
 await identify({complete:false,identifier:'IAMCXX-15104SB20',state:'alert',message:'ya existe con otro categorizador'});
 const shown=await screen.findByRole('status',{name:'Identificador propuesto'});
 expect(shown.textContent).toContain('XX es un código que falta');
 expect(shown.textContent).toContain('ya existe con otro categorizador');
 cleanup();
 await identify({identifier:'',state:'support',message:'contacta a servicio técnico para resolverlo'});
 expect((await screen.findByRole('alert')).textContent).toContain('servicio técnico');
});
it('sends the codes only to an Odoo that knows them',()=>{
 expect('productCode' in productPayload(EMPTY,{})).toBe(false);
 expect(productPayload({...EMPTY,productCode:'MC',formulaCode:'DC'},{identifierCodes})).toMatchObject({productCode:'MC',formulaCode:'DC'});
});
