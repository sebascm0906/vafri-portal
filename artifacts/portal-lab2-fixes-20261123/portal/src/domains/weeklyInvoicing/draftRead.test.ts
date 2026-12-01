import {expect,it,vi,afterEach} from 'vitest';
import fixture from './__fixtures__/draft-read-specimen.json';
import {parseDraft,readDraftPdf} from './draftRead';
const scope=fixture.scope;
vi.mock('@/auth/portal-api',()=>({PortalApi:class{async restore(){return {identityId:'1',activeAccess:{id:'grant:1',companyId:'1'}};}}}));
afterEach(()=>vi.unstubAllGlobals());
it('preserva los importes y distingue descuento desconocido de cero',()=>{expect(parseDraft(fixture,scope,100)).toEqual(fixture.invoice);});
it.each(['scope','id','state','decimal','evidence'])('rechaza contrato ajeno o inválido: %s',kind=>{
 const f=structuredClone(fixture);
 if(kind==='scope')f.scope.companyId='2';if(kind==='id')f.invoice.id=101;if(kind==='state')f.invoice.state='posted';
 if(kind==='decimal')f.invoice.totals.tax='NaN';if(kind==='evidence')f.invoice.sellerDiscount={kind:'uniform',percent:null};
 expect(()=>parseDraft(f,scope,100)).toThrow();
});
it('acepta secciones sin inventar importes',()=>{const f=structuredClone(fixture);f.invoice.lines=[];const row={id:'s',displayType:'section',name:'Sección',sku:'',quantity:null,uom:null,unitPrice:null,discountPercent:null,subtotal:null,total:null,taxLabels:[]};expect(parseDraft({...f,invoice:{...f.invoice,lines:[row]}},scope,100).lines[0].quantity).toBeNull();});
it('PDF sólo GET privado, alcance explícito y MIME validado',async()=>{
 const fetcher=vi.fn(async()=>new Response('%PDF-synthetic',{headers:{'Content-Type':'application/pdf','Content-Disposition':'inline; filename=borrador-REF-7.pdf'}}));vi.stubGlobal('fetch',fetcher);
 const pdf=await readDraftPdf(scope,100,new AbortController().signal);expect(pdf.blob.size).toBeGreaterThan(0);expect(pdf.filename).toBe('borrador-REF-7.pdf');
 expect(fetcher).toHaveBeenCalledWith('/billing-inventory/drafts/100/pdf',expect.objectContaining({method:'GET',cache:'no-store',headers:expect.objectContaining({'X-Vafri-Company':'1'})}));
});
it('no acepta HTML como PDF ni descarga tras abortar',async()=>{
 vi.stubGlobal('fetch',vi.fn(async()=>new Response('login',{headers:{'Content-Type':'text/html'}})));
 await expect(readDraftPdf(scope,100,new AbortController().signal)).rejects.toThrow();
 const controller=new AbortController();controller.abort();await expect(readDraftPdf(scope,100,controller.signal)).rejects.toThrow();
});
it('rechaza bytes que no son PDF aunque el MIME lo afirme',async()=>{
 vi.stubGlobal('fetch',vi.fn(async()=>new Response('not a PDF',{headers:{'Content-Type':'application/pdf'}})));
 await expect(readDraftPdf(scope,100,new AbortController().signal)).rejects.toThrow();
});
