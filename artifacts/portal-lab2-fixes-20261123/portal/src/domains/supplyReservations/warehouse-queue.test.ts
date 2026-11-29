import {expect,it,vi} from 'vitest';
import {reservationRequest} from './client';
import {requestFixture,warehouseScope} from './fixtures';
import {readWarehouseQueue,type WarehouseQueue,type WarehouseScope} from './warehouse-queue';

vi.mock('./client',()=>({reservationRequest:vi.fn()}));

it('keeps each physical warehouse and company scope separate, including descending history cursors',async()=>{
 const first=warehouseScope as WarehouseScope;
 const second={...first,companyId:3};
 const queue:WarehouseQueue={warehouseId:111,name:'Bodega 1',scopes:[first,second]};
 const reads=vi.mocked(reservationRequest).mockImplementation(async(scope,path)=>{
  if(scope.role!=='warehouse')throw new Error('Expected a warehouse scope');
  const after=new URLSearchParams(path.split('?')[1]).get('after');
  const companyId=scope.companyId;
  const header={identityId:scope.identityId,portalAccessId:scope.accessId,companyId};
  const fraction=(physicalWarehouseId:number,linkId:number,productId:number)=>{
   const line={...requestFixture.originalLines[0],companyId,productId,linkId};
   return {...requestFixture.fractions[0],physicalWarehouseId,companyId,linkId,
    originalLines:[line],draftLines:[{...line,reason:''}]};
  };
  const allowed=companyId===1?fraction(111,91,81):fraction(111,94,84);
  const other=fraction(112,95,85);
  const fractions=companyId===1?[allowed,other]:[allowed];
  const request={...requestFixture,scope:header,fractions,originalLines:fractions.flatMap(f=>f.originalLines)};
  return {...header,version:2,contractVersion:'2.0.0',scope:header,items:[request],
   nextCursor:companyId===1?(after==='0'?50:after==='50'?20:null):null};
 });
 const query='warehouse/requests?stage=history&limit=30&q=SOL-00006';
 const page=await readWarehouseQueue(queue,'history',query);
 expect(page.items.map(r=>r.fractions.map(f=>[f.companyId,f.physicalWarehouseId]))).toEqual([[[1,111]],[[3,111]]]);
 expect(page.items.flatMap(r=>r.originalLines.map(l=>l.productId))).toEqual([81,84]);
 expect(page.nextCursor).toEqual({1:50});
 const next=await readWarehouseQueue(queue,'history',query,page.nextCursor!);
 expect(next.nextCursor).toEqual({1:20});
 expect(reads).toHaveBeenCalledTimes(3);
 expect(reads).toHaveBeenLastCalledWith(first,query+'&after=50',undefined,undefined);
});
