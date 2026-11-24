import {afterEach,expect,it,vi} from 'vitest';
import {AttentionApi} from './real-api';
const session={employeeId:'qa',employeeNumber:'QA',deviceId:'qa-device',name:'QA',companyId:'1',role:'attention' as const,expiresAt:'2099-01-01T00:00:00Z',csrfToken:'synthetic'};
afterEach(()=>vi.unstubAllGlobals());
it('uses only the existing GET and session checks, preserving distinct IDs',async()=>{
 const contacts=[{id:'partner:41',name:'QA Homónimo',address:'QA Uno'},{id:'partner:42',name:'QA Homónimo',address:'QA Dos'}];
 const fetcher=vi.fn(async(url:string)=>({ok:true,status:200,json:async()=>url.includes('contact-candidates')?{schemaVersion:1,contacts}:session}));vi.stubGlobal('fetch',fetcher);
 const api=new AttentionApi();api.session=session;expect((await api.contacts('QA')).contacts).toEqual(contacts);
 expect(fetcher.mock.calls.map(call=>call[0])).toEqual(['/attention/session','/attention/contact-candidates?q=QA','/attention/session']);
 for(const call of vi.mocked(fetch).mock.calls)expect(call[1]?.method).toBe('GET');
});
it('rejects company changes during search',async()=>{
 let reads=0;vi.stubGlobal('fetch',vi.fn(async(url:string)=>({ok:true,status:200,json:async()=>url.includes('contact-candidates')?{contacts:[]}:{...session,companyId:++reads===1?'1':'2'}})));
 const api=new AttentionApi();api.session=session;await expect(api.contacts('QA')).rejects.toMatchObject({code:'session_changed',status:401});expect(api.session).toBeNull();
});
it.each(['Q','Q'.repeat(101)])('rejects out-of-contract query length without transport',async query=>{
 const fetcher=vi.fn();vi.stubGlobal('fetch',fetcher);const api=new AttentionApi();api.session=session;await expect(api.contacts(query)).rejects.toMatchObject({code:'invalid_search'});expect(fetcher).not.toHaveBeenCalled();
});
