import {it,expect} from 'vitest';
import {parseSellerMini} from './contract';
import {sellerMiniScope} from './session';
import {sellerSession,inventoryFixture} from './fixtures';
const scope=()=>sellerMiniScope(sellerSession());
it('retains owner, UoM and three separate quantities without summing',()=>{expect(parseSellerMini(inventoryFixture(),scope(),0).rows[0]).toMatchObject({quantity:12,reserved:4,available:8,uom:'Pieza',companyId:1});});
it.each(['identity','assignment','access','company','adjust','route','companies','location','row owner','sum','duplicate','cursor','state'])('rejects invalid %s',kind=>{
 const x=inventoryFixture();
 if(kind==='identity')x.identityId=99;if(kind==='assignment')x.assignmentId=8;if(kind==='access')x.portalAccessId='supply:8';
 if(kind==='company')Object.assign(x,{companyId:1});if(kind==='adjust')x.canAdjust=true;if(kind==='route')x.route.id=0;
 if(kind==='companies')x.companies.pop();if(kind==='location')x.rows[0].linkId=99;if(kind==='row owner')x.rows[0].companyId=2;
 if(kind==='sum')x.rows[0].available=9;if(kind==='duplicate')x.rows.push({...x.rows[0]});if(kind==='cursor')Object.assign(x,{nextCursor:0});if(kind==='state')x.inventoryState='empty';
 expect(()=>parseSellerMini(x,scope(),0)).toThrow();
});
it('rejects route change during pagination',()=>expect(()=>parseSellerMini(inventoryFixture(),scope(),0,11)).toThrow());
it('distinguishes unconfigured from configured and empty',()=>{
 const x=inventoryFixture();x.rows=[];x.inventoryState='empty';expect(parseSellerMini(x,scope(),0).inventoryState).toBe('empty');
 x.links=[];x.companies.forEach(c=>c.configured=false);x.configurationStatus='pending';x.inventoryState='pending';expect(parseSellerMini(x,scope(),0).inventoryState).toBe('pending');
});
it('rejects expired authority even if response matches',()=>expect(()=>parseSellerMini(inventoryFixture(),{...scope(),expiresAt:0},0)).toThrow());
it('preserves negative quantities instead of clamping stock',()=>{const x=inventoryFixture();x.rows[0].quantity=-2;x.rows[0].reserved=0;x.rows[0].available=-2;expect(parseSellerMini(x,scope(),0).rows[0].available).toBe(-2);});
it('accepts a server cursor beyond the final visible quant after filtering',()=>{const x=inventoryFixture();Object.assign(x,{nextCursor:60});expect(parseSellerMini(x,scope(),0).nextCursor).toBe(60);});
it('allows an empty filtered page with a forward cursor',()=>{const x=inventoryFixture();x.rows=[];x.inventoryState='empty';Object.assign(x,{nextCursor:60});expect(parseSellerMini(x,scope(),0).nextCursor).toBe(60);});
it('rejects a cursor behind the last visible quant',()=>{const x=inventoryFixture();Object.assign(x,{nextCursor:29});expect(()=>parseSellerMini(x,scope(),0)).toThrow();});
