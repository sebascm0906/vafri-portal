import {expect,it} from 'vitest';
import {parsePortalSession} from './portal-api';
import {entryDestination} from '@/domains/vafri/entry';

// The hrefs Odoo really sends (vafri_portal_access HREF and module overrides). A mismatch rejects the
// whole session and the person cannot log in (2026-11-29: «No se pudo verificar el acceso» for sellers).
const ODOO_HREF:Record<string,string>={warehouse:'/almacen-operativo/index.html',attention:'/atencion',management:'/gerencia',submanagement:'/subgerencia',
 accounting:'/contabilidad',warehouse_view:'/bodegas',seller:'/vendedor/ventas',supply:'/vendedor/solicitudes'};
it('accepts a session with every role exactly as Odoo sends it, and sellers land on Inicio',()=>{
 const accesses=Object.entries(ODOO_HREF).map(([role,href],i)=>role==='supply'
  ?{id:'supply:18',role,companyId:null,companyIds:['1','3'],assignmentId:18,companyName:'Empresas del recorrido',label:'Solicitar mercancía · Morelia',href,available:true}
  :{id:`grant:${i+1}`,role,companyId:'1',companyName:'Vafri',label:role,href,available:true});
 const seller=accesses.find(a=>a.role==='seller')!;
 const session=parsePortalSession({identityId:'29',name:'Cristian',identityKind:'employee',expiresAt:'2099-01-01T00:00:00Z',csrfToken:'x',accesses,activeAccess:seller});
 expect(session.accesses).toHaveLength(Object.keys(ODOO_HREF).length);
 expect(entryDestination(session)).toBe('/vendedor');
});
