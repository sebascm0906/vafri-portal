import {describe,it,expect,vi} from 'vitest';
import {ImportClient,validFile,canUseImports} from './client';
const scope={identityId:'7',accessId:'accounting:all',companyId:'3',role:'accounting'};
const response=(body:unknown,status=200)=>new Response(JSON.stringify(body),{status});
describe('Pedimentos scoped client',()=>{
 it('sends explicit company and csrf, retries exact command identity after lost response',async()=>{
  const fetcher=vi.fn().mockRejectedValueOnce(new TypeError('offline')).mockResolvedValue(response({scope,case:{id:'1'}}));
  const client=new ImportClient(scope,'csrf',fetcher);
  await expect(client.command('create_case',{name:'Prueba',partnerId:'9'},0)).rejects.toThrow();
  await client.retry();
  expect(fetcher.mock.calls[0][1].body).toBe(fetcher.mock.calls[1][1].body);
  expect(fetcher.mock.calls[1][1].headers['X-Vafri-Company']).toBe('3');
  expect(fetcher.mock.calls[1][1].headers['X-Vafri-CSRF']).toBe('csrf');
  expect(client.pending).toBeNull();
 });
 it('refuses new mutations while outcome is uncertain',async()=>{
  const client=new ImportClient(scope,'csrf',vi.fn().mockRejectedValue(new TypeError('offline')));
  await expect(client.command('create_case',{},0)).rejects.toThrow();
  await expect(client.command('create_case',{name:'other'},0)).rejects.toThrow('pendiente');
 });
 it('conflict clears retry but requires deliberate fresh revision',async()=>{
  const client=new ImportClient(scope,'csrf',vi.fn().mockResolvedValue(response({code:'revision_conflict'},409)));
  await expect(client.command('reconcile',{},4)).rejects.toMatchObject({status:409});
  expect(client.pending).toBeNull();
 });
 it('rejects a response from another employee, company or access',async()=>{
  for(const change of [{identityId:'8'},{companyId:'2'},{accessId:'management:all'}]){
   const client=new ImportClient(scope,'csrf',vi.fn().mockResolvedValue(response({scope:{...scope,...change}})));
   await expect(client.workspace()).rejects.toMatchObject({code:'scope_mismatch'});
  }
 });
 it('rejects unsafe document URLs by building local scoped download only',async()=>{
  const fetcher=vi.fn().mockResolvedValue(new Response('pdf'));
  await new ImportClient(scope,'csrf',fetcher).document('12');
  expect(fetcher.mock.calls[0][0]).toBe('/portal/imports/documents/12?companyId=3');
 });
 it('limits upload size and PDF/XLSX extension',()=>{
  expect(validFile(new File(['a'],'evidence.exe'))).toBe(false);
  expect(validFile(new File(['a'],'evidence.pdf'))).toBe(true);
  expect(validFile({name:'a.xlsx',size:5242881} as File)).toBe(false);
 });
 it('only admits available employee management/submanagement/accounting',()=>{
  expect(canUseImports({identityKind:'employee',activeAccess:{role:'accounting',available:true}})).toBe(true);
  expect(canUseImports({identityKind:'employee',activeAccess:{role:'attention',available:true}})).toBe(false);
  expect(canUseImports({identityKind:'employee',activeAccess:{role:'management',available:false}})).toBe(false);
 });
});
