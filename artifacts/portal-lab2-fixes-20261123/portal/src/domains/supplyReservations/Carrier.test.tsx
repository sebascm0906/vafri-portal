import React from 'react';
import {afterEach,expect,it,vi} from 'vitest';
import {cleanup,fireEvent,render,screen} from '@testing-library/react';
import {WarehouseReservations} from './WarehouseReservations';
import {warehouseScope,requestFixture} from './fixtures';
import type {Reservation} from './contract';
afterEach(cleanup);
const base={...requestFixture,purpose:'customer',customerId:7,customerName:'Refaccionaria'} as unknown as Reservation;
const rows=[{...base,requestId:'11111111-1111-4111-8111-000000000001',folio:'SOL-00001',fulfillment:'parcel',carrier:'paquete_express'},
 {...base,requestId:'11111111-1111-4111-8111-000000000002',folio:'SOL-00002',fulfillment:'parcel',carrier:'tres_guerras'},
 {...base,requestId:'11111111-1111-4111-8111-000000000003',folio:'SOL-00003',fulfillment:'truck',carrier:null}] as Reservation[];
it('Almacén sees and filters requests by Paquete Express, Tres Guerras or truck',()=>{
 render(<WarehouseReservations scope={warehouseScope} capabilities={[]} rows={rows} command={vi.fn()} disabled={false} onDenied={vi.fn()}/>);
 expect(screen.getByText(/por Paquete Express/)).toBeTruthy();expect(screen.getByText(/por Tres Guerras/)).toBeTruthy();
 fireEvent.change(screen.getByLabelText('Envío'),{target:{value:'tres_guerras'}});
 expect(screen.queryByText(/por Paquete Express/)).toBeNull();expect(screen.getByText('Folio SOL-00002')).toBeTruthy();
 fireEvent.change(screen.getByLabelText('Envío'),{target:{value:'truck'}});
 expect(screen.getByText('Folio SOL-00003')).toBeTruthy();expect(screen.queryByText('Folio SOL-00002')).toBeNull();
});
