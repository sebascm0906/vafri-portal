import {afterEach,expect,it,vi} from 'vitest';
import {PortalApi,PortalError,SESSION_TIMEOUT_MS} from './portal-api';

afterEach(()=>{vi.useRealTimers();vi.unstubAllGlobals();});

it('production 08/12: a session check Odoo never answers ends with «timeout» instead of waiting forever',async()=>{
 vi.useFakeTimers();
 vi.stubGlobal('fetch',vi.fn((_url:string,init:RequestInit)=>new Promise((_resolve,reject)=>{
  init.signal?.addEventListener('abort',()=>reject(new DOMException('aborted','AbortError')));
 })));
 const pending=new PortalApi().restore();
 const outcome=expect(pending).rejects.toMatchObject({code:'timeout'});
 await vi.advanceTimersByTimeAsync(SESSION_TIMEOUT_MS);
 await outcome;
 await expect(pending).rejects.toBeInstanceOf(PortalError);
});

it('a network failure that is not the timeout keeps its own error',async()=>{
 vi.stubGlobal('fetch',vi.fn(async()=>{throw new TypeError('offline');}));
 await expect(new PortalApi().restore()).rejects.toBeInstanceOf(TypeError);
});
