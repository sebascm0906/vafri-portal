import {it,expect,vi,afterEach} from 'vitest';
import {request,SupplyAccessError} from './client';
import {preparationSession as session} from './preparation-test-data';
afterEach(()=>vi.unstubAllGlobals());
it('scopes GET reads without posting CSRF, company or RIF',async()=>{vi.stubGlobal('fetch',vi.fn().mockResolvedValue({ok:true,json:async()=>({})}));await request(session,'preparation-status?after=0&limit=50');expect(fetch).toHaveBeenCalledWith('/supply/preparation-status?after=0&limit=50',expect.objectContaining({method:'GET',credentials:'same-origin',cache:'no-store',headers:{'Content-Type':'application/json','X-Vafri-Identity':'5','X-Vafri-Assignment':'7'}}));});
it.each([401,403])('preserves access rejection %i',async status=>{vi.stubGlobal('fetch',vi.fn().mockResolvedValue({ok:false,status}));await expect(request(session,'workspace')).rejects.toBeInstanceOf(SupplyAccessError);});
it('distinguishes unavailable tracking from service failure',async()=>{vi.stubGlobal('fetch',vi.fn().mockResolvedValue({ok:false,status:404}));await expect(request(session,'preparation-status?after=0&limit=50')).rejects.toThrow('tracking_unavailable');await expect(request(session,'requests')).rejects.toThrow('service');});
it('retains historical receipt unit IDs and rejects malformed ones',async()=>{
 const {parseReceipt}=await import('./client');const receipt={version:1,identityId:5,assignmentId:7,requestId:'00000000-0000-4000-8000-000000000001',state:'sent',executable:false,createdAt:'2026-11-12',lines:[{productId:9,quantity:2,companyId:1,uomId:4}]};expect(parseReceipt(receipt,session).lines[0].uomId).toBe(4);expect(()=>parseReceipt({...receipt,lines:[{...receipt.lines[0],uomId:'wrong'}]},session)).toThrow();
});
