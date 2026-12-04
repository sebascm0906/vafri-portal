import type {PortalRole} from '@/auth/portal-api';

export type NavItem={id:string;label:string;href:string;icon:string;pending?:boolean};
export type NavGroup={label:string;items:NavItem[]};
export const warehousePath = (code:string, section:'inventario'|'solicitudes') =>
 `/bodegas/${code.toLowerCase()}/${section}`;

/** One menu definition per portal. Sections inside a page use #hash links so state stays mounted. */
export function portalNavigation(role:PortalRole,{catalog,supply=false,loads=false,warehouses=[]}:{catalog:boolean;supply?:boolean;loads?:boolean;warehouses?:readonly {code:string;name:string}[]}):NavGroup[]{
 // Only connected modules are listed: pending modules stay out of the menu until they work (owner 2026-11-27).
 const exec=(base:string):NavGroup[]=>[
  {label:'Inicio',items:[{id:'overview',label:'Resumen',href:`${base}#overview`,icon:'overview'}]},
  {label:'Clientes y rutas',items:[
   {id:'customers',label:'Clientes',href:`${base}/clientes`,icon:'customers'},
   {id:'applications',label:'Altas de clientes',href:`${base}/clientes#altas`,icon:'inbox'},
   {id:'route-plans',label:'Armar rutas',href:`${base}/rutas`,icon:'plan'},
   {id:'routes',label:'Rutas y recorridos',href:`${base}#routes`,icon:'routes'},
  ]},
  {label:'Operación',items:[
   {id:'sales',label:'Ventas',href:`${base}#sales`,icon:'sales'},
   {id:'warehouse',label:'Almacén',href:`${base}#warehouse`,icon:'warehouse'},
   {id:'physical',label:'Bodegas físicas',href:`${base}/bodegas`,icon:'boxes'},
   {id:'mini',label:'Mini almacenes',href:`${base}/mini-almacenes`,icon:'truck'},
   {id:'movements',label:'Entradas y salidas',href:`${base}/movimientos`,icon:'movements'},
   ...(catalog?[{id:'catalog',label:'Catálogo',href:`${base}/catalogo`,icon:'catalog'}]:[]),
   // Owner 2026-12-03: Gerencia and Subgerencia register new products ready to operate (supply row, Lista A, minimum).
   {id:'product-onboarding',label:'Alta de productos',href:`${base}/alta-productos`,icon:'productAdd'},
  ]},
  {label:'Importaciones',items:[{id:'pedimentos',label:'Pedimentos',href:`${base}/pedimentos`,icon:'purchasing'}]},
  {label:'Control',items:[
   // Gerencia resolves weekly close locks (count differences, late operations).
   ...(base==='/gerencia'?[{id:'closing',label:'Cierre semanal',href:`${base}/cierre`,icon:'closing'}]:[]),
   {id:'assignments',label:'Asignaciones',href:`${base}#assignments`,icon:'assignments'},
   // Owner 2026-11-28: Gerencia and Subgerencia view and create in Inventario de facturación too.
   {id:'billing-inventory',label:'Inventario de facturación',href:`${base}/inventario-facturacion`,icon:'invoice'},
  ]},
 ];
 switch(role){
  case 'management':return exec('/gerencia');
  case 'submanagement':return exec('/subgerencia');
  case 'accounting':return [
   {label:'Cobranza',items:[
    {id:'collections',label:'Cobros',href:'/contabilidad#collections',icon:'collections'},
    {id:'notes',label:'Notas',href:'/contabilidad#notes',icon:'notes'},
    {id:'close',label:'Cierre semanal',href:'/contabilidad#close',icon:'closing'},
    // Owner 2026-11-28: deposits to the bank; monthly global invoice and payment complements.
    {id:'deposits',label:'Depósitos',href:'/contabilidad/depositos',icon:'bank'},
   ]},
   {label:'Facturación',items:[
    {id:'pedimentos',label:'Pedimentos',href:'/contabilidad/pedimentos',icon:'purchasing'},
    {id:'rif',label:'RIF por ruta',href:'/contabilidad#rif',icon:'routes'},
    {id:'billing-inventory',label:'Inventario de facturación',href:'/contabilidad/inventario-facturacion',icon:'invoice'},
    {id:'discount',label:'Descuento Mercado Libre',href:'/contabilidad#discount',icon:'percent'},
   ]},
   {label:'Catálogos',items:[
    {id:'customers',label:'Clientes',href:'/contabilidad#customers',icon:'customers'},
    {id:'features',label:'Funciones del portal',href:'/contabilidad/funciones',icon:'help'},
   ]},
  ];
  case 'attention':return [
   {label:'Atención',items:[
    {id:'altas',label:'Altas',href:'/atencion#altas',icon:'inbox'},
    {id:'clientes',label:'Clientes',href:'/atencion#clientes',icon:'customers'},
    {id:'visitas',label:'Visitas extraordinarias',href:'/atencion#visitas',icon:'routes'},
   ]},
   {label:'Consulta',items:[
    ...(catalog?[{id:'catalog',label:'Catálogo',href:'/atencion/catalogo',icon:'catalog'}]:[]),
    {id:'features',label:'Funciones del portal',href:'/atencion/funciones',icon:'help'},
   ]},
  ];
  case 'distributor':return [{label:'Distribuidores',items:[
   {id:'home',label:'Mis solicitudes',href:'/distribuidores',icon:'inbox'},
   {id:'features',label:'Funciones del portal',href:'/distribuidores/funciones',icon:'help'},
  ]}];
  case 'warehouse_view':return warehouses.length>1 ? [
   {label:'Supervisión',items:[
    {id:'warehouse-home',label:'Resumen',href:'/bodegas',icon:'overview'},
    ...(loads?[{id:'loads',label:'Cargas y devoluciones',href:'/bodegas/cargas',icon:'truck'}]:[]),
   ]},
   ...warehouses.map(({code,name})=>({label:name,items:[
    {id:`stock-${code}`,label:'Inventario',href:warehousePath(code,'inventario'),icon:'boxes'},
    ...(process.env.NEXT_PUBLIC_ROUTE_SUPPLY==='1'?[{id:`requests-${code}`,label:'Solicitudes de mercancía',href:warehousePath(code,'solicitudes'),icon:'inbox'}]:[]),
   ]})),
  ] : [{label:warehouses[0]?.name??'Bodegas',items:[
   {id:'physical',label:'Bodegas físicas',href:'/bodegas',icon:'boxes'},
   ...(process.env.NEXT_PUBLIC_ROUTE_SUPPLY==='1'?[{id:'requests',label:'Solicitudes de mercancía',href:'/bodegas/solicitudes',icon:'inbox'}]:[]),
  ]},...(loads?[{label:'Operación',items:[
   // The per-company loads/returns app, inside the single «Almacén» access (owner 2026-11-28).
   {id:'loads',label:'Cargas y devoluciones',href:'/bodegas/cargas',icon:'truck'},
  ]}]:[])];
  case 'seller':return [...(supply?[{label:'Inicio',items:[{id:'home',label:'Inicio',href:'/vendedor',icon:'overview'}]}]:[]),{label:'Ventas',items:[
   {id:'sell',label:'Vender',href:'/vendedor/ventas#vender',icon:'sales'},
   {id:'sales',label:'Ventas de la carga',href:'/vendedor/ventas#ventas',icon:'notes'},
  ]},...(supply?[{label:'Mi carga',items:[
   {id:'mini',label:'Minialmacén',href:'/vendedor/minialmacen',icon:'boxes'},
   // Same seller, its own «Solicitar mercancía» access (owner 2026-11-28: one «Vendedor» access).
   {id:'supply',label:'Solicitar mercancía',href:'/vendedor/solicitudes',icon:'truck'},
  ]},{label:'Clientes',items:[
   // Same customer application as the app; Atención authorizes it as today (owner 2026-11-28).
   {id:'applications',label:'Alta de cliente',href:'/vendedor/clientes',icon:'customers'},
  ]}]:[])];
  default:return [];
 }
}

/** Active item on this path: the exact #section first, then the page itself, then its first section. */
export function activeItem(items:NavItem[],path:string,hash:string):NavItem|undefined{
 const onPath=items.filter(i=>i.href.split('#')[0]===path);
 const section=(i:NavItem)=>i.href.split('#')[1];
 return onPath.find(i=>section(i)&&(hash===section(i)||hash.startsWith(section(i)+'/')))
  ??onPath.find(i=>!section(i))??onPath[0];
}
