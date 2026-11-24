import {afterEach,it,expect,vi} from 'vitest';
import {loadSellerMini} from './client';
import {sellerMiniScope,SellerMiniAccessError} from './session';
import {sellerSession,inventoryFixture} from './fixtures';
afterEach(()=>vi.unstubAllGlobals());
it('uses authenticated read-only GET with exact scope and escaped query',async()=>{const fetcher=vi.fn(async()=>({ok:true,status:200,json:async()=>inventoryFixture()}));vi.stubGlobal('fetch',fetcher);await loadSellerMini(sellerMiniScope(sellerSession()),0,'tornillo & pieza',new AbortController().signal);expect(fetcher).toHaveBeenCalledWith('/supply/mini-warehouse?after=0&limit=50&q=tornillo+%26+pieza',expect.objectContaining({method:'GET',credentials:'same-origin',cache:'no-store',headers:{'X-Vafri-Identity':'5','X-Vafri-Assignment':'7'}}));expect(fetcher.mock.calls[0]).toHaveLength(2);});
it.each([401,403])('fails closed on %s',async status=>{vi.stubGlobal('fetch',vi.fn(async()=>({ok:false,status})));await expect(loadSellerMini(sellerMiniScope(sellerSession()),0,'',new AbortController().signal)).rejects.toBeInstanceOf(SellerMiniAccessError);});
it('never requests with expired session',async()=>{const fn=vi.fn();vi.stubGlobal('fetch',fn);await expect(loadSellerMini({...sellerMiniScope(sellerSession()),expiresAt:0},0,'',new AbortController().signal)).rejects.toThrow();expect(fn).not.toHaveBeenCalled();});
it('rejects overlong search before transmission',async()=>{const fn=vi.fn();vi.stubGlobal('fetch',fn);await expect(loadSellerMini(sellerMiniScope(sellerSession()),0,'a'.repeat(101),new AbortController().signal)).rejects.toThrow();expect(fn).not.toHaveBeenCalled();});
