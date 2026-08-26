# Vafri Ruta — Diseño del mockup navegable

**Fecha:** 2026-08-11  
**Estado:** Aprobado por el usuario

## Objetivo

Crear un mockup navegable, en un archivo HTML autocontenido, que valide el flujo operativo completo de una aplicación React Native para vendedores en ruta de Vafri. El prototipo será una referencia visual y funcional para la implementación móvil; no será una app productiva ni tendrá integraciones reales.

## Alcance

El mockup simulará el ciclo del vendedor:

1. Inicio de sesión con número de vendedor y PIN.
2. Inicio del día con resumen de ruta, inventario y operaciones pendientes de sincronización.
3. Ruta de clientes con paradas secuenciadas, progreso y acceso al detalle de cada parada.
4. Consulta del cliente, su lista de precios y estado de cuenta.
5. Venta de productos del inventario de la unidad.
6. Aplicación de descuentos y validaciones de crédito.
7. Confirmación de entrega con firma electrónica e impresión simulada.
8. Cobro de notas pendientes mediante efectivo o transferencia.
9. Consulta de inventario y recepción de cargas de producto.
10. Solicitud de alta de cliente, enviada a revisión.
11. Gestión visible de una cola local cuando no hay conexión.

## Identidad y lenguaje visual

- Nombre de producto: **Vafri Ruta**.
- Se usará el logotipo Vafri proporcionado por el usuario.
- La interfaz usará fondo blanco o gris muy claro, azul corporativo para navegación y acciones informativas, y rojo Vafri para acciones principales y estados críticos.
- Los controles serán amplios, legibles y operables a una mano. Las tarjetas priorizarán información de ruta, crédito, precio, inventario y sincronización.
- Los estados por color siempre incluirán texto y un icono para no depender exclusivamente del color.
- La navegación inferior será: **Inicio**, **Ruta**, **Inventario**, **Clientes** y **Más**.

## Flujo y pantallas

### 1. Login

El vendedor introduce su número y PIN. La pantalla muestra el estado de conexión y acceso al soporte. La sesión se presenta como activa para el demo tras iniciar.

### 2. Inicio del día

Muestra saludo, fecha, número de paradas, ventas y cobros del día, inventario resumido y contador de operaciones en cola. Desde aquí se inicia la ruta o se revisa la sincronización.

### 3. Ruta

Una lista ordenada simula la secuencia de visitas. Cada tarjeta incluye número de parada, nombre del cliente, dirección, hora estimada y condición de crédito. Se incluye una vista de mapa ilustrativa para situar la siguiente visita, sin usar mapas reales.

### 4. Detalle de cliente y crédito

Cada cliente presenta teléfono, ubicación, saldo, documentos pendientes y el semáforo de crédito:

| Condición | Indicador | Regla de venta |
| --- | --- | --- |
| Crédito al corriente | Verde · “Al corriente” | Venta permitida |
| Documentos vencidos de 30 a 60 días | Amarillo · “Atención” | Venta permitida con advertencia |
| Documentos vencidos por más de 60 días | Rojo · “Venta bloqueada” | Nueva venta bloqueada; cobro permitido |

El detalle permite ir a nueva venta, cobrar saldo, consultar el estado de cuenta o registrar una visita. Con crédito rojo, el acceso a venta se muestra bloqueado y el acceso a cobro queda destacado.

### 5. Venta y lista de precios

El catálogo utiliza datos ficticios de autopartes y muestra existencias. Cada cliente utiliza una lista de precios propia; el carrito enseña precio de lista, descuento, cantidad, subtotal y total.

El descuento máximo mostrado y permitido es **doble 10%**, equivalente a un descuento efectivo máximo de **19%**. El prototipo impide subir el descuento por encima de 19% e informa cuánto margen de descuento queda. También impide agregar una cantidad superior a las existencias disponibles.

### 6. Entrega, firma e impresión

Al confirmar una venta, se presenta un resumen de entrega. El receptor firma en un área de firma electrónica simulada. El estado de la impresión de la impresora portátil puede ser “Lista”, “Impresa” o “En cola”; no se conectará a una impresora real.

### 7. Cobros

La sección de cobros lista notas anteriores pendientes. El vendedor selecciona una nota, registra un importe y elige **Efectivo** o **Transferencia**. La transferencia permite capturar una referencia ficticia. La confirmación muestra un comprobante simulado y puede quedar en la cola si no hay conexión.

### 8. Inventario y cargas

Inventario muestra producto, unidades disponibles y nivel de reposición. Recepción de carga permite revisar una lista de productos, aceptar cantidades y reportar una diferencia. Al confirmarse, las existencias simuladas se actualizan.

### 9. Alta de cliente

El vendedor completa una solicitud con datos de negocio, contacto, RFC, dirección, ubicación, lista de precios propuesta y evidencia. Al enviarla, su estado pasa a **En revisión**. La alta no activa inmediatamente al cliente ni implica un alta real.

### 10. Conectividad y cola

La aplicación asume operación conectada. Si una acción se realiza sin red, se conserva localmente y se muestra en una cola de pendientes. El mockup permitirá alternar un estado de “Sin conexión” y simular el envío de pendientes al recuperar la señal.

## Reglas de negocio demostrables

- Las visitas se muestran en una secuencia definida de ruta.
- Una venta requiere inventario suficiente y crédito no bloqueado.
- Crédito rojo bloquea exclusivamente una nueva venta y no el cobro.
- La venta no puede superar 19% de descuento efectivo.
- Las ventas y cargas actualizan el inventario mostrado.
- Las operaciones sin conexión se marcan como pendientes y pueden sincronizarse posteriormente.
- La recepción presenta firma e impresión como pasos visibles.
- Una alta de cliente permanece en revisión después de enviarse.

## Datos de demostración

Se usarán clientes, rutas, saldos, notas, productos, precios, existencias, usuarios y referencias ficticias, pero plausibles para la operación de venta de autopartes. No se incluirán datos personales o financieros reales.

## Exclusiones

- No hay autenticación real, GPS, mapas, APIs, base de datos, cobro electrónico, impresión Bluetooth, captura biométrica ni sincronización real.
- No se implementa una app React Native en este entregable; el HTML servirá para validar el diseño antes de hacerlo.
- No se define autorización adicional de descuentos, ya que el alcance confirmado es únicamente el límite de 19%.

## Verificación del mockup

La revisión manual deberá confirmar que se puede recorrer cada pantalla y que los controles demostrables respetan las reglas: bloqueo por crédito rojo, tope de 19%, límite de inventario, cobros en efectivo/transferencia, firma/impresión simuladas, alta en revisión y cola offline.
