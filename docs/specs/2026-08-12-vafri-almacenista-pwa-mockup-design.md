# Vafri Almacén — Diseño del mockup navegable PWA

**Fecha:** 2026-08-12  
**Estado:** Aprobado por el usuario

## Objetivo

Crear un mockup navegable que valide el flujo completo del **Portal Almacenista** de Vafri. El prototipo será la referencia UX para una futura PWA React/TypeScript conectada a Odoo.sh y módulos personalizados. Esta entrega valida experiencia y reglas operativas; no es la PWA productiva ni se integra realmente con Odoo.

## Contexto y límites

Vafri tendrá seis portales PWA: Atención a Clientes, Contabilidad, Distribuidores, Almacenista, Gerencia y Subgerencia. Todos compartirán acceso con **número de empleado y PIN**; los empleados, roles y permisos se administrarán desde Odoo. Cada usuario sólo verá su portal autorizado.

El Portal Almacenista es el primer subproyecto. Atiende dos CEDIS principales y tres almacenes móviles, uno por cada chofer/vendedor. La PWA requiere conexión a internet: no habrá cola local ni sincronización diferida. Si no hay conexión, la captura queda bloqueada y se comunica el estado al usuario.

## Modelo operativo y fiscal

- El inventario físico se administra en una entidad operativa técnica neutral a las razones fiscales: dos CEDIS y tres almacenes móviles comparten existencias, reservas y transferencias.
- Esta neutralidad es una decisión de dominio y UX. Para respetar el estándar multiempresa de Odoo, la futura implementación asociará los almacenes técnicos a la entidad operativa, sin personalizar el núcleo de `stock.warehouse` para eliminar su compañía.
- Las compañías fiscales sólo intervienen en la capa comercial/documental. Atención a Clientes elige razón social y fecha para pedidos destinados a distribuidores; el almacenista no puede ver ni modificar esos campos.
- Una salida que requiera documentación de traslado debe tener su CFDI/Carta Porte válido antes de que el chofer parta. El mockup representa el estado de documentación, pero no emite documentos fiscales.

## Identidad visual

- Nombre de producto: **Vafri Almacén**.
- Se conserva el logotipo Vafri proporcionado por el usuario.
- Fondo gris-azul muy claro y tarjetas blancas para favorecer lectura rápida en operación.
- Azul Vafri para navegación, contexto y acciones de proceso; rojo Vafri sólo para acción primaria y prioridad crítica.
- Verde, ámbar y rojo se reservan para estados semánticos y siempre se acompañan de texto; el color no será el único indicador.
- La navegación principal usa icono y etiqueta: **Inicio**, **Recepciones**, **Transferencias**, **Inventario** y **Más**.

## Pantallas y flujo

### 1. Acceso de empleado

Se muestra una entrada común de portal con número de empleado y PIN. Para el demo, un usuario de almacén inicia una sesión simulada. La futura PWA obtendrá identidad, rol y permisos desde Odoo.

### 2. Inicio operativo

El tablero se filtra por CEDIS activo y prioriza el trabajo del turno:

- recepciones abiertas;
- transferencias por preparar en orden FIFO;
- transferencias en tránsito;
- diferencias que exigen resolución;
- existencias críticas;
- estado de conexión.

Cada elemento lleva a su operación correspondiente, sin mostrar información fiscal ni de razón social.

### 3. Recepciones

El almacenista crea o abre una recepción de proveedor o de transferencia entre CEDIS. La captura tiene tres momentos:

1. recepción física del producto;
2. conteo/validación contra la cantidad esperada;
3. liberación a existencia disponible.

Cada línea muestra código y nombre de producto, esperado, recibido y diferencia. Una diferencia requiere motivo y resolución visible antes de liberar la recepción. La búsqueda por nombre/código estará disponible desde el inicio; un botón de escaneo de código de barras se muestra como posibilidad opcional y no será requisito operativo hasta que se confirme hardware, cámara y simbología.

### 4. Inventario

Permite consultar por CEDIS o almacén móvil: disponible, reservado, en tránsito, diferencias, ubicación y movimientos recientes. No se habilitan ajustes de inventario irrestrictos en el mockup; cualquier diferencia procede desde su recepción o reconteo trazable.

### 5. Transferencias y cola FIFO

El almacenista prepara salidas desde un CEDIS hacia un almacén móvil o hacia una solicitud de distribuidor.

- Las solicitudes de distribuidor se ordenan FIFO: primero acumuladas de semanas previas y luego nuevas.
- La preparación reserva cantidades disponibles; no selecciona razón social ni fecha y no descuenta definitivamente el inventario para la cola fiscal.
- La transferencia se envía a lista de asignación para que Atención a Clientes resuelva razón social y fecha.
- En cualquier vista de Almacén, el detalle fiscal se expresa sólo como estado: **pendiente de asignación** o **asignación confirmada**, sin revelar ni editar razón social ni fecha. Una asignación confirmada habilita su procesamiento operativo posterior, que queda fuera del detalle fiscal del portal.

### 6. Carga a almacén móvil y aceptación del chofer

Para una transferencia de CEDIS a móvil se usa doble confirmación:

1. **Preparando**: el almacenista cuenta, registra y reserva la carga.
2. **Pendiente de aceptación del chofer**: el chofer revisa desde su aplicación móvil.
3. Si acepta, la carga queda **validada y pendiente de documentación**.
4. Cuando la documentación de traslado aplica y está vigente, queda **salida autorizada**; el almacenista puede liberar la unidad.
5. Si el chofer rechaza por diferencia, pasa a **reconteo requerido**. No se emite documentación, no se autoriza salida y no se confirma el traslado.

El mockup autocontenido incluirá una respuesta recibida del chofer —aceptar o rechazar— identificada como simulación de su aplicación móvil. No será una pantalla ni autenticación real de chofer dentro del Portal Almacenista. El inventario de la unidad se actualiza solamente cuando se confirma la transferencia de salida; el inventario de la unidad disminuye posteriormente conforme el chofer vende o entrega desde su app.

## Estados y reglas inviolables

| Caso | Regla demostrable |
| --- | --- |
| Sin conexión | Bloquear captura y mostrar que se requiere internet; no crear cola local. |
| Diferencia de recepción | Exigir motivo antes de permitir liberar existencias. |
| Transferencia FIFO | Mostrar solicitudes previas antes de solicitudes nuevas. |
| Reserva a distribuidor | Mantenerla pendiente o confirmada para asignación; Almacén no elige razón social ni fecha. |
| Rechazo del chofer | Regresar a reconteo sin documento ni salida autorizada. |
| Aceptación del chofer | No permite salida hasta que la documentación requerida sea válida. |
| Salida autorizada | Confirmar transferencia al almacén móvil y registrar movimiento trazable. Puede mostrar sólo documentación pendiente/válida, nunca datos fiscales. |
| Existencias | No permitir preparar una cantidad superior a lo disponible. |

## Datos de demostración

- CEDIS Morelia y CEDIS Uruapan.
- Móvil 01, Móvil 02 y Móvil 03 asociados a rutas/choferes de demostración.
- Productos del catálogo suministrado por Vafri, incluyendo `10026 / 11016`, `1005A`, `1005B` y `1005P`, con existencias y precios de demo.
- Proveedor, solicitudes FIFO, recepciones, diferencias, empleados y referencias ficticios pero plausibles.

## Arquitectura objetivo de la PWA

La siguiente implementación, fuera de este mockup, será una PWA React/TypeScript conectada a Odoo.sh:

- autenticación de número de empleado + PIN;
- API/módulo Odoo personalizado como fuente de verdad de usuarios, permisos, inventario y transiciones;
- validación de permisos y reglas en servidor, no sólo en cliente;
- bitácora de usuario, marca temporal, producto, cantidades y cambio de estado;
- interfaz instalable pero online-only;
- contrato para escaneo de códigos opcional, sin hacerlo obligatorio.

Subgerencia será un portal distinto, con las mismas vistas de Gerencia, sin permisos de escritura y con autorización para exportar, descargar y compartir reportes. No forma parte de la implementación de este mockup.

## Exclusiones

- Sin conexión real a Odoo, autenticación real, API, base de datos, timbrado CFDI, Carta Porte, cámara, escáner, impresión o integración de hardware.
- Sin cambios al núcleo estándar de inventario multiempresa de Odoo.
- Sin diseño detallado de los otros cinco portales en este subproyecto.
- Sin definición final de hardware ni simbología de código de barras.

## Verificación del mockup

Las pruebas automatizadas y revisión manual deberán demostrar:

1. Inicio de sesión de empleado y navegación por módulos.
2. Priorización de recepciones, diferencias y FIFO en el tablero.
3. Conteo y diferencia de recepción antes de liberar inventario.
4. Consulta de disponible, reservado, tránsito y movimiento.
5. Reserva de una transferencia sin exposición de razón social ni fecha.
6. Secuencia de aceptación/rechazo del chofer y reconteo.
7. Bloqueo de salida sin documentación requerida y autorización tras documentación válida.
8. Bloqueo de captura cuando el demo indica falta de conexión.
9. Búsqueda de producto y presencia opcional de escaneo.
