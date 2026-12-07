import {describe,expect,it} from 'vitest';
import {describeQuantityDetail,isWholePieces,piecesProblem,unitLabel} from './pieces';
import {defaultQuantity} from '@/domains/supplyReservations/preparation';
import {lineProblem,type PrepLine} from '@/domains/supplyReservations/preparation';
import {validateCount} from '@/domains/physicalWarehouses/adjustment';
import {validateQuantities} from '@/domains/supply/client';
// Owner 2026-12-04: «Sí, exige piezas enteras en todos».
describe('whole pieces',()=>{
 it('accepts whole pieces only',()=>{
  expect(isWholePieces('12')).toBe(true);expect(isWholePieces('12.0')).toBe(true);expect(isWholePieces('0',0)).toBe(true);
  expect(isWholePieces('2.5')).toBe(false);expect(isWholePieces('0')).toBe(false);expect(isWholePieces('')).toBe(false);
  expect(piecesProblem('9.99')).toBe('La cantidad 9.99 trae decimales; usa piezas enteras.');expect(piecesProblem('3')).toBeNull();
 });
 it('says what Odoo rejected',()=>{
  expect(describeQuantityDetail({reason:'quantity_not_whole',quantity:2.5,min:0,productId:5,productCode:'VAFRI-1',productName:'736V'})).toBe('VAFRI-1 (736V): la cantidad 2.5 trae decimales; deben ser piezas enteras.');
  expect(describeQuantityDetail({reason:'quantity_invalid',quantity:-3,min:1,productId:5})).toBe('El producto 5: la cantidad -3 no es válida; deben ser al menos 1 pieza.');
 });
 it('every form refuses a half piece before sending',()=>{
  const line:PrepLine={productId:1,productName:'736V',productCode:'C1',uom:'Units',rounding:0.01,requested:3,saved:3,available:10,input:'2.5',reasonKind:'Merma',reasonText:'',ready:false,added:false};
  expect(lineProblem(line)).toBe('Usa piezas enteras (pzas): 2.5 trae decimales.');
  expect(lineProblem({...line,input:'2'})).toBeNull();
  expect(validateCount('2.5',0,0.01,'Conteo')).toBe(false);expect(validateCount('2',0,0.01,'Conteo')).toBe(true);
  const product={id:1,name:'736V',code:'C1',uom:'Units',rounding:0.01,companyId:1};
  expect(()=>validateQuantities([{productId:1,quantity:2.5}],[product])).toThrow();
  expect(()=>validateQuantities([{productId:1,quantity:2}],[product])).not.toThrow();
 });
});

describe('unitLabel (almacén Morelia 07/12: «pzas», no «Units»)',()=>{
 it('shows pieces as pzas and keeps other units',()=>{
  for(const u of ['Units','Unidades','Unit','unidad','Pieza','pzas','',null,undefined])expect(unitLabel(u)).toBe('pzas');
  expect(unitLabel('Juego')).toBe('Juego');
  expect(unitLabel('kg')).toBe('kg');
 });
 it('starts Surtir at whole pieces when Disponible has a fraction',()=>{
  expect(defaultQuantity({requested:12,available:10.98,rounding:0.01})).toBe(10);
  expect(defaultQuantity({requested:5,available:10.98,rounding:0.01})).toBe(5);
 });
});
