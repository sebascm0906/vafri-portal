// @vitest-environment jsdom
import {readFileSync} from 'node:fs';
import {join} from 'node:path';
import {describe,expect,it} from 'vitest';
import {readFirstSheet,sheetToList,SheetError} from './xlsx';
import {parseList} from './quickCapture';

const fixture=()=>{const b=readFileSync(join(__dirname,'fixture-nestor.xlsx'));return b.buffer.slice(b.byteOffset,b.byteOffset+b.byteLength) as ArrayBuffer;};

describe('Excel upload (owner 2026-12-11)',()=>{
 it('reads the first sheet by workbook order, with shared, inline and number cells',async()=>{
  const rows=await readFirstSheet(fixture());
  expect(rows).toEqual([['','Clave','Marca','Precio','Cantidad'],['','R1478F','FORTRO','1.36','100'],['','00139','FORTRO','423','1'],['','1212','FORTRO','','2']]);
 });
 it('picks clave, marca and cantidad by header and ignores the price column',async()=>{
  const list=sheetToList(await readFirstSheet(fixture()));
  expect(list).toBe('R1478F\tFORTRO\t100\n00139\tFORTRO\t1\n1212\tFORTRO\t2');
  expect(parseList(list).map(l=>[l.clave,l.hint,l.quantity,l.error])).toEqual([['R1478F','FORTRO',100,undefined],['00139','FORTRO',1,undefined],['1212','FORTRO',2,undefined]]);
 });
 it('without a header, columns go by position and the paste rules report extra columns',()=>{
  expect(sheetToList([['736V','','20'],['750P','TL','12']])).toBe('736V\t20\n750P\tTL\t12');
  expect(sheetToList([['CLAVE X','PIEZAS'],['736V','20']])).toBe('736V\t20');
  expect(parseList(sheetToList([['8013595','8013EP VFR','10.98','3']]))[0].error).toContain('4 columnas');
 });
 it('old .xls and non-Excel files get a reason, not a crash',async()=>{
  const xls=new Uint8Array([0xd0,0xcf,0x11,0xe0,0,0,0,0]).buffer;
  await expect(readFirstSheet(xls)).rejects.toThrow(SheetError);
  await expect(readFirstSheet(xls)).rejects.toThrow(/Guardar como/);
  await expect(readFirstSheet(new TextEncoder().encode('736V,20').buffer as ArrayBuffer)).rejects.toThrow(/no es un Excel/);
 });
});
