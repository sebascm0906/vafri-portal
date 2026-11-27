import type {PortalRole} from '@/auth/portal-api';

export type NavItem={id:string;label:string;href:string;icon:string;pending?:boolean};
export type NavGroup={label:string;items:NavItem[]};

/** One menu definition per portal. Sections inside a page use #hash links so state stays mounted. */
export function portalNavigation(role:PortalRole,{catalog}:{catalog:boolean}):NavGroup[]{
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
   {id:'collections',label:'Cobros',href:`${base}#collections`,icon:'collections',pending:true},
   {id:'warehouse',label:'Almacén',href:`${base}#warehouse`,icon:'warehouse'},
   {id:'physical',label:'Bodegas físicas',href:`${base}/bodegas`,icon:'boxes'},
   {id:'mini',label:'Mini almacenes',href:`${base}/mini-almacenes`,icon:'truck'},
   ...(catalog?[{id:'catalog',label:'Catálogo',href:`${base}/catalogo`,icon:'catalog'}]:[]),
  ]},
  {label:'Administración',items:[
   {id:'purchasing',label:'Compras',href:`${base}#purchasing`,icon:'purchasing',pending:true},
   {id:'invoicing',label:'Facturación',href:`${base}#invoicing`,icon:'invoice',pending:true},
   {id:'commissions',label:'Comisiones',href:`${base}#commissions`,icon:'commissions',pending:true},
   // Gerencia resolves weekly close locks (count differences, late operations); Subgerencia keeps the placeholder.
   base==='/gerencia'?{id:'closing',label:'Cierre semanal',href:`${base}/cierre`,icon:'closing'}:{id:'closing',label:'Cierre',href:`${base}#closing`,icon:'closing',pending:true},
  ]},
  {label:'Control',items:[
   {id:'assignments',label:'Asignaciones',href:`${base}#assignments`,icon:'assignments'},
   {id:'authorizations',label:'Autorizaciones',href:`${base}#authorizations`,icon:'shield',pending:true},
   {id:'reports',label:'Reportes',href:`${base}#reports`,icon:'reports',pending:true},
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
   ]},
   {label:'Facturación',items:[
    {id:'rif',label:'RIF por ruta',href:'/contabilidad#rif',icon:'routes'},
    {id:'weekly-invoicing',label:'Facturación semanal',href:'/contabilidad/facturacion-semanal',icon:'invoice'},
    {id:'invoices',label:'Facturas borrador',href:'/contabilidad#invoices',icon:'invoice'},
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
  case 'warehouse_view':return [{label:'Bodegas',items:[
   {id:'physical',label:'Bodegas físicas',href:'/bodegas',icon:'boxes'},
   ...(process.env.NEXT_PUBLIC_ROUTE_SUPPLY==='1'?[{id:'requests',label:'Solicitudes de ruta',href:'/bodegas/solicitudes',icon:'inbox'}]:[]),
  ]}];
  case 'seller':return [{label:'Ventas',items:[
   {id:'sell',label:'Vender',href:'/vendedor/ventas#vender',icon:'sales'},
   {id:'sales',label:'Ventas de la carga',href:'/vendedor/ventas#ventas',icon:'notes'},
  ]}];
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
