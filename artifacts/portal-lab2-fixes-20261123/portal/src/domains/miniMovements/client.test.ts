import {afterEach,expect,it,vi} from 'vitest';
import {fetchMovements} from './client';
import {fixture,scope} from './synthetic-fixture';
afterEach(()=>vi.unstubAllGlobals());
it('only reads cookie-authenticated history and sends opaque cursor unchanged',async()=>{const fetcher=vi.fn().mockResolvedValue(new Response(JSON.stringify(fixture())));vi.stubGlobal('fetch',fetcher);await fetchMovements(scope,{routeId:'1',locationId:'2',type:'entry',from:'2026-11-01',cursor:'a+b/='});const [url,options]=fetcher.mock.calls[0];expect(url).toContain('cursor=a%2Bb%2F%3D');expect(options).toMatchObject({method:'GET',credentials:'same-origin',cache:'no-store'});expect(options.body).toBeUndefined();expect(options.headers).toBeUndefined();});
it.each([401,403,409,422,503])('exposes HTTP %s without fallback',async status=>{const fetcher=vi.fn().mockResolvedValue(new Response('{"code":"cursor_stale"}',{status}));vi.stubGlobal('fetch',fetcher);await expect(fetchMovements(scope,{})).rejects.toMatchObject({status});expect(fetcher).toHaveBeenCalledTimes(1);});
