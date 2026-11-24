export type CatalogListPrices = Readonly<{version:1;A:number|null;B:number|null;C:number|null}>;
export type CatalogMetadata = Readonly<{originalKey:string;fmsi:string;brand:string;formula:string;measure:string;unit:'piece'|'set8'}>;
export type CatalogConsultation = Readonly<{
  schemaVersion: 1; mode: 'consultation_only'; salesEnabled: false;
  company: {id:string;name:string};
  scope: {accessId:string;identityId:string};
  priceList: {name:string;currency:'MXN';taxIncluded:true};
  customers: readonly {id:string;name:string}[];
  products: readonly {id:string;reference:string;name:string;variant:string;price:number|null;listPrices?:CatalogListPrices;metadata?:CatalogMetadata}[];
}>;
const invalid = () => new Error('Catálogo de consulta no disponible.');
function object(value:unknown):Record<string,unknown>{
  if(!value || typeof value!=='object' || Array.isArray(value))throw invalid();
  return value as Record<string,unknown>;
}
function text(value:unknown):string{
  if(typeof value!=='string'||!value.trim()||value.length>500)throw invalid();return value;
}
function rows(value:unknown,max:number):Record<string,unknown>[] {
  if(!Array.isArray(value)||value.length>max)throw invalid();
  const result=value.map(object);const ids=result.map(row=>text(row.id));
  if(new Set(ids).size!==ids.length)throw invalid();return result;
}
function parseMetadata(value:unknown):CatalogMetadata {
 const row=object(value);if(row.unit!=='piece'&&row.unit!=='set8')throw invalid();
 return {originalKey:text(row.originalKey),fmsi:text(row.fmsi),brand:text(row.brand),formula:text(row.formula),measure:text(row.measure),unit:row.unit};
}
function parseListPrices(value:unknown,price:unknown):CatalogListPrices {
 const row=object(value);
 if(row.version!==1||row.A!==price)throw invalid();
 for(const key of ['A','B','C']) {
  if(price===null ? row[key]!==null : typeof row[key]!=='number'||!Number.isFinite(row[key])||(row[key] as number)<0)throw invalid();
 }
 if(price!==null&&((row.B as number)<(row.A as number)||(row.C as number)<(row.B as number)))throw invalid();
 return {version:1,A:row.A as number|null,B:row.B as number|null,C:row.C as number|null};
}
export function parseCatalogConsultation(value:unknown,companyId?:string, expectedScope?:{accessId:string;identityId:string}):CatalogConsultation {
  const body=object(value),company=object(body.company),list=object(body.priceList);
  if(body.schemaVersion!==1||body.mode!=='consultation_only'||body.salesEnabled!==false||list.currency!=='MXN'||list.taxIncluded!==true)throw invalid();
  const scope=object(body.scope);
  const accessId=text(scope.accessId),identityId=text(scope.identityId);
  if(expectedScope&&(accessId!==expectedScope.accessId||identityId!==expectedScope.identityId))throw invalid();
  const id=text(company.id);if(companyId!==undefined&&id!==companyId)throw invalid();
  return {schemaVersion:1,mode:'consultation_only',salesEnabled:false,
    scope:{accessId,identityId},company:{id,name:text(company.name)},priceList:{name:text(list.name),currency:'MXN',taxIncluded:true},
    customers:rows(body.customers,500).map(row=>({id:text(row.id),name:text(row.name)})),
    products:rows(body.products,1500).map(row=>{
      if(row.price!==null && (typeof row.price!=='number'||!Number.isFinite(row.price)||row.price<0))throw invalid();
      if(typeof row.variant!=='string'||row.variant.length>500)throw invalid();
      return {id:text(row.id),reference:text(row.reference),name:text(row.name),variant:row.variant,price:row.price as number|null,...(row.listPrices===undefined?{}:{listPrices:parseListPrices(row.listPrices,row.price)}),...(row.metadata===undefined?{}:{metadata:parseMetadata(row.metadata)})};
    })};
}
