import type {Capability, Section} from './workspace';
import styles from './FeatureMap.module.css';

type Feature = {title:string; purpose:string; pending:string; section?:string};
const item=(title:string,purpose:string,pending:string,section?:string):Feature=>({title,purpose,pending,section});
// Descriptions are informational, never permissions or operational commands.
const catalog:Record<string,Feature[]>={
 customers:[
  item('Clientes y domicilios','Consultar y mantener los datos comerciales del cliente.','Conectar la edición autorizada y el historial de cambios.'),
  item('Altas y aprobación','Dar seguimiento a solicitudes, correcciones y autorizaciones por empresa.','Integrar la vista ejecutiva con el flujo de Atención.'),
  item('Distribuidores y receptores fiscales','Distinguir distribuidor, comercializadora y RIF autorizado.','Completar contactos y asignaciones verificadas.'),
  item('Productos y variantes','Revisar marcas, fórmulas, posiciones y unidades de venta.','Terminar el cotejo del catálogo y conectar su consulta.'),
  item('Precios y descuentos','Consultar listas A/B/C y condiciones del cliente.','Cargar precios autorizados y conectar la consulta por alcance.'),
  item('Constancias fiscales','Consultar documentos fiscales y su vigencia.','Definir revisión, avisos y actualización.')],
 routes:[
  item('Rutas base','Consultar las rutas de tu alcance.','Conectar el catálogo operativo.','bases'),
  item('Recorridos semanales','Consultar los recorridos del periodo.','Conectar los recorridos autorizados.','routes'),
  item('Catálogo de rutas físicas','Consultar la preparación de las rutas.','Completar el catálogo.','physical_routes'),
  item('Agenda y visitas extraordinarias','Planificar visitas y dar seguimiento a cambios.','Conectar la agenda y sus acciones autorizadas.')],
 sales:[
  item('Pedidos y ventas','Consultar documentos de las rutas asignadas.','Conectar documentos al alcance.','sales'),
  item('Solicitudes y preventas','Preparar solicitudes por línea de producto.','Integrar captura y separación de pastas/tacón y miscelánea.'),
  item('Destino automático empresa/RIF','Asignar documentos sin elección manual del vendedor.','Completar confirmación documental; la revisión local todavía no ejecuta ventas.'),
  item('Entregas y paquetería','Seguir entregas, guías e incidencias.','Conectar seguimiento y comprobar el cobro requerido.'),
  item('Cambios de mercancía','Dar seguimiento a cambios y sus documentos.','Completar el flujo autorizado y sus efectos de inventario.')],
 warehouse:[
  item('Cargas y salidas','Consultar cargas de las rutas asignadas.','Conectar cargas al alcance.','loads'),
  item('Existencias por ruta','Consultar inventario atribuible a tus rutas.','Completar la atribución de ubicaciones y propiedad.','inventory'),
  item('Recepciones','Contar y validar entradas antes de disponer de mercancía.','Conectar recepción y tratamiento de diferencias.'),
  item('Transferencias y cola FIFO','Resolver material pendiente en orden de llegada.','Completar cola fiscal, documentación y salidas.'),
  item('Regresos y diferencias','Consultar sobrantes y diferencias al regresar.','Conectar recepción de sobrantes al cierre ejecutivo.'),
  item('Movimientos y escaneo','Trazar movimientos por variante y unidad.','Conectar historial y verificar lectura de códigos.')],
 purchasing:[
  item('Proveedores y condiciones','Consultar proveedores, descuentos y vencimientos.','Configurar catálogo y edición autorizada.'),
  item('Compras nacionales','Seguir pedido, recepción y cuentas por pagar.','Integrar el flujo y las condiciones pactadas.'),
  item('Compras internacionales y embarques','Seguir la compra y sus hitos hasta recepción.','Conectar pagos, embarques y expediente.'),
  item('Expedientes de importación','Reunir invoice, packing list, BL, seguro y pagos.','Conectar documentos y validación.'),
  item('Doble captura de pedimentos','Comparar capturas independientes de Subgerencia y Facturación.','Implementar comparación y una sola entrada; bloquear diferencias.'),
  item('Costos y cuentas por pagar','Revisar prorrateo, diferencias y vencimientos.','Confirmar criterio de costeo y conectar autorizaciones.')],
 invoicing:[
  item('RIF por ruta','Consultar receptores dentro del alcance autorizado.','Completar vínculos de ruta y producto.','rif'),
  item('Facturas en borrador','Consultar borradores permitidos.','Conectar borradores a las rutas.','invoice_drafts'),
  item('Correcciones fiscales','Dar seguimiento a solicitudes y decisiones.','Integrar las acciones específicas de cada rol.'),
  item('Descuento Mercado Libre','Consultar el descuento final definido por Facturación.','Conectar consulta ejecutiva; receptor y lista A requieren configuración en Facturación.'),
  item('CFDI y documentos','Consultar XML/PDF y errores de emisión.','Validar configuración fiscal, timbrado y consulta.'),
  item('Complementos y carta porte','Consultar documentos relacionados con pagos y traslados.','Completar los casos aplicables y su validación.')],
 collections:[
  item('Cartera por ruta','Consultar saldos atribuibles al alcance.','Completar la atribución inequívoca de documentos.','receivables'),
  item('Cobros y notas','Seguir registro, validación, devolución y aplicación.','Integrar la consulta ejecutiva de cobros.'),
  item('Crédito y rehabilitación','Seguir autorizaciones y bloqueos por antigüedad.','Integrar reglas desde emisión y rehabilitación al liquidar deuda de 90 días o más.'),
  item('Promociones al cobro','Aplicar condiciones comerciales en el momento del cobro.','Completar motor, límites y trazabilidad.'),
  item('Depósitos y conciliación','Revisar efectivo, depósitos y aplicación bancaria.','Conectar custodia, depósito y conciliación.')],
 commissions:[
  item('Saldo y movimientos de comisiones','Consultar el 4% sobre cobranza con IVA desde su registro.','Implementar saldo y reversión de pagos rechazados.'),
  item('Retiros y anticipos','Revisar solicitudes dentro del saldo disponible.','Conectar autorización y entrega del dinero.'),
  item('Gastos de ruta','Revisar gastos comprobados y anticipos sin comprobante.','Integrar comprobantes y su efecto en la liquidación.')],
 closing:[
  item('Liquidación semanal','Revisar sobrantes, cobros y pendientes del recorrido.','Conectar vista ejecutiva al cierre de Almacén y Facturación.'),
  item('Cierre mensual','Revisar facturas, efectivo y depósitos del mes.','Completar conciliación y evidencia de cierre.')],
 assignments:[
  item('Responsables operativos','Consultar responsables según el alcance concedido.','Conectar asignaciones.','assignments'),
  item('Responsables previstos','Consultar preparación sin ampliar acceso a otras rutas.','Completar catálogo de responsables.','physical_assignments'),
  item('Cambios de asignación','Mantener responsables con historial.','Conectar edición y permisos explícitos.')],
 authorizations:[
  item('Crédito y descuentos','Revisar crédito y descuentos que exceden el límite habitual.','Conectar solicitudes, decisión e historial.'),
  item('Anticipos y diferencias','Revisar retiros de comisión y diferencias operativas.','Conectar bandejas con permisos específicos.'),
  item('Historial de decisiones','Consultar quién autorizó y con qué alcance.','Unificar trazabilidad sin ampliar permisos.')],
 reports:[
  item('Ventas, cobranza y cartera','Consultar resultados por periodo y ruta.','Conectar métricas conciliadas y exportación.'),
  item('Inventario, entregas y compras','Consultar valorización, faltantes, entregas y cuentas por pagar.','Completar fuentes y atribución al alcance.'),
  item('Facturación y cierres','Consultar documentos emitidos y cierres.','Conectar reportes verificables.')],
};

export function FeatureMap({capability,sections}:{capability:Capability;sections:Section[]}) {
 const features=catalog[capability.id];
 if(!features)return null;
 return <section className={styles.map} aria-label={`Funciones de ${capability.label}`}>
  <h3>Opciones del módulo</h3>
  <p className={styles.intro}>Consulta qué puedes ver y qué falta habilitar en este portal. Las fichas son informativas.</p>
  <div className={styles.list}>{features.map(feature=>{
   const section=sections.find(s=>s.id===feature.section&&capability.sectionIds.includes(s.id));
   const consult=capability.status==='consultation'&&section?.status==='consultation';
   return <details key={feature.title} className={styles.feature}>
    <summary><span>{feature.title}</span><span className={consult?styles.consult:styles.pending}>{consult?'Sólo consulta':'En preparación'}</span></summary>
    <div className={styles.detail}><p>{feature.purpose}</p><p><strong>{consult?'Disponible aquí: ':'Falta: '}</strong>{consult?'Consulta los datos autorizados en las tablas de este módulo.':section?.reason||feature.pending}</p><p className={styles.note}>Esta ficha no habilita operaciones ni modifica permisos.</p></div>
   </details>;
  })}</div>
 </section>;
}
