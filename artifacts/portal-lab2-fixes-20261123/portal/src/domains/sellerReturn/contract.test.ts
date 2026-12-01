import {describe,expect,it} from 'vitest';
import {parseReturn,totalPieces,BLOCKER,ERROR} from './contract';

const ok={journeyId:'j1',state:'active',revision:0,lines:[{productId:'p1',name:'Clutch',quantity:3},{productId:'p2',name:'Pasta',quantity:2}],blocker:null};

describe('seller return contract',()=>{
 it('parses Odoo status and totals pieces',()=>{const s=parseReturn(ok);expect(s.state).toBe('active');expect(totalPieces(s)).toBe(5);});
 it('keeps the blocker code',()=>{expect(parseReturn({...ok,blocker:'pending_supply'}).blocker).toBe('pending_supply');expect(BLOCKER.pending_supply).toMatch(/solicitud/);});
 it('rejects unknown shapes',()=>{
  expect(()=>parseReturn({...ok,state:'other'})).toThrow();
  expect(()=>parseReturn({...ok,lines:[{productId:'p',name:'x',quantity:1.5}]})).toThrow();
  expect(()=>parseReturn(null)).toThrow();
 });
 it('explains unsent app operations',()=>{expect(ERROR.journal_mismatch).toMatch(/app/);});
});
