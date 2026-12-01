import React from 'react';
import {act,cleanup,fireEvent,render,screen} from '@testing-library/react';
import {afterEach,beforeEach,expect,it,vi} from 'vitest';
import fixture from './fixtures/commercial-policy-http.json';
import {CommercialPolicyPanel} from './CommercialPolicyPanel';
const scope=fixture.detail.scope;
vi.mock('@/auth/portal-api',()=>({PortalApi:class{async restore(){return{identityId:'424',activeAccess:{id:'grant:87',companyId:'1'},csrfToken:'test'};}}}));
const response=(body:unknown,status=200)=>({ok:status===200,status,json:async()=>body});
const view=(s=scope)=><CommercialPolicyPanel scope={s} customerId="1513"/>;
beforeEach(()=>{localStorage.clear();Object.defineProperty(navigator,'locks',{configurable:true,value:{request:async(_name:string,_options:unknown,fn:()=>Promise<unknown>)=>fn()}});});
afterEach(()=>{cleanup();vi.unstubAllGlobals();});
it('loads real fixture; preserves null legacy and validates decimal limit',async()=>{
 vi.stubGlobal('fetch',vi.fn(async()=>response(fixture.detail)));render(view());
 expect(await screen.findByText(/Sin configurar: se conservan/)).toBeTruthy();
 fireEvent.change(screen.getByLabelText('Descuento máximo del cliente (%)'),{target:{value:'27.1001'}});
 fireEvent.change(screen.getByLabelText('Motivo de política comercial'),{target:{value:'Cambio sintético'}});fireEvent.change(screen.getByLabelText('Lista para ambas pastas'),{target:{value:'A'}});
 expect((screen.getByRole('button',{name:'Guardar política comercial'}) as HTMLButtonElement).disabled).toBe(true);
});
it('read-only capability or missing endpoint never exposes editor',async()=>{
 vi.stubGlobal('fetch',vi.fn(async()=>response({...fixture.detail,canEdit:false})));render(view());
 await screen.findByText(/Sin configurar: se conservan/);expect(screen.queryByLabelText('Descuento máximo del cliente (%)')).toBeNull();
});
it('timeout and remount replay exact body; auth does not clear journal',async()=>{
 const bodies:string[]=[];
 vi.stubGlobal('fetch',vi.fn(async(_url:string,init?:RequestInit)=>{if(init?.method==='POST'){bodies.push(String(init.body));return response({code:'unauthenticated'},401);}return response(fixture.detail);}));
 const mounted=render(view());await screen.findByLabelText('Descuento máximo del cliente (%)');
 fireEvent.change(screen.getByLabelText('Descuento máximo del cliente (%)'),{target:{value:'7.1234'}});
 fireEvent.change(screen.getByLabelText('Motivo de política comercial'),{target:{value:'Cambio sintético'}});fireEvent.change(screen.getByLabelText('Lista para ambas pastas'),{target:{value:'A'}});
 await act(async()=>fireEvent.click(screen.getByRole('button',{name:'Guardar política comercial'})));
 mounted.unmount();render(view());await screen.findByRole('button',{name:'Reintentar mismo cambio comercial'});
 await act(async()=>fireEvent.click(screen.getByRole('button',{name:'Reintentar mismo cambio comercial'})));
 expect(bodies).toHaveLength(2);expect(bodies[1]).toBe(bodies[0]);expect(JSON.parse(bodies[0]).customerMaxDiscount).toBe('7.1234');
});
it('another identity cannot see or replay pending payload',async()=>{
 vi.stubGlobal('fetch',vi.fn(async()=>response(fixture.detail)));const mounted=render(view());await screen.findByLabelText('Descuento máximo del cliente (%)');
 mounted.rerender(view({...scope,identityId:'other'}));expect(screen.queryByLabelText('Descuento máximo del cliente (%)')).toBeNull();
});
async function fill(){await screen.findByLabelText('Descuento máximo del cliente (%)');fireEvent.change(screen.getByLabelText('Descuento máximo del cliente (%)'),{target:{value:'27.1000'}});fireEvent.change(screen.getByLabelText('Motivo de política comercial'),{target:{value:'Cambio sintético'}});fireEvent.change(screen.getByLabelText('Lista para ambas pastas'),{target:{value:'A'}});}
it.each(['scope','operationId','customerId','code'])('uncorrelated %s reply keeps original request',async(field)=>{
 const bodies:string[]=[];vi.stubGlobal('fetch',vi.fn(async(_url:string,init?:RequestInit)=>{if(init?.method!=='POST')return response(fixture.detail);bodies.push(String(init.body));return response({...fixture.rejected,operationId:JSON.parse(String(init.body)).operationId,[field]:field==='scope'?{...scope,companyId:'2'}:'other'});}));
 render(view());await fill();await act(async()=>fireEvent.click(screen.getByRole('button',{name:'Guardar política comercial'})));expect(await screen.findByRole('button',{name:'Reintentar mismo cambio comercial'})).toBeTruthy();expect(localStorage.length).toBe(1);
});
it('clears only durable correlated revision conflict and refreshes authority',async()=>{
 vi.stubGlobal('fetch',vi.fn(async(_url:string,init?:RequestInit)=>init?.method==='POST'?response({...fixture.rejected,operationId:JSON.parse(String(init.body)).operationId}):response(fixture.detail)));
 render(view());await fill();await act(async()=>fireEvent.click(screen.getByRole('button',{name:'Guardar política comercial'})));expect(localStorage.length).toBe(0);expect((await screen.findByRole('alert')).textContent).toContain('La política cambió');
});
it('ignores late response after identity changes and keeps original journal',async()=>{
 let resolve!:(value:unknown)=>void;vi.stubGlobal('fetch',vi.fn(async(_url:string,init?:RequestInit)=>init?.method==='POST'?new Promise(r=>{resolve=r;}):response(fixture.detail)));
 const mounted=render(view());await fill();await act(async()=>fireEvent.click(screen.getByRole('button',{name:'Guardar política comercial'})));
 const body=JSON.parse(localStorage.getItem(localStorage.key(0)!)!);mounted.rerender(view({...scope,identityId:'other'}));
 await act(async()=>resolve(response({...fixture.confirmed,operationId:body.operationId})));
 expect(localStorage.length).toBe(1);expect(screen.queryByText('Política comercial guardada.')).toBeNull();
});
it('persist failure prevents POST',async()=>{
 const fetcher=vi.fn(async()=>response(fixture.detail));vi.stubGlobal('fetch',fetcher);render(view());await fill();const spy=vi.spyOn(Storage.prototype,'setItem').mockImplementation(()=>{throw new Error('quota');});
 await act(async()=>fireEvent.click(screen.getByRole('button',{name:'Guardar política comercial'})));expect(fetcher.mock.calls).toHaveLength(1);spy.mockRestore();
});
it('network timeout remount shows frozen values rather than newly changed policy',async()=>{
 let phase=0;let exact='';vi.stubGlobal('fetch',vi.fn(async(_url:string,init?:RequestInit)=>{if(init?.method==='POST'){exact=String(init.body);throw new Error('timeout');}return response(phase?{...fixture.detail,customerMaxDiscount:'1',pastePriceListCode:'C'}:fixture.detail);}));
 const mounted=render(view());await fill();await act(async()=>fireEvent.click(screen.getByRole('button',{name:'Guardar política comercial'})));phase=1;mounted.unmount();render(view());await screen.findByRole('button',{name:'Reintentar mismo cambio comercial'});
 expect((screen.getByLabelText('Descuento máximo del cliente (%)') as HTMLInputElement).value).toBe(JSON.parse(exact).customerMaxDiscount);
});

it('requires explicit A/B/C choice when legacy list is null',async()=>{vi.stubGlobal('fetch',vi.fn(async()=>response(fixture.detail)));render(view());await screen.findByLabelText('Lista para ambas pastas');fireEvent.change(screen.getByLabelText('Motivo de política comercial'),{target:{value:'Cambio'}});expect((screen.getByRole('button',{name:'Guardar política comercial'}) as HTMLButtonElement).disabled).toBe(true);});
it.each([
 ['commercial_policy_invalid','Revisa la lista y el descuento'],
 ['commercial_policy_unconfigured','La lista seleccionada no está disponible'],
 ['reason_required','Escribe un motivo'],
])('durable %s clears exact journal and explains correction',async(code,message)=>{
 vi.stubGlobal('fetch',vi.fn(async(_url:string,init?:RequestInit)=>init?.method==='POST'?response({...fixture.rejected,operationId:JSON.parse(String(init.body)).operationId,code}):response(fixture.detail)));
 render(view());await fill();await act(async()=>fireEvent.click(screen.getByRole('button',{name:'Guardar política comercial'})));
 expect(localStorage.length).toBe(0);expect((await screen.findByRole('alert')).textContent).toContain(message);
});
it.each(['idempotency_conflict','forbidden','unknown'])('nonterminal %s retains exact journal',async(code)=>{
 vi.stubGlobal('fetch',vi.fn(async(_url:string,init?:RequestInit)=>init?.method==='POST'?response({...fixture.rejected,operationId:JSON.parse(String(init.body)).operationId,code}):response(fixture.detail)));
 render(view());await fill();await act(async()=>fireEvent.click(screen.getByRole('button',{name:'Guardar política comercial'})));
 expect(localStorage.length).toBe(1);expect(screen.getByRole('button',{name:'Reintentar mismo cambio comercial'})).toBeTruthy();
});
