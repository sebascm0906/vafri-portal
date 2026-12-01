import {describe,expect,it} from 'vitest';
import {SettlementError,settlementErrorText} from './settlement';

describe('settlement error text',()=>{
 it('ends with the server code so a screenshot names the rule',()=>{
  expect(settlementErrorText(new SettlementError('dependency_pending',true),'deliver')).toBe('Primero registra el cobro completo de esta venta. Puedes reintentar: no se duplicará. (código: dependency_pending)');
  expect(settlementErrorText(new SettlementError('weird',false),'deliver')).toBe('No se confirmó la entrega. (código: weird)');
 });
});
