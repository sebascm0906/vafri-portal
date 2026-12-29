import type {PortalScope} from '@/auth/portal-api';

/** «Alta de productos» (Gerencia/Subgerencia). Every response is scoped server data: never reuse one from another access. */
export type Scope = {identityId:string;accessId:string;companyId:string};
export type LinkOption = {id:string;label:string;location:string};
export type CompanyOption = {id:string;name:string;role:'vafri'|'fv';allowed:boolean;listA:{id:string;name:string}|null;links:LinkOption[];suggestedLinkId:string|null};
export type Summary = {createdAt:string;productId:string;name:string;code:string;brand:string;formula:string;ownerCompanyName:string;bodega:string;priceA:string;minimum:string;initialQuantity:string;actorName:string;role:string;minimumSource?:string;identifier?:string};
/** Owner rule 03/12: minimum = legacy costo mínimo; else Lista A minus the brand discounts; else Lista A. Always editable. */
export type MinimumSource='legacy'|'brand'|'none';
export type MinimumRule={discountPct:number;promptPaymentPct:number};
export type LegacyMinimum={value:string;legacyId:string;clave:string;fmsi:string;formula:string;brand:string;price:string;count:number};
export type MinimumProposal={value:string;source:MinimumSource;label:string;detail:string};
/** FV that is not tacón is kept in Bodega 2 (Vafri, 2026-12-16). Absent on an older Odoo. */
export type SecondBodega={brand:string;linkId:string;taconFormulas:string[]};
/** Identifier CATEGORIZADOR-CLAVE[-DIFERENCIADOR] (owner 2026-12-28). Odoo owns the rule; absent on an older Odoo. */
export type IdentifierCodes={unknown:string;brands:Record<string,string>;products:{code:string;label:string}[];formulas:Record<string,string[]>};
export type Identity={category:string;complete:boolean;clave:string;difference:string;identifier:string;state:'ok'|'alert'|'blocked'|'support';message:string;products:Match[]};
export type Options = {scope:Scope;role:'management'|'submanagement';canCreate:boolean;companies:CompanyOption[];brands:{name:string;companyRole:'vafri'|'fv'}[];
 secondBodega?:SecondBodega|null;vafriBrands:string[];fortroLines:string[];formulas:string[];variantFormulas:string[];types:string[];subtypes:string[];aliasesEnabled:boolean;recent:Summary[];
 minimumRules:Record<string,MinimumRule>;brandSpelling:Record<string,string>;identifierCodes?:IdentifierCodes};
export type Match = {id:string;code:string;name:string;brand:string;formula:string;active:boolean;operational:boolean;bodega:string;reason:string};
export type Check = {scope:Scope;clave:string;brand:string;formula:string;suggestedCompanyRole:'vafri'|'fv'|null;duplicates:Match[];similar:Match[];legacyMinimum:LegacyMinimum|null;identity?:Identity};
export type Plan = {name:string;code:string;clave:string;brand:string;formula:string;template:{action:'new'|'extend';id:string|null;name:string;variant:boolean};
 ownerCompany:{id:string;name:string;role:string;suggestedRole:string};link:LinkOption;reference:{id:string;code:string;name:string;uom:string;category:string};
 prices:{cost:string;A:string;B:string;C:string;minimum:string};minimumProposal:MinimumProposal;lists:{companyName:string;listName:string}[];taxes:{companyName:string;name:string}[];
 weightKg:string;initialQuantity:string;uom:string;type:string;subtype:string;fmsi:string;legacyKey:string;barcode:string;aliases:string[];similar:Match[];warnings:string[];identifier?:string};
export type FieldError = {field:string;message:string};
export type Checks = {supplyRequest:boolean;warehouse:boolean;priceVafri:boolean;priceFricciones:boolean;minimum:boolean;stock:boolean;taxes?:boolean;identifier?:boolean};
export type Submit =
 | {ok:true;mode:'preview';scope:Scope;requestId:string;plan:Plan}
 | {ok:true;mode:'create';scope:Scope;requestId:string;plan:Plan;product:{id:string;templateId:string;code:string;displayName:string};checks:Checks;summary:Summary;replay?:boolean}
 | {ok:false;mode:'preview'|'create';scope:Scope;requestId:string;errors:FieldError[]};

export type Form = {clave:string;brand:string;formula:string;legacyKey:string;fmsi:string;barcode:string;description:string;type:string;subtype:string;productCode:string;formulaCode:string;
 ownerCompanyId:string;linkId:string;cost:string;priceA:string;minimum:string;weightKg:string;initialQuantity:string;aliases:string};
export const EMPTY:Form = {clave:'',brand:'',formula:'',legacyKey:'',fmsi:'',barcode:'',description:'',type:'',subtype:'',productCode:'',formulaCode:'',ownerCompanyId:'',linkId:'',
 cost:'',priceA:'',minimum:'',weightKg:'',initialQuantity:'',aliases:''};

const MONEY=/^(0|[1-9][0-9]{0,8})(\.[0-9]{1,2})?$/;
const object=(v:unknown):v is Record<string,unknown>=>!!v&&typeof v==='object'&&!Array.isArray(v);
const str=(v:unknown):v is string=>typeof v==='string'&&v.length<=4096;
const strings=(v:unknown):v is string[]=>Array.isArray(v)&&v.length<=2000&&v.every(str);
const id=(v:unknown):v is string=>typeof v==='string'&&/^[0-9]{1,12}$/.test(v);
export function sameScope(value:unknown,scope:PortalScope):value is Scope{
 return object(value)&&Object.keys(value).length===3&&value.identityId===scope.identityId&&value.accessId===scope.accessId&&value.companyId===scope.companyId;
}
const link=(v:unknown):v is LinkOption=>object(v)&&id(v.id)&&str(v.label)&&str(v.location);
const match=(v:unknown):v is Match=>object(v)&&id(v.id)&&['code','name','brand','formula','bodega','reason'].every(k=>str(v[k]))&&typeof v.active==='boolean'&&typeof v.operational==='boolean';
const summary=(v:unknown):v is Summary=>object(v)&&['createdAt','productId','name','code','brand','formula','ownerCompanyName','bodega','priceA','minimum','initialQuantity','actorName','role'].every(k=>str(v[k]))
 &&(v.minimumSource===undefined||str(v.minimumSource))&&(v.identifier===undefined||str(v.identifier));
const pct=(v:unknown)=>typeof v==='number'&&Number.isInteger(v)&&v>=0&&v<100;
const legacyMinimum=(v:unknown):v is LegacyMinimum=>object(v)&&['value','legacyId','clave','fmsi','formula','brand','price'].every(k=>str(v[k]))&&MONEY.test(v.value as string)
 &&typeof v.count==='number';
const identity=(v:unknown):v is Identity=>object(v)&&['category','clave','difference','identifier','message'].every(k=>str(v[k]))&&typeof v.complete==='boolean'
 &&['ok','alert','blocked','support'].includes(v.state as string)&&Array.isArray(v.products)&&v.products.every(match);
const identifierCodes=(v:unknown):v is IdentifierCodes=>object(v)&&str(v.unknown)&&object(v.brands)&&Object.values(v.brands).every(str)
 &&Array.isArray(v.products)&&v.products.every(p=>object(p)&&str(p.code)&&str(p.label))&&object(v.formulas)&&Object.values(v.formulas).every(strings);
const proposal=(v:unknown):v is MinimumProposal=>object(v)&&['legacy','brand','none'].includes(v.source as string)&&str(v.value)&&str(v.label)&&str(v.detail);
export function validOptions(v:unknown,scope:PortalScope):v is Options{
 if(!object(v)||!sameScope(v.scope,scope)||!['management','submanagement'].includes(v.role as string)||typeof v.canCreate!=='boolean'||typeof v.aliasesEnabled!=='boolean')return false;
 if(!Array.isArray(v.companies)||v.companies.length!==2||!v.companies.every(c=>object(c)&&id(c.id)&&str(c.name)&&['vafri','fv'].includes(c.role as string)&&typeof c.allowed==='boolean'
  &&(c.listA===null||object(c.listA)&&id(c.listA.id)&&str(c.listA.name))&&Array.isArray(c.links)&&c.links.every(link)&&(c.suggestedLinkId===null||id(c.suggestedLinkId))))return false;
 if(!Array.isArray(v.brands)||!v.brands.every(b=>object(b)&&str(b.name)&&['vafri','fv'].includes(b.companyRole as string)))return false;
 if(!['vafriBrands','fortroLines','formulas','variantFormulas','types','subtypes'].every(k=>strings(v[k])))return false;
 if(!object(v.minimumRules)||!Object.values(v.minimumRules).every(r=>object(r)&&pct(r.discountPct)&&pct(r.promptPaymentPct)))return false;
 if(v.secondBodega!==undefined&&v.secondBodega!==null&&!(object(v.secondBodega)&&str(v.secondBodega.brand)&&id(v.secondBodega.linkId)&&strings(v.secondBodega.taconFormulas)))return false;
 if(!object(v.brandSpelling)||!Object.values(v.brandSpelling).every(str))return false;
 if(v.identifierCodes!==undefined&&!identifierCodes(v.identifierCodes))return false;
 return Array.isArray(v.recent)&&v.recent.every(summary);
}
export function validCheck(v:unknown,scope:PortalScope):v is Check{
 return object(v)&&sameScope(v.scope,scope)&&str(v.clave)&&str(v.brand)&&str(v.formula)&&(v.suggestedCompanyRole===null||['vafri','fv'].includes(v.suggestedCompanyRole as string))
  &&Array.isArray(v.duplicates)&&v.duplicates.every(match)&&Array.isArray(v.similar)&&v.similar.every(match)
  &&(v.legacyMinimum===null||legacyMinimum(v.legacyMinimum))&&(v.identity===undefined||identity(v.identity));
}
function plan(v:unknown):v is Plan{
 if(!object(v)||!['name','code','clave','brand','formula','weightKg','initialQuantity','uom','type','subtype','fmsi','legacyKey','barcode'].every(k=>str(v[k])))return false;
 if(v.identifier!==undefined&&!str(v.identifier))return false;
 const t=v.template,o=v.ownerCompany,p=v.prices,r=v.reference;
 if(!object(t)||!['new','extend'].includes(t.action as string)||typeof t.variant!=='boolean'||!str(t.name)||!(t.id===null||id(t.id)))return false;
 if(!object(o)||!id(o.id)||!str(o.name)||!link(v.link)||!object(r)||!id(r.id)||!['code','name','uom','category'].every(k=>str(r[k])))return false;
 if(!object(p)||!['cost','A','B','C','minimum'].every(k=>str(p[k]))||!proposal(v.minimumProposal))return false;
 const pairs=(x:unknown,k:string)=>Array.isArray(x)&&x.every(e=>object(e)&&str(e.companyName)&&str(e[k]));
 return pairs(v.lists,'listName')&&pairs(v.taxes,'name')&&strings(v.aliases)&&strings(v.warnings)&&Array.isArray(v.similar)&&v.similar.every(match);
}
export function validSubmit(v:unknown,scope:PortalScope,requestId:string,mode:'preview'|'create'):v is Submit{
 if(!object(v)||!sameScope(v.scope,scope)||v.requestId!==requestId)return false;
 if(v.ok===false)return v.mode===mode&&Array.isArray(v.errors)&&v.errors.every(e=>object(e)&&str(e.field)&&str(e.message));
 if(v.ok!==true||v.mode!==mode||!plan(v.plan))return false;
 if(mode==='preview')return true;
 const product=v.product,checks=v.checks;
 return object(product)&&id(product.id)&&id(product.templateId)&&str(product.code)&&str(product.displayName)&&summary(v.summary)
  &&object(checks)&&['supplyRequest','warehouse','priceVafri','priceFricciones','minimum','stock'].every(k=>typeof checks[k]==='boolean');
}

/** The exact wire body the server validates (strings only; it normalizes spaces and case). */
export function productPayload(form:Form,options?:Pick<Options,'identifierCodes'>){
 const {aliases,productCode,formulaCode,...rest}=form;
 // An Odoo without the identifier rejects unknown fields.
 return {...rest,...(options?.identifierCodes?{productCode,formulaCode}:{}),aliases:aliases.split(/[\n,;]+/).map(a=>a.trim()).filter(Boolean)};
}
export function companyForBrand(brand:string,options:Pick<Options,'vafriBrands'|'companies'>){
 const key=brand.trim().toUpperCase();
 if(!key)return undefined;
 const role=options.vafriBrands.includes(key)?'vafri':'fv';
 return options.companies.find(c=>c.role===role);
}
const plain=(v:string)=>v.normalize('NFD').replace(/[\u0300-\u036f]/g,'').trim().replace(/\s+/g,' ').toUpperCase();
/** Same rule as Odoo: the type decides when captured, then fórmula, then how the description starts. */
export function isTacon(form:Pick<Form,'type'|'formula'|'description'>,formulas:string[]){
 if(plain(form.type))return plain(form.type).includes('TACON');
 return formulas.includes(plain(form.formula))||/^(PASTA )?TACON\b/.test(plain(form.description));
}
export function suggestedLink(form:Form,company:CompanyOption,options:Pick<Options,'secondBodega'>){
 const second=options.secondBodega;
 if(second&&company.role==='vafri'&&form.brand.trim().toUpperCase()===second.brand&&company.links.some(l=>l.id===second.linkId)&&!isTacon(form,second.taconFormulas))return second.linkId;
 return company.suggestedLinkId??company.links[0]?.id??'';
}
/** Quick checks before asking Odoo; the server repeats every rule. */
export function localErrors(form:Form,options:Pick<Options,'fortroLines'>):FieldError[]{
 const errors:FieldError[]=[];
 const e=(field:string,message:string)=>errors.push({field,message});
 if(!form.clave.trim())e('clave','Escribe la clave que conoce el equipo (por ejemplo 736V).');
 if(form.brand.trim().toUpperCase()==='FORTRO')e('brand',`FORTRO es una línea: registra la submarca (${options.fortroLines.join(', ')}).`);
 else if(!form.brand.trim())e('brand','Escribe la marca.');
 if(form.description.trim().length<3)e('description','Escribe la descripción o aplicación (vehículo).');
 if(!form.ownerCompanyId)e('ownerCompanyId','Elige la empresa.');
 if(!form.linkId)e('linkId','Elige la bodega.');
 if(!/^(0|[1-9][0-9]{0,8})(\.[0-9]{1,4})?$/.test(form.cost.trim()))e('cost','Escribe el costo (sin signos, con punto decimal).');
 if(!MONEY.test(form.priceA.trim())||Number(form.priceA)<=0)e('priceA','Escribe el precio en Lista A, mayor que cero.');
 if(!MONEY.test(form.minimum.trim())||Number(form.minimum)<=0)e('minimum','Escribe el precio mínimo, mayor que cero.');
 else if(MONEY.test(form.priceA.trim())&&Number(form.minimum)>Number(form.priceA))e('minimum','El precio mínimo no puede ser mayor que el precio en Lista A.');
 if(form.weightKg.trim()&&Number(form.weightKg)===0.01)e('weightKg','0.01 kg es el marcador del sistema anterior, no un peso real. Déjalo vacío si no lo conoces.');
 return errors;
}
export const brandKey=(brand:string,options:Pick<Options,'brandSpelling'>)=>{const b=brand.trim().replace(/\s+/g,' ').toUpperCase();return options.brandSpelling[b]??b;};
const cents=(v:string)=>{const [i,d='']=v.trim().split('.');return Number(i)*100+Number((d+'00').slice(0,2));};
const fromCents=(c:number)=>`${Math.floor(c/100)}.${String(c%100).padStart(2,'0')}`;
export const MINIMUM_LABELS:Record<MinimumSource,string>={legacy:'sistema anterior',brand:'calculado por marca',none:'sin descuento'};
/** Same rule and rounding as Odoo (`_minimum_proposal`): 87.60 VAFRI → 57.47. `legacy` must belong to the current clave/marca/fórmula. */
export function proposeMinimum(brand:string,priceA:string,legacy:LegacyMinimum|null,options:Pick<Options,'minimumRules'|'fortroLines'|'brandSpelling'>):MinimumProposal|null{
 if(legacy)return {value:legacy.value,source:'legacy',label:MINIMUM_LABELS.legacy,
  detail:`Costo mínimo de ${legacy.brand} ${legacy.clave}${legacy.formula&&legacy.formula!=='N/A'?` ${legacy.formula}`:''} en el sistema anterior (precio ${legacy.price||'—'}).`};
 const key=brandKey(brand,options);
 if(!key||!MONEY.test(priceA.trim())||Number(priceA)<=0)return null;
 const ruleBrand=options.fortroLines.includes(key)?'FORTRO':key,rule=options.minimumRules[ruleBrand],a=cents(priceA);
 if(!rule)return {value:fromCents(a),source:'none',label:MINIMUM_LABELS.none,detail:`${key} no tiene regla de descuento: el mínimo propuesto es la Lista A.`};
 const n=a*(100-rule.discountPct)*(100-rule.promptPaymentPct);
 return {value:fromCents(Math.floor((2*n+10000)/20000)),source:'brand',label:MINIMUM_LABELS.brand,
  detail:`Lista A − ${rule.discountPct} % − ${rule.promptPaymentPct} % (descuentos de ${ruleBrand}).`};
}
export const tiers=(a:string)=>{const n=Number(a);return MONEY.test(a.trim())&&n>0?{B:(Math.round(n*110)/100).toFixed(2),C:(Math.round(n*121)/100).toFixed(2)}:null;};
export const money=(v:string)=>Number.isFinite(Number(v))?Number(v).toLocaleString('es-MX',{style:'currency',currency:'MXN'}):v;
export const localDateTime=(v:string)=>{const d=new Date(v.replace(' ','T')+'Z');return Number.isFinite(d.getTime())?d.toLocaleString('es-MX',{timeZone:'America/Mexico_City',dateStyle:'short',timeStyle:'short'}):v;};
export const MESSAGES={forbidden:'Tu acceso cambió o venció. Regresa al acceso único.',conflict:'Tu acceso o empresa cambió mientras capturabas. Recarga la página.',
 unknown:'No se confirmó el resultado. Reintenta: el alta no se duplica.',scope:'No se pudo validar el alcance de la respuesta. Regresa al acceso único.'};
