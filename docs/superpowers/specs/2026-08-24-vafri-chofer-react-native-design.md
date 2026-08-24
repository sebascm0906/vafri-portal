# App móvil de choferes Vafri — diseño

**Fecha:** 2026-08-24  
**Estado:** Diseño aprobado por el usuario; pendiente de plan de implementación.

## Objetivo

Construir una aplicación móvil instalada para choferes/vendedores de ruta en **React Native con TypeScript**, para Android e iOS. La aplicación debe permitir realizar el ciclo completo de la ruta aun sin conexión: recibir carga, visitar clientes, vender, cobrar, capturar firma electrónica, imprimir comprobantes y sincronizar con Odoo.sh cuando vuelva la red.

La aplicación sustituirá al mockup de Ruta como producto operativo; el mockup se conserva como referencia de navegación y reglas visibles.

## Alcance confirmado

- Plataformas Android e iOS desde la primera entrega.
- Base técnica: Expo con *development build* y módulos nativos cuando sean necesarios.
- Inicio de sesión mediante número de empleado (capturado por barcode o escritura) y PIN.
- Odoo mantiene un **usuario técnico de servicio** para la integración móvil; no se crean usuarios Odoo individuales para cada chofer.
- El usuario técnico no expone ni distribuye su contraseña en la aplicación. Los endpoints móviles personalizados validan empleado, PIN, dispositivo, rol y ruta dentro de Odoo.
- La bitácora conserva siempre el empleado real que realizó cada operación, además del contexto técnico de integración.
- Tras una autenticación en línea válida, un chofer puede reabrir su turno sin señal en el mismo dispositivo mediante sesión local protegida.
- Los productos se agregan mediante búsqueda por nombre/código; la cámara para escanear productos queda fuera de la primera versión.
- La impresora objetivo es una **MP210 genérica** por Bluetooth, con comandos ESC/POS.
- La app funcionará offline con los datos sincronizados previamente. Las operaciones offline se conservan en cola local y se sincronizan al recuperar conexión.
- Si Odoo detecta conflicto de crédito o inventario, la operación no se borra: queda como **Requiere revisión**, con todos sus datos y evidencias disponibles para el portal responsable.

## Reglas de negocio heredadas

- Crédito: 0–29 días verde; 30–59 amarillo y venta habilitada; 60+ rojo y venta bloqueada. El crédito inicial se mantiene bloqueado hasta la tercera compra; después depende del promedio de compra y del historial al corriente.
- Descuentos: el vendedor determina el descuento y su límite máximo es **doble 10% = 19%**.
- Cobros: efectivo o transferencia. Transferencia requiere referencia.
- Rutas: los clientes tienen día de visita y secuencia. Una urgencia sale de CEDIS por paquetería y el vendedor cobra en la siguiente visita.
- Cargas: el chofer acepta o rechaza la carga por cantidades. Rechazar una diferencia exige reconteo obligatorio de Almacén antes de salida, transferencia o documentación autorizada; no existe atajo desde Ruta.
- La decisión fiscal no se toma desde la app de ruta: se conserva el flujo definido para Atención/Contabilidad.

## Arquitectura propuesta

```text
React Native / Expo development build
  ├── Sesión y seguridad
  ├── Datos sincronizados (ruta, clientes, catálogo, listas, carga)
  ├── Flujos de carga, visita, venta, cobro y entrega
  ├── Firma e impresión
  └── Base local + cola de sincronización
                │
                ▼
        API móvil personalizada de Odoo.sh
  ├── autenticación del empleado y del dispositivo
  ├── validación de permisos y reglas sensibles
  ├── aplicación idempotente de operaciones
  └── confirmación, rechazo o envío a revisión
```

La app se organizará por dominios con interfaces explícitas:

| Módulo | Responsabilidad | Dependencias principales |
| --- | --- | --- |
| Sesión | Barcode/número de empleado, PIN, sesión protegida y cierre | API móvil, almacenamiento seguro |
| Datos operativos | Foto local de ruta, clientes, precios, saldos, catálogo y carga | API móvil, base local |
| Carga | Aceptar/rechazar cantidades y evidencias de discrepancia | Datos operativos, cola |
| Visita/venta | Cliente, semáforo, búsqueda de productos, descuento válido, totales y solicitud de alta | Reglas, datos operativos, cola |
| Cobro/entrega | Efectivo/transferencia, referencia, firma y comprobante | Cola, firma, impresora |
| Sincronización | Outbox ordenada, idempotencia, reintentos y conflictos | Base local, API móvil |
| Impresora | Emparejar, probar y enviar comprobantes ESC/POS | Bluetooth nativo, cola de impresión |

## Identidad y sesión

1. La app recibe el número de empleado mediante lector barcode o teclado y solicita PIN.
2. Un endpoint móvil de Odoo valida que el empleado esté activo, tenga rol autorizado y cuente con ruta/carga asignada.
3. Odoo emite sesión limitada al dispositivo y a la operación móvil; la app guarda solamente el material de sesión necesario en almacenamiento seguro del sistema operativo.
4. La sincronización inicial descarga la foto operativa autorizada.
5. En modo offline sólo puede reabrirse una sesión que fue validada previamente en ese mismo dispositivo. Los permisos y asignaciones se revalidan al reconectar.

El usuario técnico de servicio funciona del lado del servidor: la aplicación no tendrá credenciales maestras ni acceso genérico a Odoo.

## Modelo offline y sincronización

La foto operativa local contiene sólo los datos necesarios para trabajar: ruta, clientes autorizados, condiciones de crédito visibles, lista de precios, catálogo buscable, inventario de unidad, carga, documentos pendientes y configuración de impresión.

Cada mutación crea una operación inmutable con UUID, empleado, dispositivo, fecha/hora, tipo, datos de negocio, evidencia asociada y estado:

- `Pendiente`: creada sin conexión o aún no enviada.
- `Enviando`: transferencia en curso.
- `Confirmada`: Odoo aplicó la operación.
- `Requiere revisión`: Odoo detectó crédito, inventario u otra condición que no puede resolver automáticamente.
- `Error recuperable`: puede reintentarse sin volver a capturar el flujo.

El servidor acepta cada UUID una sola vez. Ante repetición responde con el resultado original, evitando ventas o cobros duplicados. El motor reintenta por orden de dependencia, pero una impresión pendiente no bloquea la sincronización de la venta/cobro que la originó.

No se sobrescriben datos locales silenciosamente. Los conflictos de inventario o crédito conservan la operación original y su evidencia para resolución desde **Contabilidad o Gerencia**, según el tipo de excepción.

## Experiencia y navegación

La interfaz parte de la identidad visual y las reglas del mockup `mockups/vafri-ruta.html`, adaptada a gestos y objetivos táctiles móviles.

| Área | Contenido y acciones |
| --- | --- |
| Inicio | Estado de ruta, conexión, pendientes de sincronizar, estado de impresora y alertas relevantes. |
| Ruta | Paradas en secuencia, inicio/final de visita y excepciones permitidas. |
| Carga e inventario | Recepción de carga, aceptación/rechazo por cantidades y consulta de inventario móvil. |
| Clientes | Búsqueda por nombre/código, semáforo, estado de cuenta, venta, cobro y solicitud de alta de cliente para revisión de Atención. |
| Venta/cobro | Productos por búsqueda, precios, descuento dentro del límite, efectivo/transferencia, referencia, firma y comprobante. |
| Más | Sincronización detallada, comprobantes pendientes, Bluetooth MP210, prueba de impresión, perfil y cierre de sesión. |

La app debe expresar por texto y color los estados de conexión, crédito, sincronización y impresión. Todo control interactivo tendrá objetivo táctil mínimo de 44 px y foco/semántica accesibles.

## Firma e impresión

La firma se captura táctilmente y se vincula a la operación local antes de encolarla para sincronización. El comprobante se representa como una carga ESC/POS independiente y persistente. Cuando la operación se realiza sin conexión, se imprime un **comprobante comercial no fiscal**, con folio local, fecha/hora, empleado, cliente y leyenda visible **“Pendiente de sincronización; no es CFDI”**. Sólo Odoo determina después si queda confirmada o requiere revisión; la app no presenta dicho comprobante provisional como documento final.

```text
Venta o cobro registrado localmente → firma capturada → comprobante generado
                                                └→ trabajo de impresión
                                                    ├→ Impreso
                                                    └→ Pendiente de impresión / Reintentar
Sincronización posterior → Confirmada en Odoo / Requiere revisión
```

Un fallo, desconexión o falta de papel de la MP210 no borra ni duplica una venta o cobro. La app debe permitir reconectar, probar y reimprimir un comprobante identificado.

La MP210 genérica debe validarse físicamente al inicio: conexión Bluetooth, comandos ESC/POS, acentos, corte de papel y reimpresión. En Android se prevé Bluetooth clásico/SPP cuando el modelo lo admita. En iOS la impresión directa sólo se habilita si la unidad concreta expone BLE o MFi compatible; si no, se entregará una alternativa explícita sin simular compatibilidad inexistente.

## Manejo de errores y seguridad

- Sin señal: se muestra estado offline y se habilitan sólo datos/acciones disponibles en la foto local.
- Error de API: conserva el evento y ofrece reintento; no vuelve a capturar ni duplica información.
- Conflicto de servidor: conserva evidencia, explica la causa y asigna `Requiere revisión`.
- PIN inválido, empleado inactivo o sin ruta: no permite iniciar operación.
- La foto operativa, cartera, cola, firmas y archivos de evidencia se cifran localmente. Las claves se resguardan con las capacidades seguras del sistema operativo; no se guardan PIN ni credenciales técnicas en texto plano.
- Al cerrar sesión, revocar el dispositivo, reasignarlo o superar la ventana máxima de uso offline sin revalidación en línea (configurable; **7 días por defecto**), se bloquea el acceso operativo. Si no hay operaciones pendientes, se eliminan de forma segura los datos locales de la sesión anterior; si existen, permanecen cifrados y sólo quedan disponibles para sincronización recuperable al volver a validar la sesión, sin permitir nuevas ventas/cobros.
- La API vuelve a validar permisos, crédito, inventario, descuentos y transiciones aunque la app las haya validado localmente.

## Pruebas y criterios de aceptación

- Pruebas unitarias para reglas de crédito, descuentos, importes, estados de cola, idempotencia y selección de flujos.
- Pruebas de integración para sesión, sincronización ordenada, operación offline/online, reintentos y conflictos.
- Pruebas de interfaz para accesibilidad, búsqueda de productos, bloqueo de venta roja, cobro por ambos métodos, firma, estados de impresora y navegación.
- Prueba física de la MP210 en Android y verificación explícita de compatibilidad iOS/BLE/MFi antes de declarar soporte Bluetooth directo en iOS.
- La operación debe poder completar una venta/cobro offline sin perder datos, reconectar sin duplicar registros y dejar las excepciones disponibles para revisión en Odoo.

## Fuera de alcance inicial

- Escaneo de productos con cámara.
- Credenciales Odoo maestras embebidas en el cliente.
- Resolver conflictos sensibles desde la app; sólo se reportan y escalan.
- Decidir la razón social o el timbrado fiscal desde Ruta.
- Garantizar Bluetooth directo de iOS sin validar el modelo físico MP210.

## Riesgos y decisiones pendientes

| Tema | Estado | Acción |
| --- | --- | --- |
| Variantes de MP210 | Pendiente de prueba física | Validar SPP/ESC-POS en Android y BLE/MFi en iOS. |
| API móvil Odoo | Pendiente de diseño detallado | Definir endpoints, token de dispositivo, permisos e idempotencia. |
| Almacenamiento local cifrado | Requisito confirmado; librería pendiente | Elegir solución compatible con Expo development build y plataformas objetivo para datos, firmas y cola. |
| Ubicación/GPS | Fuera de alcance inicial | Evaluar sólo si el negocio requiere evidencia de visita. |
