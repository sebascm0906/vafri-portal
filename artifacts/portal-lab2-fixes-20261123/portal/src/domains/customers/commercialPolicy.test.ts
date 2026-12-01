import {describe,it,expect} from 'vitest';
import {parseCommercialPolicy} from './commercialPolicy';
// Final matrix export, byte-exact (sha256 f892c9b4…3cfc16).
import finalConfig from './fixtures/commercial-policy-config-http.json';
// Proposed backend specimen; not an HTTP production response.
const scope={identityId:'1',accessId:'grant:1',companyId:'1'};
const specimen={contract:'commercial-policy/1',scope,customerId:'1',canEdit:true,pastePriceListCode:'B',customerMaxDiscount:'27.1',configured:true,revision:'a'.repeat(64)};
describe('commercial-policy/1 proposed customer contract',()=>{
 it('preserves exact server decimal and revision without deriving permissions',()=>{
  expect(parseCommercialPolicy(specimen,scope,'1')).toEqual(specimen);
  expect(parseCommercialPolicy({...specimen,canEdit:false},scope,'1').canEdit).toBe(false);
 });
 it('preserves unconfigured legacy permissions as null without granting a new maximum',()=>{
  const value={...specimen,configured:false,pastePriceListCode:null,customerMaxDiscount:null};
  expect(parseCommercialPolicy(value,scope,'1')).toEqual(value);
 });
 it.each(['identityId','accessId','companyId'])('rejects another %s',field=>{
  expect(()=>parseCommercialPolicy({...specimen,scope:{...scope,[field]:'other'}},scope,'1')).toThrow();
 });
 it('rejects another customer or protocol',()=>{
  expect(()=>parseCommercialPolicy(specimen,scope,'2')).toThrow();
  expect(()=>parseCommercialPolicy({...specimen,contract:'commercial-policy/2'},scope,'1')).toThrow();
 });
 it.each(['A','B','C',null])('accepts list %s exactly',pastePriceListCode=>{
  expect(parseCommercialPolicy({...specimen,pastePriceListCode},scope,'1').pastePriceListCode).toBe(pastePriceListCode);
 });
 it.each(['0','0.0000','7.1234','27.1000',null])('preserves decimal %s exactly',customerMaxDiscount=>{
  expect(parseCommercialPolicy({...specimen,customerMaxDiscount},scope,'1').customerMaxDiscount).toBe(customerMaxDiscount);
 });
 it.each(['27.1001','-1','1e1','7.12345','27,1','',27.1,undefined])('rejects invalid discount %s',customerMaxDiscount=>{
  expect(()=>parseCommercialPolicy({...specimen,customerMaxDiscount},scope,'1')).toThrow();
 });
 it.each([{revision:'wrong'},{revision:null},{canEdit:1},{configured:'true'},{pastePriceListCode:'D'},{scope:null}])('rejects malformed fields %j',patch=>{
  expect(()=>parseCommercialPolicy({...specimen,...patch},scope,'1')).toThrow();
 });
});

it('accepts the final matrix configuration export unchanged',()=>{const d=finalConfig.detail;expect(parseCommercialPolicy(d,d.scope,d.customerId)).toEqual(d);});
