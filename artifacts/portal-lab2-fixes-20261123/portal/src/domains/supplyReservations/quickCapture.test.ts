import {describe,expect,it} from 'vitest';
import {claveOf,inBatches,mergeLines,normalizeKey,parseList,resolveLine} from './quickCapture';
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
  expect(parseList('736V\t20\r\n1036S,10\n# comentario\n\n750P TL 12\n8048\n3-3P 2.5').map(l=>[l.clave,l.hint,l.quantity])).toEqual([['736V','',20],['1036S','',10],['750P','TL',12],['8048','',null],['3-3P','',2.5]]);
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
});
