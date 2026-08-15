# Vafri Subgerencia — Diseño del mockup navegable PWA

**Fecha:** 2026-08-14  
**Estado:** Aprobado para implementación

## Objetivo

Crear un mockup navegable del **Portal de Subgerencia** de Vafri como referencia UX para una futura PWA React/TypeScript conectada a Odoo.sh. Es una vista ejecutiva con el mismo alcance de consulta de Gerencia, pero sin permisos de escritura ni de resolución.

## Rol y límites

Subgerencia puede consultar los mismos KPIs, filtros, alertas, evidencia de solicitudes, autorizaciones y bitácoras que Gerencia. Puede exportar y compartir reportes sólo como demostración dentro del mockup.

Subgerencia no puede aprobar, rechazar, comentar, modificar solicitudes, registrar correcciones, ejecutar ventas, alterar inventario, aplicar cobros, timbrar, asignar fiscalidad, preparar cargas ni cambiar rutas. Cada detalle de autorización debe hacer visible que su resolución corresponde exclusivamente a Gerencia.

El acceso es con número de empleado/PIN administrados por Odoo. El portal es desktop-first y responsivo, requiere conexión y no tiene cola local.

## Pantallas y navegación

Navegación: **Inicio**, **Alertas**, **Autorizaciones**, **Reportes** y **Más**.

### 1. Acceso

Login de demostración por número de empleado y PIN. Debe aceptar únicamente el rol Subgerencia y conservar logo Vafri, estado de conexión, etiquetas accesibles y foco determinista.

### 2. Inicio ejecutivo

Muestra los mismos filtros de Gerencia —periodo, CEDIS y ruta— y cuatro indicadores: ventas/cobranza, crédito/vencido, cargas e inventario, y avance de rutas. Una banda persistente azul comunica **Modo consulta: decisiones exclusivas de Gerencia**.

### 3. Alertas

Lista riesgos priorizados con texto y detalle: documentos 60+, diferencias de carga, ruta atrasada, cobro pendiente y solicitud pendiente de autorización. Los filtros deben limitar la lista y no puede mantenerse abierto un detalle fuera del filtro activo.

### 4. Autorizaciones (consulta)

Cuatro bandejas de sólo lectura: Crédito, Ruta, Cargas y Razón social fiscal. Cada una muestra el contexto mínimo, solicitante, motivo, evidencia, estatus y bitácora completa. No muestra textarea ni botones Aprobar/Rechazar; un bloque con icono de candado informa que sólo Gerencia puede resolverla.

### 5. Reportes

Genera los mismos cuatro resúmenes filtrados: ventas/cobranza, crédito, cargas y rutas. `Exportar` y `Compartir` son demostrativos: no descargan ni transmiten datos. Cada acción registra actor, fecha/hora, filtros, nombre normalizado con ruta y resumen en una bitácora visible.

### 6. Más

Muestra perfil, alcance de permisos, estado/conmutador de conexión y ayuda. Explica que el portal consulta información en línea y no conserva acciones para envío posterior.

## Reglas demostrables

| Caso | Regla |
| --- | --- |
| Alcance | Subgerencia visualiza el mismo contexto ejecutivo que Gerencia. |
| Solo lectura | No existen API/handlers ni controles que decidan, comenten o muten una autorización. |
| Autorizaciones | Cada detalle conserva contexto, evidencia y bitácora, con aviso explícito de decisión exclusiva de Gerencia. |
| Filtros | Periodo/CEDIS/ruta recalculan KPIs, alertas y reportes; no se conserva selección fuera del filtro. |
| Reportes | Exportar/compartir produce sólo resultado y bitácora demo, sin archivos, red ni persistencia. |
| Sin conexión | Bloquea exportar/compartir con mensaje visible y no hay cola local. El conmutador de demo sigue disponible. |

## Identidad visual y accesibilidad

- Fondo claro; azul Vafri para navegación, consulta y el distintivo de solo lectura; rojo sólo para alertas críticas.
- Estados acompañados de texto y semántica, nunca sólo color.
- Controles de mínimo 44 px, foco visible, un solo landmark `main` y detalles programáticamente enfocables.
- Escritorio con bandeja y detalle contextual a partir de 900 px; 2 columnas desde 600 px y una columna desde 320 px.

## Datos demo y exclusiones

Usar datos ficticios coherentes con refaccionarias, talleres, rutas y CEDIS ya demostrados en Gerencia. Sin integración real con Odoo, API, base de datos, archivos, red, mensajería o compartir externo. Sin mutaciones de los dominios operativos o fiscales.

## Arquitectura objetivo

La futura PWA React/TypeScript consulta Odoo.sh en tiempo real. Odoo y módulos personalizados resuelven identidad, rol, permisos y la fuente de verdad. El backend debe impedir toda mutación de Subgerencia; el mockup únicamente representa esa restricción en cliente y sirve para validar la UX.
