import React from 'react';
import {afterEach,beforeEach,expect,it,vi} from 'vitest';
import {cleanup,fireEvent,render,screen,waitFor} from '@testing-library/react';
import {PortalScopeContext} from '@/auth/PortalGuard';
import {CompanyBillingInventory} from './CompanyBillingInventory';
import {ConfirmStamp,parseConfirmations,type Row} from './ConfirmStamp';
vi.mock('@/auth/portal-api',async o=>({...await o<object>(),parsePortalSession:(v:unknown)=>v}));
const scope={identityId:'i',accessId:'grant:1',companyId:'3'};
const row=(id:number,x:Partial<Row>={}):Row=>({id,kind:'customer',label:'Borrador',receiver:`Cliente ${id}`,origin:`S0000${id}`,amount:100,currency:'MXN',date:'2027-01-04',state:'draft',policy:null,cfdi:null,uuid:null,cfdiError:null,problems:[],...x});
const ws=(x:object={})=>({schemaVersion:1,scope,companyName:'Fricciones',issuer:{ready:true,testMode:false,problems:[]},maxConfirm:50,drafts:[row(1),row(2,{kind:'internal'}),row(3,{problems:['El receptor Cliente 3 no tiene RFC.']})],waiting:[],stamped:[],totals:{drafts:3,waiting:0,stamped:0},...x});
const res=(v:unknown,status=200)=>({ok:status<400,status,json:async()=>v});
let calls:{url:string;body:Record<string,unknown>}[],answer:(url:string,body:Record<string,unknown>)=>unknown,list:unknown;
beforeEach(()=>{calls=[];list=ws();answer=()=>res({code:'ok'});vi.stubGlobal('fetch',vi.fn(async(url:string,init?:RequestInit)=>{
 if(url==='/portal/session')return res({identityId:'i',csrfToken:'c',activeAccess:{id:'grant:1',companyId:'3'}});
 if(init?.method!=='POST')return res(list);
 const body=JSON.parse(String(init.body));calls.push({url,body});return answer(url,body);}));});
afterEach(()=>{cleanup();vi.unstubAllGlobals();});
const mount=()=>render(<ConfirmStamp scope={scope}/>);
const confirmBoth=async()=>{fireEvent.click(await screen.findByRole('button',{name:'Elegir todas las listas'}));fireEvent.click(screen.getByRole('button',{name:/Confirmar y timbrar 2 facturas · \$200\.00/}));};

it('pide revisión, confirma solo las listas y timbra una por una',async()=>{
 mount();await confirmBoth();expect(calls).toHaveLength(0);
 fireEvent.click(screen.getByRole('button',{name:'Sí, confirmar y timbrar'}));
 expect(await screen.findByText('2 facturas timbradas.')).toBeTruthy();
 expect(calls.map(c=>[c.url.split('/').pop(),c.body.documentIds??c.body.documentId])).toEqual([['confirm',[1,2]],['stamp',1],['stamp',2]]);
});
it('no deja elegir una factura con datos pendientes y dice qué falta',async()=>{
 mount();expect((await screen.findByRole('checkbox',{name:/Cliente 3/}) as HTMLInputElement).disabled).toBe(true);expect(screen.getByText('El receptor Cliente 3 no tiene RFC.')).toBeTruthy();
});
it('bloquea todo si la empresa no puede timbrar',async()=>{
 list=ws({issuer:{ready:false,testMode:false,problems:['Falta la llave (.key) del certificado de sello digital.']}});
 mount();expect(await screen.findByText('Fricciones todavía no puede timbrar')).toBeTruthy();expect(screen.getAllByRole('checkbox').every(c=>(c as HTMLInputElement).disabled)).toBe(true);
});
it('una factura que no se timbra no detiene a las demás',async()=>{
 answer=(url,b)=>res({code:url.endsWith('stamp')&&b.documentId===1?'stamp_failed':'ok'});
 mount();await confirmBoth();fireEvent.click(screen.getByRole('button',{name:'Sí, confirmar y timbrar'}));
 expect(await screen.findByText(/1 factura sin timbrar/)).toBeTruthy();expect(screen.getByText('1 factura timbrada.')).toBeTruthy();
});
it('si no se confirma, no timbra y muestra el motivo',async()=>{
 answer=()=>res({code:'posting_failed',detail:{message:'Diario cerrado'}},409);
 mount();await confirmBoth();fireEvent.click(screen.getByRole('button',{name:'Sí, confirmar y timbrar'}));
 expect(await screen.findByText(/Diario cerrado/)).toBeTruthy();expect(calls).toHaveLength(1);
});
it('con resultado incierto reintenta la misma operación',async()=>{
 answer=()=>{throw new TypeError('network');};
 mount();await confirmBoth();fireEvent.click(screen.getByRole('button',{name:'Sí, confirmar y timbrar'}));
 const retry=await screen.findByRole('button',{name:'Reintentar la misma confirmación'});await waitFor(()=>expect((retry as HTMLButtonElement).disabled).toBe(false));
 answer=()=>res({code:'ok'});fireEvent.click(retry);await screen.findByText('2 facturas timbradas.');
 expect(calls[1].body).toEqual(calls[0].body);
});
it('reintenta una confirmada sin timbrar y muestra el error del SAT',async()=>{
 list=ws({drafts:[],waiting:[row(9,{label:'INV/2027/0001',state:'posted',cfdiError:'CFDI40147: código postal'})],totals:{drafts:0,waiting:1,stamped:0}});
 mount();expect(await screen.findByText('CFDI40147: código postal')).toBeTruthy();fireEvent.click(screen.getByRole('button',{name:/Timbrar INV\/2027\/0001/}));
 await screen.findByText('1 factura timbrada.');expect(calls.map(c=>c.body.documentId)).toEqual([9]);
});
it('rechaza respuestas de otra empresa',()=>{expect(()=>parseConfirmations({...ws(),scope:{...scope,companyId:'2'}},scope)).toThrow();});
it('solo Facturación ve la pestaña',async()=>{
 list={scope,companyName:'Fricciones',issuerRole:'fv',invoices:[],total:0,truncated:false};
 const ui=(can:boolean)=><PortalScopeContext.Provider value={scope}><CompanyBillingInventory canConfirm={can}/></PortalScopeContext.Provider>;
 const view=render(ui(false));await screen.findByText(/no tiene facturas en borrador/);expect(screen.queryByRole('button',{name:'Confirmar y timbrar'})).toBeNull();
 view.rerender(ui(true));expect(screen.getByRole('button',{name:'Confirmar y timbrar'})).toBeTruthy();
});
