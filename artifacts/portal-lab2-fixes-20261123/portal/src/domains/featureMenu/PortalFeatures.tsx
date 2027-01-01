import Link from 'next/link';
import {portalRoles} from '@/auth/portal-api';
import s from './PortalFeatures.module.css';
export type FeatureRole='attention'|'warehouse'|'accounting'|'distributor';
type Feature={name:string;description:string;next:string;href?:string};
const feature=(name:string,description:string,next:string,href?:string):Feature=>({name,description,next,href});
const catalog:Record<FeatureRole,Feature[]>={
 attention:[
  feature('Altas y correcciones','Revisar, devolver y aprobar las altas solicitadas por vendedores.','Entra a Altas; la operación requiere permiso y empresa vigentes.','/atencion'),
  feature('Avisos y pendientes','Consultar nuevas solicitudes y pendientes de revisión.','Los avisos dependen de la última consulta a Odoo.','/atencion'),
  feature('Visitas extraordinarias','Agregar visitas para clientes autorizados.','Entra a Agenda; se conservan las restricciones de recorrido.','/atencion'),
  feature('Clientes e historial','Buscar clientes y consultar su información.','Completar catálogo real y consulta integral de pedidos y cobros.'),
  feature('Edición de clientes','Mantener domicilios y datos comerciales con historial.','Conectar campos editables y sus autorizaciones.'),
  feature('Solicitudes y preventas','Preparar solicitudes por línea de producto.','Conectar captura y destino de documentos del modelo de tres empresas.'),
  feature('Distribuidores y seguimiento fiscal','Dar seguimiento a solicitudes sin confirmación al corte.','Conectar bandeja de Atención y receptores autorizados.'),
  feature('Constancias fiscales','Recibir y revisar documentos actualizados.','Definir validación, vigencia y avisos.'),
  feature('Paquetería','Seguir guías, entregas e incidencias.','Conectar transportista y seguimiento al pedido.')],
 warehouse:[
  feature('Cargas y salidas','Consultar y preparar las cargas asignadas.','Entra a Cargas; aceptar o despachar sigue sujeto a los controles operativos.','/almacen-operativo/index.html'),
  feature('Disponibilidad y rutas','Consultar disponibilidad y rutas de tu alcance.','Usa Disponibilidad o Rutas en la navegación de Almacén.','/almacen-operativo/index.html'),
  feature('Sobrantes y cierre semanal','Recibir y contar sobrantes al regresar.','Las diferencias bloquean el cierre; Facturación realiza la liquidación final.','/almacen/cierre'),
  feature('Recepciones nacionales','Registrar recepción, conteo y diferencias.','Conectar el flujo definitivo del auxiliar de Almacén.'),
  feature('Transferencias y cola FIFO','Resolver material pendiente en orden de llegada.','Integrar cola fiscal, documentación y salidas definitivas.'),
  feature('Movimientos y escaneo','Trazar existencias por producto, variante y unidad.','Completar historial y pruebas con lector físico.'),
  feature('Cambios de mercancía','Recibir y entregar productos de sustitución.','Conectar documentos y efectos de inventario autorizados.')],
 accounting:[
  feature('Cobros y notas','Revisar, devolver y aplicar cobros de notas operativas.','Usa Cobros o Notas. La aplicación operativa no equivale a conciliación bancaria.','/contabilidad'),
  feature('RIF por ruta','Consultar y mantener los vínculos autorizados.','Usa RIF por ruta; no sustituye la cadena documental automática.','/contabilidad'),
  feature('Facturas borrador','Trabajar la asignación fiscal sobre borradores existentes.','Usa Facturas borrador; esta función no timbra ni contabiliza.','/contabilidad'),
  feature('Descuento Mercado Libre','Confirmar el descuento final y aplicarlo a un borrador compatible.','Requiere configuración de receptor y lista A; 50% es una sugerencia.','/contabilidad'),
  feature('Cierre semanal','Liquidar recorridos sin diferencias ni cobros pendientes.','Usa Cierre semanal después de la recepción de Almacén.','/contabilidad'),
  feature('Correcciones fiscales','Solicitar correcciones para operaciones futuras.','Completar su acceso en la navegación y la decisión de Gerencia.'),
  feature('CFDI y complementos','Emitir documentos fiscales y consultar XML/PDF.','Validar datos fiscales, certificados, PAC y pruebas integrales.'),
  feature('Doble captura de pedimentos','Capturar independientemente de Subgerencia.','Selecciona la empresa importadora autorizada y completa tu captura. La recepción física sigue bloqueada.','/contabilidad/pedimentos'),
  feature('Cartera y rehabilitación','Revisar mora, pagos y recuperación del permiso de venta.','Integrar las reglas de 60/90 días, cheques y pagos parciales.'),
  feature('Depósitos y cierre mensual','Controlar efectivo y conciliar depósitos de fin de mes.','Conectar custodia, depósito y conciliación.'),
  feature('Constancias fiscales','Consultar vigencia y validación documental.','Definir responsables y conectar documentos.')],
 distributor:[
  feature('Mis solicitudes','Consultar solicitudes pendientes de tu organización.','Entra a Solicitudes; sólo se muestran los registros de tu acceso.','/distribuidores'),
  feature('Mis registros fiscales','Elegir entre receptores autorizados antes del corte.','Entra a Razones sociales o al detalle de la solicitud.','/distribuidores'),
  feature('Confirmaciones e historial','Consultar decisiones anteriores y bloqueos del corte.','Abre el detalle de la solicitud; una confirmación vencida no se vuelve editable.','/distribuidores'),
  feature('Ayuda y seguimiento','Consultar cómo resolver solicitudes que requieren Atención.','Entra a Ayuda.','/distribuidores'),
  feature('Nueva solicitud','Buscar en el catálogo, armar tu solicitud y enviarla antes del corte.','Entra a Nueva solicitud; no aparta existencias ni genera factura.','/distribuidores'),
  feature('Documentos y seguimiento de pago','Consultar los documentos y pagos correspondientes.','Conectar facturación semanal y consulta del emisor correcto.')],
};
export function PortalFeatures({role}:{role:FeatureRole}){
 return <main className={s.page}>
  <Link className={s.back} href={portalRoles[role].href}>← Volver a {portalRoles[role].label}</Link>
  <p className={s.eyebrow}>{portalRoles[role].label}</p><h1>Funciones del portal</h1>
  <p className={s.intro}>Estas opciones muestran el alcance de tu perfil y lo que falta incorporar. Una vista existente conserva sus validaciones, permisos y requisitos de configuración.</p>
  <div className={s.legend}><span>Vista existente: acceso a una pantalla actual.</span><span>En preparación: función informativa, sin operaciones.</span></div>
  <section aria-label={`Funciones de ${portalRoles[role].label}`} className={s.list}>
   {catalog[role].map(f=><details key={f.name} className={s.feature}>
    <summary><span>{f.name}</span><span className={f.href?s.existing:s.pending}>{f.href?'Vista existente':'En preparación'}</span></summary>
    <div className={s.detail}><p>{f.description}</p><p><strong>{f.href?'Para continuar: ':'Falta: '}</strong>{f.next}</p>{f.href&&<Link href={f.href}>{f.href==='/contabilidad/pedimentos'?'Abrir Pedimentos':`Ir a ${portalRoles[role].label}`}</Link>}</div>
   </details>)}
  </section>
 </main>;
}
