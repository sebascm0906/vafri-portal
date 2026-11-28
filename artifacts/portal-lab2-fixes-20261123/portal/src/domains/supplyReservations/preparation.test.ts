import {expect,it} from 'vitest';
import {addedLine,allReady,checkTyped,defaultQuantity,finishLines,initialLines,lineProblem,loadPrep,shortage,type PrepLine} from './preparation';
import {requestFixture} from './fixtures';
import type {Fraction} from './contract';
const fraction=(available:number|undefined,extra:Partial<Fraction>={})=>({...requestFixture.fractions[0],state:'preparing',availability:available===undefined?null:{'81':available},...extra}) as unknown as Fraction;
it('Surtir defaults to Pidió, or to Disponible with «Faltante» and a reason when stock is short',()=>{
 expect(initialLines(fraction(20))[0]).toMatchObject({requested:12,available:20,input:'12',reasonKind:''});
 const short=initialLines(fraction(7.5))[0];expect(short).toMatchObject({input:'7',reasonKind:'Sin existencia suficiente'});expect(shortage(short)).toBe(true);
 expect(lineProblem(short)).toBeNull();
 expect(defaultQuantity({requested:5,available:null,rounding:1})).toBe(5);
});
it('typing above Disponible resets to the default and unmarks Listo',()=>{
 const l={...initialLines(fraction(7))[0],ready:true};
 const {line,message}=checkTyped(l,'9');expect(line).toMatchObject({input:'7',ready:false});expect(message).toMatch(/hay 7 Unidades/);
 const lower=checkTyped(l,'3').line;expect(lower.input).toBe('3');expect(lineProblem(lower)).toBeNull();
 const exact=checkTyped(initialLines(fraction(20))[0],'5').line;expect(lineProblem(exact)).toBe('Elige el motivo del cambio.');
});
it('a reduction needs a reason, an added product carries «Agregado por Almacén»',()=>{
 const l=checkTyped(initialLines(fraction(20))[0],'10').line;
 expect(finishLines([{...l,reasonKind:'Merma o producto dañado',reasonText:'caja rota'}])).toEqual([{productId:81,quantity:10,reason:'Merma o producto dañado: caja rota'}]);
 const added:PrepLine={...addedLine({id:82,name:'Extra',code:'X',uom:'Unidades',rounding:1,companyId:1,available:4}),input:'4',ready:true};
 expect(lineProblem(added)).toBeNull();expect(finishLines([added])[0]).toEqual({productId:82,quantity:4,reason:'Agregado por Almacén'});
 expect(lineProblem({...added,input:'5'})).toMatch(/Solo hay 4/);
 expect(allReady([added])).toBe(true);expect(allReady([{...added,ready:false}])).toBe(false);
});
it('unsent work survives a reload but never above the current Disponible',()=>{
 const store=new Map<string,string>();const s={getItem:(k:string)=>store.get(k)??null,setItem:(k:string,v:string)=>void store.set(k,v),removeItem:(k:string)=>void store.delete(k)};
 const base=initialLines(fraction(7));
 store.set('k',JSON.stringify([{...base[0],input:'6',reasonKind:'Merma o producto dañado',ready:true}]));
 expect(loadPrep(s,'k',base)[0]).toMatchObject({input:'6',ready:true});
 store.set('k',JSON.stringify([{...base[0],input:'12',ready:true}]));
 expect(loadPrep(s,'k',base)[0]).toMatchObject({input:'7',ready:false});
 store.set('k','{broken');expect(loadPrep(s,'k',base)).toEqual(base);
});
