import React from 'react';
import {webcrypto} from 'node:crypto';
import {beforeEach,afterEach,expect,it,vi} from 'vitest';
import {act,cleanup,fireEvent,render,screen} from '@testing-library/react';
import {PortalScopeContext} from '@/auth/PortalGuard';
import {QuotationHistory} from './QuotationHistory';
import * as api from './quotations';
import httpFixture from './__fixtures__/quotation-http.json';
const fixture=httpFixture.listing;
beforeEach(()=>vi.stubGlobal('crypto',webcrypto));

const scope={identityId:fixture.scope.identityId,accessId:'seller:fixture',companyId:fixture.scope.companyIds[0]};
const page=()=>api.parseQuotationPage(fixture,scope);
const view=(current=scope)=><PortalScopeContext.Provider value={current}><QuotationHistory expectedScope={fixture.scope}/></PortalScopeContext.Provider>;
afterEach(()=>{cleanup();vi.restoreAllMocks();vi.unstubAllGlobals();});
it('shows saved quotation reference, totals and PDF without confirming sale',async()=>{vi.spyOn(api,'requestQuotationPage').mockResolvedValue(await page());vi.spyOn(api,'downloadQuotationPdf').mockResolvedValue();render(view());expect(await screen.findByText(fixture.items[0].quotation.reference)).toBeTruthy();expect(screen.getByText('V2 synthetic customer')).toBeTruthy();expect(screen.queryByRole('button',{name:'Confirmar venta'})).toBeNull();await act(async()=>fireEvent.click(screen.getByRole('button',{name:'Descargar PDF'})));expect(api.downloadQuotationPdf).toHaveBeenCalledWith(scope,fixture.items[0].quotation.operationId,expect.any(AbortSignal));});
it('uses server cursor and watermark for next page, never reverses a page',async()=>{const first={...await page(),hasMore:true,nextCursor:'signed-cursor'};const second={...await page(),items:[],hasMore:false,nextCursor:null};const fetcher=vi.spyOn(api,'requestQuotationPage').mockResolvedValueOnce(first).mockResolvedValueOnce(second);render(view());await screen.findByText(fixture.items[0].quotation.reference);await act(async()=>fireEvent.click(screen.getByRole('button',{name:'Cargar cotizaciones anteriores'})));expect(fetcher.mock.calls[1][1]).toBe('signed-cursor');expect(fetcher.mock.calls[1][3]).toEqual({scope:first.scope,watermark:first.watermark});expect(screen.getAllByText(fixture.items[0].quotation.reference)).toHaveLength(1);});
it('late previous-identity list cannot appear after scope changes',async()=>{let resolve!:(p:api.QuotationPage)=>void;vi.spyOn(api,'requestQuotationPage').mockImplementationOnce(()=>new Promise(r=>{resolve=r;})).mockRejectedValue(Error('scope'));const mounted=render(view());mounted.rerender(view({...scope,identityId:'other'}));await act(async()=>resolve(await page()));expect(screen.queryByText(fixture.items[0].quotation.reference)).toBeNull();});
it('aborts PDF on scope change and suppresses late error',async()=>{vi.spyOn(api,'requestQuotationPage').mockResolvedValue(await page());let reject!:(e:Error)=>void;const download=vi.spyOn(api,'downloadQuotationPdf').mockImplementation(()=>new Promise((_r,j)=>{reject=j;}));const mounted=render(view());await screen.findByText(fixture.items[0].quotation.reference);fireEvent.click(screen.getByRole('button',{name:'Descargar PDF'}));const signal=download.mock.calls[0][2];mounted.rerender(view({...scope,accessId:'other'}));expect(signal.aborted).toBe(true);await act(async()=>reject(Error('late')));expect(screen.queryByText(/No se pudo descargar/)).toBeNull();});
it('shows retry after initial failure without claiming empty history',async()=>{vi.spyOn(api,'requestQuotationPage').mockRejectedValue(Error('network'));render(view());expect(await screen.findByRole('alert')).toBeTruthy();expect(screen.getByRole('button',{name:'Reintentar consulta'})).toBeTruthy();expect(screen.queryByText(/No hay cotizaciones guardadas/)).toBeNull();});
it('explicit refresh restarts a failed cursor and replaces old list',async()=>{
 const first={...await page(),hasMore:true,nextCursor:'stale-cursor'};const replacement={...await page(),items:[]};
 const fetcher=vi.spyOn(api,'requestQuotationPage').mockResolvedValueOnce(first).mockRejectedValueOnce(Error('cursor_stale')).mockResolvedValueOnce(replacement);
 render(view());await screen.findByText(fixture.items[0].quotation.reference);await act(async()=>fireEvent.click(screen.getByRole('button',{name:'Cargar cotizaciones anteriores'})));expect(await screen.findByRole('alert')).toBeTruthy();
 await act(async()=>fireEvent.click(screen.getByRole('button',{name:'Actualizar cotizaciones'})));expect(fetcher.mock.calls[2][1]).toBeNull();expect(screen.queryByText(fixture.items[0].quotation.reference)).toBeNull();expect(screen.getByText(/No hay cotizaciones guardadas/)).toBeTruthy();
});
