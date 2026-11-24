import {parsePortalSession} from '@/auth/portal-api';
export const preparationAccess={id:'supply:7',role:'supply',companyId:null,companyIds:['1'],assignmentId:7,companyName:'Empresas del recorrido',label:'Solicitar mercancía · Ruta Norte',href:'/vendedor/solicitudes',available:true};
export const preparationSession=parsePortalSession({identityId:'5',name:'Synthetic',identityKind:'employee',expiresAt:'2099-01-01T00:00:00Z',csrfToken:'synthetic',accesses:[preparationAccess],activeAccess:preparationAccess});
export const folio=(n:number)=>`00000000-0000-4000-8000-${String(n).padStart(12,'0')}`;
export const preparationItem=(n:number)=>({requestId:folio(n),assignmentId:7,state:'prepared',terminal:true,slices:[{companyId:1,warehouseId:3,physicalWarehouseId:4,linkId:2,state:'prepared',terminal:true,loadId:`CARGA-${n}`,preparedAt:'2026-11-12T00:00:00Z',lines:[{productId:9,uomId:2,requested:5,prepared:3,missing:2,reason:'Existencia insuficiente'}]}]});
export const page=(items:unknown[]=[],nextCursor:number|null=null)=>({version:1,identityId:5,assignmentId:7,items,nextCursor});
export const response=(body:unknown,status=200)=>({ok:status<400,status,json:async()=>body}) as Response;
