import {expect,it} from 'vitest';
import {parseCatalogConsultation} from './contract';
const metadata={originalKey:'SYN-8',fmsi:'SYN',brand:'SYN',formula:'Prueba',measure:'8',unit:'set8'};
const value={schemaVersion:1,mode:'consultation_only',salesEnabled:false,company:{id:'2',name:'Sintética'},scope:{accessId:'a',identityId:'i'},priceList:{name:'A',currency:'MXN',taxIncluded:true},customers:[],products:[{id:'1',reference:'SYN-8',name:'Juego sintético',variant:'',price:635,metadata}]};
it.each(['piece','set8'])('preserva unidad %s y precio literal sin mutar entrada',unit=>{
 const input={...value,products:[{...value.products[0],metadata:{...metadata,unit}}]};const before=JSON.stringify(input);
 const result=parseCatalogConsultation(input,'2',{accessId:'a',identityId:'i'});
 expect(result.products[0].metadata?.unit).toBe(unit);expect(result.products[0].price).toBe(635);expect(JSON.stringify(input)).toBe(before);
});
it.each(['box','set4','SET8','',null,8])('rechaza unidad desconocida %s',unit=>{expect(()=>parseCatalogConsultation({...value,products:[{...value.products[0],metadata:{...metadata,unit}}]})).toThrow();});
it('conserva precio nulo sin inferir precio por pieza',()=>{expect(parseCatalogConsultation({...value,products:[{...value.products[0],price:null}]}).products[0].price).toBeNull();});
it('no relaja scope ni habilita ventas por admitir set8',()=>{
 expect(()=>parseCatalogConsultation(value,'3')).toThrow();expect(()=>parseCatalogConsultation(value,'2',{accessId:'other',identityId:'i'})).toThrow();expect(()=>parseCatalogConsultation({...value,salesEnabled:true})).toThrow();
});

it('mantiene precisión de B/C y compatibilidad de la respuesta antigua',()=>{
 const source={...value,products:[{...value.products[0],price:0.092,listPrices:{version:1,A:0.092,B:0.1012,C:0.11132}}]};
 const before=JSON.stringify(source);
 expect(parseCatalogConsultation(source).products[0].listPrices?.C).toBe(0.11132);
 expect(JSON.stringify(source)).toBe(before);
 expect(parseCatalogConsultation(value).products[0].listPrices).toBeUndefined();
});
it.each([{version:2,A:635,B:698.5,C:768.35},{version:1,A:100,B:110,C:121},{version:1,A:635,B:500,C:400},{version:1,A:635,B:null,C:768.35}])('rechaza listas incompatibles %j',listPrices=>{
 expect(()=>parseCatalogConsultation({...value,products:[{...value.products[0],listPrices}]})).toThrow();
});
