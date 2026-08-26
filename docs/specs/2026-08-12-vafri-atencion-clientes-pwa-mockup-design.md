# Vafri Atención a Clientes — Diseño del mockup navegable PWA

**Fecha:** 2026-08-12  
**Estado:** Aprobado por el usuario

## Objetivo

Crear un mockup navegable del **Portal de Atención a Clientes** de Vafri. Será la referencia UX para una futura PWA React/TypeScript conectada a Odoo.sh y módulos personalizados. Este entregable valida flujos, responsabilidades y reglas; no integra Odoo ni procesa operaciones reales.

## Rol y límites

Atención a Clientes centraliza la relación con el cliente: consultas, preventas para su siguiente visita, agenda y excepciones de ruta, urgencias por paquetería, datos de cliente, altas enviadas por vendedores y definición fiscal posterior.

No prepara físicamente carga, no ajusta inventario, no reserva ni descuenta existencias, y no aplica precios ni descuentos. Esas responsabilidades pertenecen, respectivamente, a Almacén y al vendedor.

El portal forma parte de la familia PWA de Vafri junto con Atención a Clientes, Contabilidad, Distribuidores, Almacenista, Gerencia y Subgerencia. Todos usarán acceso con número de empleado y PIN, administrados desde Odoo. Este portal se diseñará desktop-first y será responsivo para tablet y móvil. Requiere conexión a internet; no tendrá cola local.

## Identidad visual

- Nombre de producto: **Vafri Atención a Clientes**.
- Se usa el logotipo Vafri proporcionado por el usuario y el sistema visual aprobado para Almacén: fondo claro, azul Vafri para contexto/navegación y rojo Vafri para acciones principales o prioridades reales.
- Escritorio primero: espacio de trabajo amplio, bandejas y ficha de cliente legibles en dos columnas cuando el ancho lo permita.
- Los controles conservan un objetivo táctil mínimo de 44 px y los estados se comunican con texto, no sólo color.
- Navegación propuesta: **Inicio**, **Clientes**, **Preventas**, **Altas** y **Más**.

## Pantallas y flujo

### 1. Acceso de empleado

El acceso común solicita número de empleado y PIN. El mockup inicia una sesión de Atención a Clientes con credenciales de demostración. En producción, Odoo resuelve empleado, rol y permisos.

### 2. Inicio operativo

El tablero prioriza:

- solicitudes de alta enviadas por vendedores;
- preventas registradas para próximas visitas;
- cambios excepcionales de día o secuencia de ruta;
- urgencias con salida directa desde CEDIS por paquetería;
- solicitudes pendientes de que el cliente defina si requiere factura.

Cada prioridad abre su flujo asociado.

### 3. Búsqueda y ficha única de cliente

Se puede buscar por nombre, teléfono o código. La ficha reúne contacto, datos fiscales, historial, compras, próxima visita, secuencia de ruta, preventas abiertas, urgencias y estado de crédito.

Atención a Clientes puede corregir datos de contacto y fiscales de clientes existentes.

### 4. Preventa para siguiente visita

Una preventa registra únicamente:

- cliente;
- productos y cantidades solicitadas;
- siguiente visita programada;
- tipo de entrega: ruta móvil, entrega directa desde CEDIS o paquetería.

Para una entrega normal por ruta, el día y la secuencia provienen del calendario del cliente. La preventa queda como **solicitud pendiente**: no reserva ni descuenta inventario y no muestra precios ni permite descuentos. Las preventas alimentan cargas sugeridas por chofer, ruta y fecha; el Portal Almacenista puede agregar producto adicional si hay existencia y el chofer acepta o rechaza la carga completa.

### 5. Agenda y cambios excepcionales

Atención a Clientes puede cambiar excepcionalmente el día de visita o la secuencia de un cliente. El cambio debe exigir motivo, quedar trazable y reflejar el nuevo impacto en la ruta.

### 6. Urgencia por paquetería

Una urgencia se programa como salida directa desde CEDIS por paquetería. Se vincula con el cliente y con su siguiente visita programada para dejar claro que el vendedor realiza el cobro durante esa visita posterior. La urgencia no altera la secuencia normal de ruta salvo cambio explícito de Atención a Clientes.

### 7. Definición fiscal posterior

Al crear una preventa no se elige compañía fiscal ni se asigna razón social. Cuando el cliente confirma si requiere factura, Atención a Clientes registra **con factura** o **sin factura** y, cuando corresponde, asigna la razón social de documentación.

El mockup muestra el estado de esta definición, pero no genera CFDI, Carta Porte, UUID, XML ni documentos fiscales reales.

### 8. Solicitudes de alta de cliente

Atención a Clientes revisa las solicitudes de alta capturadas por vendedores. Puede validar información, aprobar o devolver con observaciones.

Al aprobar, el cliente queda **activo inmediatamente**. No tiene línea de crédito habilitada hasta completar tres compras.

### 9. Crédito inicial

Después de la tercera compra, el sistema calcula una propuesta de línea de crédito usando el promedio de los tickets de venta y el historial de pago. Atención a Clientes consulta este estado/propuesta, sin forzar manualmente la línea.

## Reglas demostrables

| Caso | Regla |
| --- | --- |
| Preventa normal | No reserva ni descuenta inventario; no muestra precios ni permite descuentos. |
| Carga sugerida | La preventa aporta sugerencias para ruta/unidad; Almacén prepara, puede añadir stock disponible y el chofer acepta/rechaza. |
| Cambio de ruta | Requiere motivo y conserva una bitácora visible. |
| Urgencia | Se agenda por paquetería desde CEDIS; queda relacionada con la siguiente visita para cobro del vendedor. |
| Definición fiscal | Sólo se registra tras la confirmación del cliente; no se decide al crear la preventa. |
| Alta aprobada | Activa al cliente inmediatamente, con crédito bloqueado. |
| Crédito | Se habilita/calcula sólo tras la tercera compra con promedio de tickets e historial de pago. |
| Sin conexión | Se bloquea la captura y se indica que el portal requiere internet; no existe cola local. |

## Datos de demostración

El mockup usará clientes ficticios realistas del sector: refaccionarias y talleres. Reutiliza códigos de catálogo Vafri `10026 / 11016`, `1005A`, `1005B` y `1005P`, junto con rutas, días de visita, secuencias, empleados, preventas y solicitudes ficticias. No contiene información personal, fiscal o financiera real.

## Arquitectura objetivo

La futura implementación será una PWA React/TypeScript desktop-first, conectada en tiempo real a Odoo.sh:

- Odoo es la fuente de verdad para empleados, roles, clientes, preventas, rutas, solicitudes y transiciones.
- Los módulos personalizados validan en servidor permisos, cambios de secuencia, aprobación de altas, crédito y estados fiscales; el cliente no puede saltar reglas por manipulación de interfaz.
- El contrato de preventa expone sólo productos/cantidades/agenda a Almacén; la reserva y carga física siguen siendo responsabilidad del flujo de almacén.
- Las acciones se auditan con empleado, hora, entidad, estado previo y nuevo, y motivo cuando aplique.

## Exclusiones

- Sin integración real con Odoo, autenticación real, APIs, base de datos, precios, descuentos, cobros, CFDI, Carta Porte, paquetería o mensajería.
- Sin reserva física, carga, aceptación de chofer ni ajuste de inventario dentro de este portal.
- Sin cálculo productivo de crédito: el mockup sólo demuestra sus condiciones y resultado de ejemplo.
- Sin diseño detallado de los demás portales.

## Verificación del mockup

La prueba automatizada y revisión manual deben demostrar:

1. Login de Atención a Clientes y navegación de escritorio/móvil.
2. Prioridades operativas que abren el flujo correspondiente.
3. Búsqueda y ficha de cliente con datos, ruta, visitas y estado de crédito.
4. Preventa sin precios, descuentos ni movimientos de inventario.
5. Cambio excepcional de ruta/secuencia con motivo y bitácora.
6. Urgencia por paquetería ligada a siguiente visita/cobro.
7. Definición fiscal posterior a confirmación del cliente.
8. Aprobación/observación de altas y crédito bloqueado hasta tres compras.
9. Captura bloqueada sin conexión y ausencia de cola local.
