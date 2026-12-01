import {it,expect} from 'vitest';
import {splitProduct} from './Slip';
it('preserva sufijo y texto entre delimitadores sin SKU explícito',()=>{
 expect(splitProduct('[X] Producto X','X')).toEqual({clave:'X',name:'Producto X'});
 expect(splitProduct('[PREMIUM] Producto')).toEqual({clave:'',name:'[PREMIUM] Producto'});
});
