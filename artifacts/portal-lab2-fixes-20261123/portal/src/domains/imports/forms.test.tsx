import React from 'react';
import {afterEach,describe,it,expect,vi} from 'vitest';
import {cleanup,render,screen,fireEvent,waitFor} from '@testing-library/react';
import {CaptureForm,DocumentForm,LineEditor} from './forms';
const options={partners:[],purchaseOrders:[],products:[{id:'12',name:'Producto prueba',uomId:'2'}],uoms:[{id:'2',name:'Pieza'}],currencies:[{id:'4',name:'MXN'}]};
const line={productId:'12',sourceSku:'00123',quantity:'2.000',uomId:'2',unitPrice:'0.092',amount:'0.184',currencyId:'4',sourceValues:'original'};
afterEach(cleanup);
describe('Manual reviewed evidence forms',()=>{
 it('corrects own draft metadata without replacing the original file',async()=>{
  const send=vi.fn().mockResolvedValue(true);
  render(<DocumentForm declarationId="8" options={options} send={send} cancel={()=>{}} editing={{id:'6',declarationId:'8',kind:'invoice',filename:'original.pdf',reference:'OLD',date:'2026-11-29',state:'draft',own:true,downloadUrl:'',lines:[line]}}/>);
  fireEvent.change(screen.getByLabelText('Referencia'),{target:{value:'FIXED'}});
  fireEvent.click(screen.getByRole('button',{name:'Guardar documento'}));
  await waitFor(()=>expect(send).toHaveBeenCalledWith('update_document',{documentId:'6',reference:'FIXED',date:'2026-11-29',lines:[line]}));
  expect(screen.queryByLabelText(/Original PDF/)).toBeNull();
 });

 it('sends decimal strings and header without inventing amount or actor',async()=>{
  const send=vi.fn().mockResolvedValue(true),cancel=vi.fn();
  render(<CaptureForm side="billing" declarationId="8" options={options} send={send} cancel={cancel} capture={{id:'7',declarationId:'8',side:'billing',state:'draft',own:true,actorName:'Yo',previousId:null,header:{reference:'REF',notes:''},lines:[line]}}/>);
  fireEvent.click(screen.getByRole('button',{name:'Guardar borrador'}));
  await waitFor(()=>expect(send).toHaveBeenCalledWith('save_capture',{declarationId:'8',side:'billing',header:{reference:'REF',notes:''},lines:[line],captureId:'7'}));
  expect(cancel).toHaveBeenCalled();
 });
 it('does not require invented economics for a packing list',()=>{
  render(<LineEditor lines={[line]} setLines={()=>{}} options={options} economic={false}/>);
  expect((screen.getByLabelText('Precio unitario') as HTMLInputElement).required).toBe(false);
  expect((screen.getByLabelText('Importe') as HTMLInputElement).required).toBe(false);
  expect((screen.getByLabelText('Cantidad') as HTMLInputElement).required).toBe(true);
 });
 it('requires currency for economic capture',()=>{
  render(<LineEditor lines={[line]} setLines={()=>{}} options={options}/>);
  expect((screen.getByLabelText('Moneda') as HTMLSelectElement).required).toBe(true);
 });
 it('file rejection does not send the command',async()=>{
  const send=vi.fn();render(<DocumentForm declarationId="8" options={options} send={send} cancel={()=>{}}/>);
  fireEvent.change(screen.getByLabelText(/Original PDF/),{target:{files:[new File(['bad'],'bad.exe')]}});
  fireEvent.submit(screen.getByRole('button',{name:'Guardar documento'}).closest('form')!);
  expect(await screen.findByRole('alert')).toBeTruthy();expect(send).not.toHaveBeenCalled();
 });
});
