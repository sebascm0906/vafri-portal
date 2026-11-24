import {expect,it} from 'vitest';
import {parseRequest,parseWorkspace,type ReservationScope} from './contract';
import {requestFixture,sellerScope,warehouseScope} from './fixtures';
it('separates requesting seller from viewing warehouse actor',()=>{
 const row={...requestFixture,scope:{identityId:42,companyId:1,portalAccessId:'wh:1'},canCancel:false};
 expect(parseRequest(row,warehouseScope).identityId).toBe(41);expect(()=>parseRequest(row,sellerScope)).toThrow();
});
it.each([{identityId:42},{version:1},{revision:-1},{requestId:'oops'},{state:'accepted'},{customerId:1},{canCancel:'true'}])('rejects invalid request %j',change=>expect(()=>parseRequest({...requestFixture,...change},sellerScope)).toThrow());
it('rejects duplicate products and confirmation without movement',()=>{
 expect(()=>parseRequest({...requestFixture,originalLines:[...requestFixture.originalLines,...requestFixture.originalLines]},sellerScope)).toThrow();
 expect(()=>parseRequest({...requestFixture,fractions:[{...requestFixture.fractions[0],state:'confirmed',finalLines:requestFixture.fractions[0].draftLines}]},sellerScope)).toThrow();
});
it('validates workspace authority and disabled capabilities',()=>{
 const w={version:2,contractVersion:'2.0.0',scope:requestFixture.scope,identityId:41,portalAccessId:'supply:51',assignmentId:51,routeId:61,routeName:'Ruta',enabled:true,capabilities:['supply.read','supply.reserve']};
 expect(parseWorkspace(w,sellerScope).enabled).toBe(true);expect(()=>parseWorkspace({...w,enabled:false},sellerScope)).toThrow();
 expect(()=>parseWorkspace({...w,scope:{...requestFixture.scope,identityId:42}},sellerScope)).toThrow();
});
