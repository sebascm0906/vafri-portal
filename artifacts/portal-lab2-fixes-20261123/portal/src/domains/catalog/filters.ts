export type CatalogFilterProduct={name:string;reference:string;variant:string;metadata?:{brand?:string;formula?:string;[key:string]:unknown}};
export type CatalogFilterSelection={category?:string;brand?:string;formula?:string;query?:string};
const categories=[['pastas','Pastas'],['remaches','Remaches'],['discos','Discos'],['kits','Kits de clutch'],['balatas','Balatas'],['tacones','Tacones'],['otros','Otros productos']] as const;
const normalize=(value:string)=>value.normalize('NFD').replace(/[\u0300-\u036f]/g,'').trim().toLocaleLowerCase();
function categoryOf(product:CatalogFilterProduct):string {
 // Display names may start with a key/FMSI followed by the middle-dot separator.
 const name=normalize(product.name).replace(/^[^·]+·\s*/,''),formula=normalize(product.metadata?.formula??product.variant);
 if(/^(?:pastas?\s+)?tacon(?:es)?\b/.test(name)||formula==='pasta tacon')return 'tacones';
 if(/^remaches?\b/.test(name)||formula==='remache')return 'remaches';
 if(/^kits?\s+(?:de\s+)?(?:doble\s+)?(?:clutch|embrague)\b/.test(name)||['kit clutch','kit doble embrague'].includes(formula))return 'kits';
 if(/^discos?\b/.test(name)||['disco','disco agricola'].includes(formula))return 'discos';
 if(/^balatas?\b/.test(name)||formula==='segmento balata')return 'balatas';
 if(/^pastas?\b/.test(name)||['vfc','vfb','vfr'].includes(formula))return 'pastas';
 return 'otros';
}
export function categoryOptions(products:readonly CatalogFilterProduct[]):{id:string;label:string;count:number}[]{
 const counts=new Map<string,number>();
 products.forEach(product=>{const id=categoryOf(product);counts.set(id,(counts.get(id)??0)+1);});
 return [{id:'all',label:'Todos',count:products.length},...categories.map(([id,label])=>({id,label,count:counts.get(id)??0})).filter(option=>option.count>0)];
}
export function filterCatalogProducts<T extends CatalogFilterProduct>(products:readonly T[],{category='all',brand='',formula='',query=''}:CatalogFilterSelection):T[]{
 const search=normalize(query);
 return products.filter(product=>(category==='all'||categoryOf(product)===category)
  &&(!brand||normalize(product.metadata?.brand??'')===normalize(brand))
  &&(!formula||normalize(product.metadata?.formula??'')===normalize(formula))
  &&(!search||normalize(`${product.reference} ${product.name} ${product.variant} ${Object.values(product.metadata??{}).join(' ')}`).includes(search)));
}
function meaningfulOptions(values:(string|undefined)[]):string[]{
 const options=new Map<string,string>();
 values.forEach(value=>{const key=normalize(value??'');if(key&&!['na','n/a'].includes(key)&&!options.has(key))options.set(key,value!.trim());});
 return [...options.values()].sort((a,b)=>a.localeCompare(b,'es'));
}
export function brandOptions(products:readonly CatalogFilterProduct[],category:string):string[]{
 return meaningfulOptions(filterCatalogProducts(products,{category}).map(product=>product.metadata?.brand));
}
export function formulaOptions(products:readonly CatalogFilterProduct[],category:string,brand:string):string[]{
 return meaningfulOptions(filterCatalogProducts(products,{category,brand}).map(product=>product.metadata?.formula));
}
