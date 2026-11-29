import React from 'react';
import {afterEach,expect,it,vi} from 'vitest';
import {cleanup,fireEvent,render,screen} from '@testing-library/react';
vi.mock('./client',async()=>{const actual=await vi.importActual('./client');return {...actual,reservationRequest:vi.fn()};});
import {reservationRequest} from './client';
import {WarehouseReservations} from './WarehouseReservations';
import {warehouseScope,requestFixture} from './fixtures';
import type {Reservation} from './contract';
const mock=vi.mocked(reservationRequest);
afterEach(()=>{cleanup();vi.resetAllMocks();});
const envelope={version:2,contractVersion:'2.0.0',scope:{identityId:42,companyId:1,portalAccessId:'wh:1'},identityId:42,portalAccessId:'wh:1',companyId:1};
const base={...requestFixture,purpose:'customer',customerId:7,customerName:'Refaccionaria',scope:envelope.scope} as unknown as Reservation;
const rows=[{...base,requestId:'11111111-1111-4111-8111-000000000001',folio:'SOL-00001',fulfillment:'parcel',carrier:'paquete_express'},
 {...base,requestId:'11111111-1111-4111-8111-000000000002',folio:'SOL-00002',fulfillment:'parcel',carrier:'tres_guerras'},
 {...base,requestId:'11111111-1111-4111-8111-000000000003',folio:'SOL-00003',fulfillment:'truck',carrier:null}] as Reservation[];
it('Almacén sees and filters requests by Paquete Express, Tres Guerras or truck',async()=>{
 mock.mockImplementation(async(_s,path)=>path==='warehouse/summary'?{...envelope,received:3,preparing:0,done:0,doneDays:7}:{...envelope,items:rows,nextCursor:null});
 render(<WarehouseReservations scope={warehouseScope} capabilities={[]} reloadKey={0} command={vi.fn()} disabled={false} onDenied={vi.fn()}/>);
 expect(await screen.findByText(/por Paquete Express/)).toBeTruthy();expect(screen.getByText(/por Tres Guerras/)).toBeTruthy();
 fireEvent.change(screen.getByLabelText('Envío'),{target:{value:'tres_guerras'}});
 expect(screen.queryByText(/por Paquete Express/)).toBeNull();expect(screen.getByText('SOL-00002')).toBeTruthy();
 fireEvent.change(screen.getByLabelText('Envío'),{target:{value:'truck'}});
 expect(screen.getByText('SOL-00003')).toBeTruthy();expect(screen.queryByText('SOL-00002')).toBeNull();
});
