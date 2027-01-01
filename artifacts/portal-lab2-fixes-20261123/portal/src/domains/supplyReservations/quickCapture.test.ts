import {describe,expect,it} from 'vitest';
import {claveOf,inBatches,mergeLines,normalizeKey,parseList,resolveLine,describeRejection,sentBodyProblems,slipProblems,wholeQuantity} from './quickCapture';
const p=(id:number,code:string,name:string)=>({id,code,name});
const v736=p(1,'CAT-VAFRI-1-VAFRI-0073681','[CAT-VAFRI-1-VAFRI-0073681] 736V · NISSAN PLATINA');
const g736=p(2,'CAT-VAFRI-2-TL-00736042','[CAT-VAFRI-2-TL-00736042] 736G · NISSAN PLATINA');
const fr750=p(3,'CAT-VAFRI-5-FR-00750941','[CAT-VAFRI-5-FR-00750941] 750P · ATLANTIC, COMBI');
const tl750=p(4,'CAT-VAFRI-433-TL-00750942','[CAT-VAFRI-433-TL-00750942] 750P · ATLANTIC, COMBI');
const heremex=p(5,'HEREMEX-10-10','REMACHE TROPICALIZADO (10-10) — HEREMEX');
const grande=p(6,'CAT-VAFRI-382-FV-VC 47 GRAND','[CAT-VAFRI-382-FV-VC 47 GRAND] 47 GRANDE · REMACHE SEMI TUBULAR');
describe('quick capture',()=>{
 it('reads the clave people know',()=>{expect(claveOf(v736)).toBe('736V');expect(claveOf(heremex)).toBe('HEREMEX-10-10');expect(claveOf(grande)).toBe('47 GRANDE');expect(normalizeKey(' 736-v.')).toBe('736V');});
 it('parses Excel columns, commas, spaces, brand hints and missing quantities',()=>{
  expect(parseList('736V\t20\r\n1036S,10\n# comentario\n\n750P TL 12\n8048\n3-3P 2.5\n736V\tTL\t4\n1188 20.00').map(l=>[l.clave,l.hint,l.quantity,!!l.error])).toEqual([['736V','',20,false],['1036S','',10,false],['750P','TL',12,false],['8048','',null,false],['3-3P','',null,true],['736V','TL',4,false],['1188','',20,false]]);
 });
 it('sums a clave pasted twice',()=>{expect(mergeLines(parseList('736V 5\n736v 7')).map(l=>l.quantity)).toEqual([12]);});
 it('adds only an exact clave without asking',()=>{
  const [l]=parseList('736V 20');expect(resolveLine(l,[v736,g736])).toMatchObject({kind:'found',product:{id:1}});
  const [code]=parseList('heremex-10-10 3');expect(resolveLine(code,[heremex])).toMatchObject({kind:'found',product:{id:5}});
 });
 it('asks when the clave exists in two brands, and the brand hint settles it',()=>{
  const [l]=parseList('750P 12');const r=resolveLine(l,[fr750,tl750]);expect(r.kind).toBe('review');
  const [h]=parseList('750P TL 12');expect(resolveLine(h,[fr750,tl750])).toMatchObject({kind:'found',product:{id:4}});
 });
 it('a clave with a space is still exact',()=>{const [l]=parseList('47 GRANDE 20');expect(resolveLine(l,[grande])).toMatchObject({kind:'found',product:{id:6}});});
 it('a partial or equivalent hit is offered, never added silently; nothing found is reported',()=>{
  const [l]=parseList('736E 4');expect(resolveLine(l,[v736])).toMatchObject({kind:'review',options:[{id:1}]});
  expect(resolveLine(l,[]).kind).toBe('missing');
  const [q]=parseList('736V');expect(resolveLine(q,[v736]).kind).toBe('invalid');
 });
 it('runs lookups a few at a time and keeps order',async()=>{
  let running=0,peak=0;const out=await inBatches([1,2,3,4,5,6,7,8,9],4,async n=>{running++;peak=Math.max(peak,running);await new Promise(r=>setTimeout(r,1));running--;return n*2;});
  expect(out).toEqual([2,4,6,8,10,12,14,16,18]);expect(peak).toBe(4);
 });
 it('production 03/12: Excel rows with description and price never become quantities',()=>{
  const rows=parseList('8013595\t8013EP VFR\t10.98\n8013591\t8013EP VFC\t12\t9.99\n3905105\tVFR\t9.99\n736V\t20\t35.50\n736V 9.99\n736V 20 35\n736V 10,5\n736V\t0\n736V\t150000');
  expect(rows.map(l=>l.quantity)).toEqual([null,null,null,null,null,null,null,null,null]);
  expect(rows.map(l=>l.error)).toEqual([
   'La cantidad «10.98» trae decimales; escribe piezas enteras.',
   'Trae 4 columnas. Deja solo clave y cantidad (o clave, marca y cantidad).',
   'La cantidad «9.99» trae decimales; escribe piezas enteras.',
   'Trae dos números. Deja solo clave y cantidad (o clave, marca y cantidad).',
   'La cantidad «9.99» trae decimales; escribe piezas enteras.',
   'Trae varios números. Deja solo clave y cantidad (o clave, marca y cantidad).',
   'La cantidad «10,5» trae decimales; escribe piezas enteras.',
   'La cantidad debe ser de 1 pieza o más.',
   'Máximo 100,000 piezas por renglón (trae 150,000).']);
  // A row with an error is reported with its reason and is never looked up or added.
  expect(resolveLine(rows[0],[v736])).toEqual({kind:'invalid',line:rows[0],reason:rows[0].error});
 });
 it('repeated rows with errors stay apart; a repeated clave over 100,000 is an error',()=>{
  expect(mergeLines(parseList('736V 9.5\n736V 9.5')).length).toBe(2);
  const [m]=mergeLines(parseList('736V 60000\n736V 60000'));expect(m.quantity).toBeNull();expect(m.error).toContain('120,000');
  expect(mergeLines(parseList('INDUX-3-3 600\nINDUX-3-3 600'))[0].quantity).toBe(1200);
 });
 it('whole pieces only',()=>{
  expect(wholeQuantity('12')).toEqual({quantity:12});expect(wholeQuantity('12.000')).toEqual({quantity:12});
  expect(wholeQuantity('12.5')).toHaveProperty('error');expect(wholeQuantity('abc')).toHaveProperty('error');
 });
 it('names each product that would make Odoo answer invalid_request',()=>{
  const items=[{product:v736,quantity:'9.99'},{product:g736,quantity:'10'},{product:fr750,quantity:''},{product:tl750,quantity:'100001'}];
  expect(slipProblems(items)).toEqual([
   'CAT-VAFRI-1-VAFRI-0073681 (NISSAN PLATINA): La cantidad «9.99» trae decimales; escribe piezas enteras.',
   'CAT-VAFRI-5-FR-00750941 (ATLANTIC, COMBI): falta la cantidad.',
   'CAT-VAFRI-433-TL-00750942 (ATLANTIC, COMBI): Máximo 100,000 piezas por renglón (trae 100,001).']);
  expect(slipProblems(Array.from({length:300},(_,i)=>({product:p(100+i,'C'+i,'X'),quantity:'1'})))).toEqual([]);
  const many=Array.from({length:301},(_,i)=>({product:p(100+i,'C'+i,'X'),quantity:'1'}));
  expect(slipProblems(many)[0]).toBe('Tu solicitud tiene 301 productos y el máximo es 300 por envío. Quita 1 y mándalos en otra solicitud.');
 });
 it('explains a kept request that Odoo rejected',()=>{
  const lines=Array.from({length:301},(_,i)=>({productId:i+1,quantity:i<3?9.99:4}));
  expect(sentBodyProblems({requestId:'x',purpose:'resupply',lines})).toEqual(['Llevaba 301 productos y el máximo es 300 por solicitud.','3 productos llevaban cantidad con decimales; deben ser piezas enteras.']);
  expect(sentBodyProblems({lines:[{productId:1,quantity:2}]})).toEqual([]);
 });
 it('says the product and quantity Odoo named in «detail»',()=>{
  expect(describeRejection({reason:'quantity_not_whole',productId:7,quantity:9.99,productCode:'VAFRI-8013595',productName:'8013EP · FORD'})).toBe('VAFRI-8013595 (8013EP · FORD): la cantidad 9.99 trae decimales; deben ser piezas enteras.');
  expect(describeRejection({reason:'too_many_lines',lines:301,max:300})).toBe('Llevaba 301 productos y el máximo es 300 por solicitud.');
  expect(describeRejection({reason:'quantity_invalid',productId:4,quantity:100001,max:100000})).toBe('El producto 4: la cantidad 100,001 no es válida; debe ser de 1 a 100,000 piezas.');
  expect(describeRejection({reason:'otro'})).toBeNull();expect(describeRejection(undefined)).toBeNull();
 });
 it('rivets by the thousands, as Nestor pasted them on 05/12 (Excel «6,000» is six thousand)',()=>{
  const rows=parseList('INDUX-3-3\t6000\nINDUX-4-4\t4,000\nINDUX-7-7 3000\nINDUX-21MA\t2,500\nCAT-MEF-469-INDUX-SA167433\t1,200\n736V\t1,250,000\n736V\t6.000');
  expect(rows.map(l=>[l.clave,l.quantity])).toEqual([['INDUX-3-3',6000],['INDUX-4-4',4000],['INDUX-7-7',3000],['INDUX-21MA',2500],['CAT-MEF-469-INDUX-SA167433',1200],['736V',null],['736V',6]]);
  expect(rows[5].error).toBe('Máximo 100,000 piezas por renglón (trae 1,250,000).');
  expect(wholeQuantity('6,000')).toEqual({quantity:6000});expect(wholeQuantity('6,5')).toHaveProperty('error');
 });
});

describe('Nestor 11/12: FORTRO list pasted as clave, marca, cantidad',()=>{
 const r1478=p(10,'CAT-MEF-303-FORTRO-R1478F','[CAT-MEF-303-FORTRO-R1478F] R1478 · R CON GOTA TAPAS Y MAZA DISCO 14,15 1/2');
 const f226=p(11,'CAT-MEF-175-FORTRO-F226','[CAT-MEF-175-FORTRO-F226] F226226 · AJUSTADOR MANUAL');
 const leva=p(12,'CAT-MEF-4-FORTRO-00139','[CAT-MEF-4-FORTRO-00139] 00139 · LEVA DE CUCHILLA NAVISTAR');
 const iatco=p(13,'CAT-MEF-145-IATCO-B0231','[CAT-MEF-145-IATCO-B0231] B0231 · BUJE 1 3/4');
 const fv=p(14,'CAT-VAFRI-391-FV-VCBC134','[CAT-VAFRI-391-FV-VCBC134] B0231 · BUJE DE COBRE 1 3/4"');
 const line=(t:string)=>parseList(t)[0];
 it('the clave inside the CAT code is exact, even when the name says another one',()=>{
  expect(resolveLine(line('R1478F\tFORTRO\t100'),[r1478])).toMatchObject({kind:'found',product:{id:10}});
  expect(resolveLine(line('F226 FORTRO 1'),[f226])).toMatchObject({kind:'found',product:{id:11}});
  expect(resolveLine(line('R1478F 100'),[r1478])).toMatchObject({kind:'found',product:{id:10}});
 });
 it('with the identifier as code, the clave, the brand and both codes still resolve',()=>{
  const x={id:20,code:'FTRBXX-R1478F',internalCode:'CAT-MEF-303-FORTRO-R1478F',name:'[FTRBXX-R1478F] R1478 · R CON GOTA'};
  for(const typed of ['R1478F\tFORTRO\t100','R1478F 100','FTRBXX-R1478F 100','CAT-MEF-303-FORTRO-R1478F 100'])expect(resolveLine(line(typed),[x])).toMatchObject({kind:'found',product:{id:20}});
  expect(claveOf(x)).toBe('R1478');
 });
 it('the catalog key Odoo sends is exact',()=>{
  expect(resolveLine(line('R14950CPF FORTRO 700'),[{id:15,code:'MEF-305',name:'R14950CP · REMACHE GOTA',key:'R14950CPF',brand:'FORTRO'}])).toMatchObject({kind:'found',product:{id:15}});
 });
 it('the brand column accepts the brand name, its code in the CAT code or any case',()=>{
  expect(resolveLine(line('1212 fortro 2'),[p(16,'CAT-MEF-43-FORTRO-1212','1212 · TAPA CHICA'),p(17,'CAT-MEF-44-IATCO-1212','1212 · TAPA')])).toMatchObject({kind:'found',product:{id:16}});
  expect(resolveLine(line('1212 IATCO 2'),[{id:18,code:'X-1212',name:'1212 · TAPA',brand:'IATCO'},{id:19,code:'Y-1212',name:'1212 · TAPA',brand:'FORTRO'}])).toMatchObject({kind:'found',product:{id:18}});
 });
 it('leading zeros: «00139» is exact and Excel’s «139» still finds it',()=>{
  expect(resolveLine(line('00139\tFORTRO\t1'),[leva])).toMatchObject({kind:'found',product:{id:12}});
  expect(resolveLine(line('139\tFORTRO\t1'),[leva])).toMatchObject({kind:'found',product:{id:12}});
 });
 it('a clave that exists only in another brand is offered with the reason, never hidden as «no encontrada»',()=>{
  const r=resolveLine(line('B0231\tFORTRO\t5'),[fv,iatco]);
  expect(r).toMatchObject({kind:'review',options:[{id:14},{id:13}]});
  expect(r.kind==='review'&&r.note).toBe('No existe en FORTRO; existe en FV, IATCO. Elige solo si es la misma pieza.');
  expect(resolveLine(line('ZZ999\tFORTRO\t5'),[fv]).kind).toBe('missing');
 });
});
