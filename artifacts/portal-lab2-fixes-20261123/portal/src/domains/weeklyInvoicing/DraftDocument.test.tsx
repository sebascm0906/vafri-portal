import React from 'react';
import {afterEach,expect,it,vi} from 'vitest';
import {cleanup,fireEvent,render,screen,act} from '@testing-library/react';
import {DraftDocument} from './DraftDocument';
import fixture from './__fixtures__/draft-read-specimen.json';
import type {DraftDetail} from './draftRead';
const api=vi.hoisted(()=>({readDraft:vi.fn(),readDraftPdf:vi.fn()}));vi.mock('./draftRead',()=>api);
afterEach(()=>{cleanup();vi.clearAllMocks();});
it('muestra desglose original sin editor y no atribuye descuento desconocido al vendedor',async()=>{
 api.readDraft.mockResolvedValue(fixture.invoice);render(<DraftDocument scope={fixture.scope} invoiceId={100}/>);
 fireEvent.click(screen.getByRole('button',{name:'Ver desglose'}));await screen.findByRole('region',{name:'Desglose del borrador'});
 expect(screen.getByText(/No hay evidencia verificada/)).toBeTruthy();expect(screen.getByText('208.80 MXN')).toBeTruthy();
 expect(screen.queryByRole('spinbutton')).toBeNull();expect(screen.queryByRole('button',{name:/Aplicar/})).toBeNull();
});
it('muestra porcentaje uniforme verificado, incluyendo cero',async()=>{
 api.readDraft.mockResolvedValue({...fixture.invoice,sellerDiscount:{kind:'uniform',percent:'0'},sellerDiscountEvidence:'verified'});render(<DraftDocument scope={fixture.scope} invoiceId={100}/>);
 fireEvent.click(screen.getByRole('button',{name:'Ver desglose'}));expect(await screen.findByText(/Descuento de la nota: 0%/)).toBeTruthy();
});
it('ignora detalle tardío al cambiar el alcance',async()=>{
 let resolve!:(v:DraftDetail)=>void;api.readDraft.mockImplementation(()=>new Promise(r=>{resolve=r;}));
 const v=render(<DraftDocument scope={fixture.scope} invoiceId={100}/>);fireEvent.click(screen.getByRole('button',{name:'Ver desglose'}));
 v.rerender(<DraftDocument scope={{...fixture.scope,companyId:'2'}} invoiceId={100}/>);
 await act(async()=>resolve(fixture.invoice as DraftDetail));expect(screen.queryByText('Cliente sintético')).toBeNull();
});
it('PDF se revoca al cerrar la vista o cambiar empresa',async()=>{
 const create=vi.fn(()=> 'blob:synthetic'),revoke=vi.fn();Object.defineProperty(URL,'createObjectURL',{configurable:true,value:create});Object.defineProperty(URL,'revokeObjectURL',{configurable:true,value:revoke});
 api.readDraftPdf.mockResolvedValue({blob:new Blob(['%PDF-synthetic'],{type:'application/pdf'}),filename:'borrador-REF-7.pdf'});const v=render(<DraftDocument scope={fixture.scope} invoiceId={100}/>);
 fireEvent.click(screen.getByRole('button',{name:'Ver PDF'}));await screen.findByTitle('PDF del borrador 100');expect(screen.getByRole('link',{name:'Abrir PDF en otra pestaña'}).getAttribute('href')).toBe('blob:synthetic');
 v.rerender(<DraftDocument scope={{...fixture.scope,companyId:'2'}} invoiceId={100}/>);expect(revoke).toHaveBeenCalledWith('blob:synthetic');expect(screen.queryByTitle('PDF del borrador 100')).toBeNull();
});
it('evita título duplicado y ofrece tarjetas de partida para móvil con descuento visible',async()=>{
 api.readDraft.mockResolvedValue(fixture.invoice);render(<DraftDocument scope={fixture.scope} invoiceId={100}/>);fireEvent.click(screen.getByRole('button',{name:'Ver desglose'}));
 const region=await screen.findByRole('region',{name:'Desglose del borrador'});expect(region.textContent).not.toContain('Borrador · Borrador');
 const card=screen.getByRole('article',{name:'Partida: Producto sintético'});expect(card.textContent).toContain('Descuento de factura10%');expect(card.textContent).toContain('Cantidad2 Piezas');expect(card.textContent).toContain('Subtotal180.00');expect(card.textContent).toContain('Total208.80');
});
