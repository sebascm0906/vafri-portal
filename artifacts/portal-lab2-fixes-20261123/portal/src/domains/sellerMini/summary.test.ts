import {expect,it} from 'vitest';
import {parseSummary} from './summary';
const totals={quantity:17,reserved:4,available:13};
const base={version:1,scope:'full_query',piecesComplete:true,pieceTotals:totals,unconvertedUomIds:[],byUnit:[{uomId:1,uom:'Unidades',...totals}],byBrand:[{brand:null,label:'Sin marca registrada',pieceTotals:totals,byUnit:[{uomId:1,uom:'Unidades',...totals}]}]};
it('accepts full query totals independently of current rows',()=>expect(parseSummary(base).pieceTotals?.quantity).toBe(17));
it('keeps negative values and distinct literal unbranded label',()=>{
 const t={quantity:0,reserved:2,available:-2};const v={...base,pieceTotals:t,byUnit:[{uomId:1,uom:'Unidades',...t}],byBrand:[{brand:'Sin marca registrada',label:'Sin marca registrada',pieceTotals:t,byUnit:[{uomId:1,uom:'Unidades',...t}]}]};expect(parseSummary(v).byBrand[0].brand).toBe('Sin marca registrada');
});
it('requires null piece total for mixed units',()=>{
 const v={...base,piecesComplete:false,unconvertedUomIds:[2],pieceTotals:null,byUnit:[{uomId:2,uom:'Cajas',...totals}],byBrand:[{brand:null,label:'Sin marca registrada',pieceTotals:null,byUnit:[{uomId:2,uom:'Cajas',...totals}]}]};expect(parseSummary(v).pieceTotals).toBeNull();expect(()=>parseSummary({...v,pieceTotals:totals})).toThrow();
});
it.each([{scope:'page'},{pieceTotals:{...totals,available:99}},{byUnit:[{uomId:1,uom:'U',...totals},{uomId:1,uom:'U',...totals}]}])('rejects invalid summary %j',change=>expect(()=>parseSummary({...base,...change})).toThrow());
it('parses real HTTP totals fixture with the original scoped detail',async()=>{
 const {default:fixture}=await import('./totals-http-fixture.json');const {parseSellerMini}=await import('./contract');
 const result=parseSellerMini(fixture,{identityId:String(fixture.identityId),assignmentId:fixture.assignmentId,accessId:fixture.portalAccessId,companyIds:fixture.companies.map(c=>String(c.id)),expiresAt:Date.now()+60000},0);
 expect(result.summary?.pieceTotals).toEqual(fixture.summary.pieceTotals);expect(result.rows[0].brand).toBe(fixture.rows[0].brand);
});
