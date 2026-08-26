# Vafri Gerencia PWA Mockup Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Crear un mockup PWA navegable de Gerencia para supervisar KPIs y alertas, autorizar excepciones y exportar/compartir reportes demostrativos.

**Architecture:** Un HTML autocontenido conserva datos ficticios en memoria, funciones de cálculo/transición y renderizado por pantallas, siguiendo los portales existentes. Las mutaciones exigen sesión de Gerencia y conexión; `window.__gerenciaTestApi` permite pruebas Node/VM. Odoo será la fuente de verdad futura y los portales de origen ejecutarán las decisiones autorizadas.

**Tech Stack:** HTML5, CSS3 responsivo, JavaScript sin dependencias, Node.js `node --test`, `vm`.

---

## Estructura de archivos

```text
mockups/vafri-gerencia.html
tests/vafri-gerencia.test.mjs
docs/superpowers/specs/2026-08-14-vafri-gerencia-pwa-mockup-design.md
```

No modificar otros portales. Gerencia muestra y decide; no ejecuta ventas, inventario, cargas, timbrado, cobros ni cambios de ruta.

### Task 1: Acceso, cascarón y navegación de Gerencia

**Files:**
- Create: `mockups/vafri-gerencia.html`
- Create: `tests/vafri-gerencia.test.mjs`

- [ ] **Step 1: Escribir prueba fallida**

  Crear loader VM como los otros portales. Probar título `Vafri Gerencia`, campos empleado/PIN, login `6101`/`3814` que abre Inicio con rol Gerencia, y credencial inválida con alerta accesible.

- [ ] **Step 2: Ejecutar para comprobar fallo**

  Run: `node --test tests/vafri-gerencia.test.mjs`

  Expected: FAIL por ausencia de archivos/API.

- [ ] **Step 3: Implementar shell mínimo**

  Crear estado `{ connected: true, screen: 'login', employee: null, notice: '', filters: { period: 'Mes actual', cedis: 'Todos', route: 'Todas' } }`, `login`, `navigate`, `renderScreen`, `escapeHtml`; login válido crea `{ number: '6101', name: 'Lucía Méndez', role: 'Gerencia' }`. Reutilizar el logo data URL de Contabilidad. Incluir nav Inicio/Alertas/Autorizaciones/Reportes/Más, chips de conexión, foco tras navegar, controles ≥44 px, CSS mobile-first y `@media (min-width:900px)` con workspace hasta 1440 px y dos columnas reales. Exponer `{ state, login, navigate, renderScreen }`. La prueba también debe confirmar que no hay una sesión falsa con rol Gerencia antes del login.

- [ ] **Step 4: Ejecutar prueba para pase**

  Run: `node --test tests/vafri-gerencia.test.mjs`

  Expected: PASS.

- [ ] **Step 5: Commit**

  ```bash
  git add mockups/vafri-gerencia.html tests/vafri-gerencia.test.mjs
  git commit -m "feat: add gerencia PWA shell"
  ```

### Task 2: KPIs, filtros y alertas ejecutivas

**Files:**
- Modify: `mockups/vafri-gerencia.html`
- Modify: `tests/vafri-gerencia.test.mjs`

- [ ] **Step 1: Escribir pruebas fallidas**

  Definir datos demo con periodo inicial `Mes actual`, CEDIS `Todos`, ruta `Todas`; probar que `getDashboard(filters)` deriva ventas/cobranza, vencidos/crédito, inventario/cargas y avance rutas. Probar que cambiar periodo, CEDIS o ruta actualiza los valores y alertas. Probar alertas de 60+ días, diferencia de carga, ruta atrasada, cobro pendiente y autorización pendiente, con texto y prioridad.

- [ ] **Step 2: Ejecutar prueba para comprobar fallo**

  Run: `node --test tests/vafri-gerencia.test.mjs`

  Expected: FAIL sin datos/cálculos/filtros.

- [ ] **Step 3: Implementar Inicio y Alertas**

  Añadir `metrics`, `alerts`, `getDashboard`, `getFilteredAlerts`, selectores accesibles y eventos de filtro. Cada alerta debe definir `targetScreen` y, si corresponde, `authorizationId`: 60+ y cobro pendiente abren Alertas con detalle textual; diferencia de carga/ruta atrasada abren su detalle textual; solicitud pendiente abre Autorizaciones con la solicitud seleccionada. Las tarjetas usan `article` con encabezado fuera del botón, estado textual y acción de navegación. Exponer helpers/datos de prueba necesarios.

- [ ] **Step 4: Ejecutar prueba para pase**

  Run: `node --test tests/vafri-gerencia.test.mjs`

  Expected: PASS para filtros, KPIs, alertas y navegación contextual.

- [ ] **Step 5: Commit**

  ```bash
  git add mockups/vafri-gerencia.html tests/vafri-gerencia.test.mjs
  git commit -m "feat: add gerencia dashboard alerts"
  ```

### Task 3: Bandejas y decisiones de autorización auditadas

**Files:**
- Modify: `mockups/vafri-gerencia.html`
- Modify: `tests/vafri-gerencia.test.mjs`

- [ ] **Step 1: Escribir pruebas fallidas**

  Crear solicitudes demo `AUT-CR-01`, `AUT-RT-01`, `AUT-CA-01`, `AUT-FI-01` para crédito/ruta/carga/razón social. Probar campos exactos por detalle: crédito `{ cliente, saldo, antiguedad, historialPago, limiteActual, limitePropuesto, motivo }`; ruta `{ diaActual, secuenciaActual, diaPropuesto, secuenciaPropuesta, ruta, clientesImpactados, motivo, evidencia }`; carga `{ origen, destino, tipoSolicitudCarga, productos, cantidades, disponibilidadInformativa, motivo, evidencia }`, donde `tipoSolicitudCarga` es `Sugerida` o `Especial`; fiscal `{ cliente, asignacionActual, razonSocialPropuesta, tipoFiscal, motivoFiscal, evidencia }`. Probar que `decideAuthorization({ id, decision, comment })` exige `state.employee?.role === 'Gerencia'`, decisión válida y comentario; aprueba/rechaza una vez, no ejecuta la operación origen y crea bitácora con solicitante, motivo, evidencia, actor, `fechaHora` ISO, estado previo/nuevo/comentario. Probar ausencia de sesión, rol no Gerencia y doble decisión sin mutación.

- [ ] **Step 2: Ejecutar prueba para comprobar fallo**

  Run: `node --test tests/vafri-gerencia.test.mjs`

  Expected: FAIL sin bandejas/transición.

- [ ] **Step 3: Implementar Autorizaciones y bitácora visible**

  Añadir `authorizations`, `auditTrail`, `getAuthorization`, `decideAuthorization`. Mantener estados `Pendiente`, `Aprobada`, `Rechazada`. La función debe verificar explícitamente `state.employee?.role === 'Gerencia'`. Renderizar cuatro bandejas, detalle contextual, evidencia escapada, formulario con comentario y panel Historial visible. Sólo actualizar estado de solicitud; nunca saldo, ruta, inventario/carga física ni razón social real. Exponer API para pruebas.

- [ ] **Step 4: Ejecutar prueba para pase**

  Run: `node --test tests/vafri-gerencia.test.mjs`

  Expected: PASS para cuatro contextos, inmutabilidad, auditoría y handlers delegados.

- [ ] **Step 5: Commit**

  ```bash
  git add mockups/vafri-gerencia.html tests/vafri-gerencia.test.mjs
  git commit -m "feat: add gerencia authorization workflow"
  ```

### Task 4: Reportes, exportación y compartir demostrativos

**Files:**
- Modify: `mockups/vafri-gerencia.html`
- Modify: `tests/vafri-gerencia.test.mjs`

- [ ] **Step 1: Escribir pruebas fallidas**

  Probar que `buildReport(filters)` refleja los filtros de Inicio; que `exportReport` y `shareReport` requieren sesión/conexión, generan sólo estado demo con nombre/resumen, no crean archivos, no envían datos ni mutan KPIs. Probar mensajes/resultado visible.

- [ ] **Step 2: Ejecutar prueba para comprobar fallo**

  Run: `node --test tests/vafri-gerencia.test.mjs`

  Expected: FAIL sin reportes/acciones.

- [ ] **Step 3: Implementar Reportes**

  Renderizar resúmenes Ventas/Cobranza, Crédito, Cargas y Rutas con filtros comunes. Implementar `buildReport`, `exportReport`, `shareReport` como objetos/resultados simulados (`Exportación preparada`, `Enlace demostrativo listo`) sin `Blob`, descarga, red ni integración externa. Auditar acciones demo y exponer API.

- [ ] **Step 4: Ejecutar prueba para pase**

  Run: `node --test tests/vafri-gerencia.test.mjs`

  Expected: PASS para filtros comunes y acciones sin side effects reales.

- [ ] **Step 5: Commit**

  ```bash
  git add mockups/vafri-gerencia.html tests/vafri-gerencia.test.mjs
  git commit -m "feat: add gerencia reports"
  ```

### Task 5: Conexión obligatoria, Más y verificación final

**Files:**
- Modify: `mockups/vafri-gerencia.html`
- Modify: `tests/vafri-gerencia.test.mjs`

- [ ] **Step 1: Escribir pruebas fallidas**

  Con `state.connected = false`, verificar que autorizar/rechazar/exportar/compartir retorna null/false, no muta y conserva `Se requiere conexión a internet`. Verificar ausencia de `localStorage`, `indexedDB`, `operationsQueue` y cola local; verificar por API/handlers que no existen creación de ventas, cambio de precios/descuentos, ajuste de inventario/carga física, timbrado, aplicación de cobros, banco o conciliación. No prohibir términos de KPI como `Ventas` o `Cobranza` en el texto de interfaz.

- [ ] **Step 2: Ejecutar prueba para comprobar fallo**

  Run: `node --test tests/vafri-gerencia.test.mjs`

  Expected: FAIL sin guardia/toggle.

- [ ] **Step 3: Implementar guardia y pulido**

  Añadir `requireConnection` primero en toda acción de negocio/demo protegida (`decideAuthorization`, `exportReport`, `shareReport`), pero eximir `toggle-connection` para que pueda restaurar conexión. El toggle usa `data-action="toggle-connection"`, `aria-pressed`, etiqueta Simular conexión y foco restaurado. Implementar Más con perfil, conexión y ayuda. Confirmar controles 44 px, foco visible, estados con texto, tarjetas semánticas y layouts 320/600/900 px sin solape.

- [ ] **Step 4: Ejecutar suite final y revisión manual**

  Run: `node --test tests/vafri-gerencia.test.mjs tests/vafri-contabilidad.test.mjs tests/vafri-atencion-clientes.test.mjs tests/vafri-ruta.test.mjs tests/vafri-almacen.test.mjs`

  Expected: PASS total.

  Abrir `mockups/vafri-gerencia.html`; revisar login, filtros, alerta, los cuatro detalles, decisión, reporte, conexión y Más en escritorio y ancho 375 px.

- [ ] **Step 5: Commit**

  ```bash
  git add mockups/vafri-gerencia.html tests/vafri-gerencia.test.mjs
  git commit -m "feat: finalize gerencia PWA mockup"
  ```

## Verificación de entrega

1. Ejecutar la suite de Task 5 y conservar salida completa.
2. Confirmar que decidir solicitudes no ejecuta ninguna operación del portal de origen.
3. Confirmar que los cuatro tipos muestran su contexto y bitácora visible.
4. Usar `@superpowers:verification-before-completion` antes de declarar finalizado.
