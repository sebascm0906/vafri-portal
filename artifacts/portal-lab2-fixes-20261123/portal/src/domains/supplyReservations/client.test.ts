import {afterEach,expect,it,vi} from 'vitest';
import {ReservationAccessError,type ReservationScope} from './contract';
import {reservationRequest} from './client';
const seller:ReservationScope={role:'seller',identityId:41,assignmentId:51,accessId:'supply:51',companyIds:[1],expiresAt:Date.now()+60000,csrfToken:'test-csrf'};
const warehouse:ReservationScope={role:'warehouse',identityId:42,companyId:1,accessId:'wh:1',expiresAt:Date.now()+60000,csrfToken:'test-csrf'};
afterEach(()=>vi.unstubAllGlobals());
it('scopes GET with cookie capability and no native token',async()=>{
 const fetch=vi.fn().mockResolvedValue({ok:true,status:200,json:async()=>({})});vi.stubGlobal('fetch',fetch);
 await reservationRequest(seller,'products?after=0&limit=50');
 expect(fetch).toHaveBeenCalledWith('/supply/v2/products?after=0&limit=50',expect.objectContaining({credentials:'same-origin',cache:'no-store',method:'GET',headers:{'X-Vafri-Capability':'supply-reservations/2','X-Vafri-Identity':'41','X-Vafri-Assignment':'51'}}));
});
it('sends exact warehouse body with CSRF and choice',async()=>{
 const fetch=vi.fn().mockResolvedValue({ok:true,status:200,json:async()=>({})});vi.stubGlobal('fetch',fetch);
 const body={operationId:'11111111-1111-4111-8111-111111111111',requestId:'22222222-2222-4222-8222-222222222222',assignmentId:51,linkId:91,revision:0};
 await reservationRequest(warehouse,'warehouse/confirm',body);
 expect(fetch).toHaveBeenCalledWith('/supply/v2/warehouse/confirm',expect.objectContaining({body:JSON.stringify(body),headers:expect.objectContaining({'X-Vafri-CSRF':'test-csrf','X-Vafri-Company':'1','X-Vafri-Access':'wh:1'})}));
});
it.each([401,403])('denies authority on %s',async status=>{
 vi.stubGlobal('fetch',vi.fn().mockResolvedValue({status,ok:false,json:async()=>({code:'forbidden'})}));
 await expect(reservationRequest(seller,'requests')).rejects.toBeInstanceOf(ReservationAccessError);
});
it('refuses expired scope before network',async()=>{
 const fetch=vi.fn();vi.stubGlobal('fetch',fetch);
 await expect(reservationRequest({...seller,expiresAt:0},'requests')).rejects.toBeInstanceOf(ReservationAccessError);expect(fetch).not.toHaveBeenCalled();
});
it.each(['https://example.com','../requests','warehouse/confirm'])('refuses seller path %s',async path=>{
 const fetch=vi.fn();vi.stubGlobal('fetch',fetch);await expect(reservationRequest(seller,path)).rejects.toThrow();expect(fetch).not.toHaveBeenCalled();
});
it('distinguishes definitive rejection from uncertain failures',async()=>{
 vi.stubGlobal('fetch',vi.fn().mockResolvedValue({status:409,ok:false,json:async()=>({code:'stock_insufficient'})}));
 await expect(reservationRequest(seller,'requests',{})).rejects.toMatchObject({code:'stock_insufficient',uncertain:false});
 vi.stubGlobal('fetch',vi.fn().mockResolvedValue({status:503,ok:false,json:async()=>({code:'service_unavailable'})}));
 await expect(reservationRequest(seller,'requests',{})).rejects.toMatchObject({uncertain:true});
});
it('aborts a stalled request without claiming rejection',async()=>{
 vi.useFakeTimers();vi.stubGlobal('fetch',vi.fn((_url,options)=>new Promise((_resolve,reject)=>options.signal?.addEventListener('abort',()=>reject(Error('abort'))))));
 const pending=reservationRequest(seller,'requests',{});const result=expect(pending).rejects.toMatchObject({uncertain:true});await vi.advanceTimersByTimeAsync(20001);await result;vi.useRealTimers();
});
