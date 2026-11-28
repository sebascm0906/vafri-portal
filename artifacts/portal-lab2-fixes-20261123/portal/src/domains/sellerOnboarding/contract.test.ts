import {describe,expect,it} from 'vitest';
import {draftErrors,parseApplications} from './contract';
const scope={identityId:'30',accessId:'seller:all',companyId:'1'};
describe('Alta de cliente contract',()=>{
 it('checks the same limits Odoo enforces',()=>{
  expect(draftErrors({businessName:'R',contactName:'Ana',phone:'abcdefgh',address:'Calle 1',routeNotes:'ok'})).toEqual({businessName:'Escribe al menos 2 caracteres.',phone:'Sólo números, espacios, +, ( ) y guiones.'});
  expect(draftErrors({businessName:'Refaccionaria',contactName:'Ana',phone:'443 123 4567',address:'Calle 1, Morelia',routeNotes:'Lunes'})).toEqual({});
 });
 it('rejects a list for another person or company',()=>{
  const item={id:'a',state:'returned',revision:2,receivedAt:'2026-11-30T10:00:00Z',reason:'Falta dirección',payload:{businessName:'R',contactName:'A',phone:'1234567',address:'Calle',routeNotes:'x'}};
  expect(parseApplications({identityId:'30',companyId:'1',items:[item]},scope)[0]).toMatchObject({state:'returned',reason:'Falta dirección'});
  expect(()=>parseApplications({identityId:'31',companyId:'1',items:[]},scope)).toThrow();
  expect(()=>parseApplications({identityId:'30',companyId:'3',items:[]},scope)).toThrow();
 });
});
