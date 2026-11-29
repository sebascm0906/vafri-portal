import {describe,expect,it} from 'vitest';
import {parsePortalSession,type PortalSession} from './portal-api';
import {isCombinedSeller,sellerSwitchTarget} from './seller-access';
import {portalNavigation} from '@/ui/navigation';
import {entryDestination} from '@/domains/vafri/entry';

const access=(id:string,role:string,extra:object={})=>({id,role,companyId:role==='supply'?null:'1',companyName:'Vafri',label:'x',href:'/',available:true,...extra});
const session=(active:string|null,ids:[string,string][]):PortalSession=>{
 const accesses=ids.map(([id,role])=>access(id,role,role==='supply'?{companyIds:['1','3'],assignmentId:18}:{}));
 return {identityId:'30',name:'Néstor',identityKind:'employee',expiresAt:'2099-01-01T00:00:00Z',csrfToken:'t',accesses,activeAccess:accesses.find(a=>a.id===active)??null} as unknown as PortalSession;
};
const seller=[['seller:33','seller'],['seller:42','seller'],['seller:all','seller'],['supply:18','supply']] as [string,string][];

describe('one «Vendedor» access',()=>{
 it('accepts the staging sales URL and opens the seller home when selected',()=>{
  const wire=session(null,seller);
  const accesses=wire.accesses.map(a=>({...a,href:a.role==='seller'?'/vendedor/ventas':'/vendedor/solicitudes'}));
  const activeAccess=accesses.find(a=>a.id==='seller:all')!;

  expect(isCombinedSeller(parsePortalSession({...wire,accesses}))).toBe(true);
  expect(entryDestination(parsePortalSession({...wire,accesses,activeAccess}))).toBe('/vendedor');
  expect(()=>parsePortalSession({...wire,accesses:[...accesses,{...activeAccess,id:'seller:99',href:'/contabilidad'}]})).toThrow('invalid_response');
 });
 it('combines only people who already have both accesses',()=>{
  expect(isCombinedSeller(session(null,seller))).toBe(true);
  expect(isCombinedSeller(session(null,[['seller:all','seller']]))).toBe(false);
  expect(isCombinedSeller(session(null,[['supply:18','supply']]))).toBe(false);
 });
 it('switches between the two accesses the seller already has, preferring all companies',()=>{
  expect(sellerSwitchTarget(session('supply:18',seller),'seller')).toBe('seller:all');
  expect(sellerSwitchTarget(session('seller:all',seller),'supply')).toBe('supply:18');
  expect(sellerSwitchTarget(session('seller:all',seller),'seller')).toBeNull();
 });
 it('never switches from another role or into an access the person lacks',()=>{
  expect(sellerSwitchTarget(session('management:all',[...seller,['management:all','management']]),'supply')).toBeNull();
  expect(sellerSwitchTarget(session('seller:all',[['seller:all','seller']]),'supply')).toBeNull();
  expect(sellerSwitchTarget(session(null,seller),'seller')).toBeNull();
 });
 it('lists «Solicitar mercancía» in the seller menu only for a combined seller',()=>{
  const items=(supply:boolean)=>portalNavigation('seller',{catalog:false,supply}).flatMap(g=>g.items.map(i=>i.label));
  expect(items(true)).toEqual(['Inicio','Vender','Ventas de la carga','Minialmacén','Solicitar mercancía','Alta de cliente']);
  expect(items(false)).toEqual(['Vender','Ventas de la carga']);
 });
});
