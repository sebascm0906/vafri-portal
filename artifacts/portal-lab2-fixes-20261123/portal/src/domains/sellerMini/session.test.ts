import {describe,it,expect} from 'vitest';
import {sellerMiniScope} from './session';
import {sellerSession} from './fixtures';
describe('seller mini scope',()=>{
 it('binds the current seller assignment and authorized companies',()=>{const s=sellerSession();expect(sellerMiniScope(s)).toMatchObject({identityId:'5',assignmentId:7,accessId:'supply:7',companyIds:['1','2']});});
 it.each(['expired','invalid expiry','unavailable','no access','distributor','mismatched assignment','duplicate companies'])('rejects %s',kind=>{
  const s=sellerSession();
  if(kind==='expired')s.expiresAt='2000-01-01T00:00:00Z';
  if(kind==='invalid expiry')s.expiresAt='bad';
  if(kind==='unavailable')s.activeAccess!.available=false;
  if(kind==='no access')s.activeAccess=null;
  if(kind==='distributor')s.identityKind='distributor';
  if(kind==='mismatched assignment')s.activeAccess!.id='supply:8';
  if(kind==='duplicate companies'&&s.activeAccess?.role==='supply')s.activeAccess.companyIds=['1','1'];
  expect(()=>sellerMiniScope(s)).toThrow();
 });
 it('captures scope independently from mutable session objects',()=>{const s=sellerSession();const scope=sellerMiniScope(s);if(s.activeAccess?.role==='supply')s.activeAccess.companyIds.push('3');expect(scope.companyIds).toEqual(['1','2']);});
});
