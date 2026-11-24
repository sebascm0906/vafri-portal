import React from 'react';
import {afterEach,expect,it,vi} from 'vitest';
import {cleanup,render,screen,waitFor} from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import fixtures from './final-http-fixtures.json';
import {parseWorkspace,parseRequest,parseRequests,type ReservationScope} from './contract';
import {reservationRequest,ReservationRequestError} from './client';
import {ReservationWorkspace} from './Workspace';
import {prepareAttempt,readAttempt} from './journal';
const seller:ReservationScope={role:'seller',identityId:fixtures.seller_workspace.identityId,assignmentId:fixtures.seller_workspace.assignmentId,accessId:fixtures.seller_workspace.portalAccessId,companyIds:[1],csrfToken:'synthetic-csrf',expiresAt:Date.now()+600000};
const warehouse:ReservationScope={role:'warehouse',identityId:fixtures.warehouse_workspace.identityId,companyId:fixtures.warehouse_workspace.companyId,accessId:fixtures.warehouse_workspace.portalAccessId,csrfToken:'synthetic-csrf',expiresAt:Date.now()+600000};
afterEach(()=>{cleanup();localStorage.clear();vi.unstubAllGlobals();});
it.each([['seller_workspace',seller],['seller_disabled_workspace',seller],['warehouse_workspace',warehouse],['warehouse_disabled_workspace',warehouse]] as const)('validates real %s', (key,scope)=>expect(parseWorkspace(fixtures[key],scope).enabled).toBe(fixtures[key].enabled));
it('validates every real request and separates warehouse actor from seller owner',()=>{
 expect(parseRequest(fixtures.reserved_request,seller).canCancel).toBe(true);
 expect(parseRequests(fixtures.seller_requests,seller).items).toHaveLength(fixtures.seller_requests.items.length);
 const wh=parseRequests(fixtures.warehouse_requests,warehouse).items[0];expect(wh.identityId).toBe(seller.identityId);expect(wh.identityId).not.toBe(warehouse.identityId);expect(wh.canCancel).toBe(false);expect(wh.fractions[0].canStart).toBe(true);
 const confirmed=parseRequest(fixtures.confirmed_request,warehouse);expect(confirmed.fractions[0].authority).toBe('warehouse_confirmation');expect(confirmed.fractions[0].pickingId).toBeGreaterThan(0);
 expect(()=>parseRequest(fixtures.confirmed_request,seller)).toThrow();
});
it.each(['cross_version_conflict','stale_revision_error'] as const)('classifies real409 %s without changing command',async key=>{
 vi.stubGlobal('fetch',vi.fn(async()=>new Response(JSON.stringify(fixtures[key]),{status:409})));
 await expect(reservationRequest(seller,'requests',{})).rejects.toMatchObject({code:fixtures[key].code,uncertain:false});
});
it('retains a cross-version conflict across reload without offering new UUID or automatic retry',async()=>{
 Object.defineProperty(navigator,'locks',{configurable:true,value:{request:async(_key:string,work:()=>unknown)=>work()}});
 const saved=prepareAttempt(localStorage,seller,'requests',{purpose:'resupply',lines:[{productId:fixtures.reserved_request.originalLines[0].productId,quantity:12}]});
 let writes=0;vi.stubGlobal('fetch',vi.fn(async(url:string,options:RequestInit)=>{
  if(options.method==='POST'){writes++;return new Response(JSON.stringify(fixtures.cross_version_conflict),{status:409});}
  return new Response(JSON.stringify(url.endsWith('/workspace')?fixtures.seller_workspace:url.includes('/products')?{...fixtures.seller_requests,items:[]}:fixtures.seller_requests),{status:200});
 }));
 const view=render(<ReservationWorkspace scope={seller}/>);await screen.findByText('Resultado por confirmar');await waitFor(()=>expect(screen.getByText('Reintentar mismo folio')).toHaveProperty('disabled',false));await userEvent.click(screen.getByText('Reintentar mismo folio'));
 await screen.findByText('Folio en conflicto');expect(writes).toBe(1);expect(readAttempt(localStorage,seller)?.id).toBe(saved.id);
 view.unmount();render(<ReservationWorkspace scope={seller}/>);await screen.findByText('Folio en conflicto');expect(screen.queryByText('Consultar y continuar')).toBeNull();expect(screen.queryByText('Reintentar mismo folio')).toBeNull();expect(writes).toBe(1);expect(readAttempt(localStorage,seller)?.id).toBe(saved.id);
});
