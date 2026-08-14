# Vafri Contabilidad PWA Mockup Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Construir un mockup HTML navegable, desktop-first y responsivo del Portal de Contabilidad que demuestre validación/aplicación de cobros, timbrado demostrativo, cuentas por cobrar, excepciones fiscales y cortes de efectivo.

**Architecture:** Un documento HTML autocontenido seguirá el patrón de los otros portales: datos ficticios en memoria, un estado explícito, renderizado por pantallas y eventos delegados. Las funciones de transición validarán las reglas de negocio y se expondrán sólo lo necesario mediante `window.__contabilidadTestApi` para pruebas Node/VM. Es una referencia UX; Odoo.sh y módulos personalizados serán la fuente de verdad futura.

**Tech Stack:** HTML5, CSS3 responsivo, JavaScript sin dependencias, Node.js `node --test`, `vm`.

---

## Estructura de archivos

```text
mockups/
  vafri-contabilidad.html             # Portal autocontenido, datos demo, pantallas y reglas.
tests/
  vafri-contabilidad.test.mjs         # Pruebas Node/VM de la interfaz y transiciones.
docs/superpowers/specs/
  2026-08-14-vafri-contabilidad-pwa-mockup-design.md  # Alcance aprobado; referencia.
```

No modificar Ruta, Almacén ni Atención: este portal consume estados demostrativos de ventas/cobros, sin gestionar inventario, carga, ruta, precios ni descuentos.

### Task 1: Cascarón de Contabilidad, acceso y navegación responsiva

**Files:**
- Create: `mockups/vafri-contabilidad.html`
- Create: `tests/vafri-contabilidad.test.mjs`

- [ ] **Step 1: Escribir la prueba fallida del acceso**

  Crear un cargador `vm` como el de `tests/vafri-atencion-clientes.test.mjs`. Verificar nombre `Vafri Contabilidad`, campos `Número de empleado` y `PIN`, login válido `5204`/`1947` que deja `state.screen === 'home'` y empleado con rol `Contabilidad`, y PIN incorrecto que conserva login con error accesible.

- [ ] **Step 2: Ejecutar la prueba y comprobar fallo**

  Run: `node --test tests/vafri-contabilidad.test.mjs`

  Expected: FAIL porque aún no existe mockup ni API.

- [ ] **Step 3: Implementar la base mínima**

  Crear `mockups/vafri-contabilidad.html` con estado `connected`, `screen`, `employee`, `notice` y cliente/documento seleccionado. Reutilizar el `data:image/...` del logo de `mockups/vafri-atencion-clientes.html` como `<img alt="Vafri Ceramic">`. Implementar `login`, `navigate`, `renderScreen`, `escapeHtml` y:

  ```js
  window.__contabilidadTestApi = { state, login, navigate, renderScreen };
  ```

  Añadir navegación Inicio, Cobros, Documentos, Cuentas y Más, chips de conexión derivados de estado y pantallas placeholder. Estilos mobile-first, área de trabajo máximo 1440 px y dos columnas disponibles en `@media (min-width: 900px)`; controles mínimo 44 px, etiquetas y alertas accesibles.

- [ ] **Step 4: Ejecutar la prueba y comprobar pase**

  Run: `node --test tests/vafri-contabilidad.test.mjs`

  Expected: PASS para acceso válido/inválido y navegación base.

- [ ] **Step 5: Commit**

  ```bash
  git add mockups/vafri-contabilidad.html tests/vafri-contabilidad.test.mjs
  git commit -m "feat: add contabilidad PWA shell"
  ```

### Task 2: Clientes, documentos y cuenta por cobrar

**Files:**
- Modify: `mockups/vafri-contabilidad.html`
- Modify: `tests/vafri-contabilidad.test.mjs`

- [ ] **Step 1: Escribir pruebas fallidas de cuenta y semáforo**

  Agregar clientes demo de refaccionarias/talleres y documentos abiertos. Probar búsqueda por nombre/código/teléfono; ficha con saldo, notas/facturas, antigüedad, pagos y bitácora. Verificar semáforo: verde al corriente, amarillo desde 30 hasta 59 días, rojo desde 60 días. Una cuenta roja debe mostrar que bloquea venta.

- [ ] **Step 2: Ejecutar la prueba y comprobar fallo**

  Run: `node --test tests/vafri-contabilidad.test.mjs`

  Expected: FAIL sin catálogo de clientes/documentos ni función de estado.

- [ ] **Step 3: Implementar datos y ficha de cuenta**

  Añadir `clients`, `documents` y `auditTrail` ficticios. Implementar `searchClients`, `openClient`, `getAccountStatus(clientId)` y `getOpenDocuments(clientId)`. `getAccountStatus` debe calcular desde los documentos abiertos, no confiar en texto sembrado:

  ```js
  function getAccountStatus(clientId) {
    const oldestDays = Math.max(0, ...getOpenDocuments(clientId).map(doc => doc.daysOutstanding));
    if (oldestDays >= 60) return { level: 'rojo', label: 'Bloqueado: documento 60+ días' };
    if (oldestDays >= 30) return { level: 'amarillo', label: 'Atención: 30–59 días' };
    return { level: 'verde', label: 'Al corriente' };
  }
  ```

  En Cuentas, mostrar identidad, ruta, razón social S.A. de C.V./RESICO asignada, saldo y documentos; escapar todo valor dinámico. Al terminar cada tarea, ampliar explícitamente `window.__contabilidadTestApi` sólo con las nuevas funciones/datos que las pruebas VM invocan (en esta tarea: `clients`, `documents`, `searchClients`, `openClient`, `getAccountStatus`, `getOpenDocuments`).

- [ ] **Step 4: Ejecutar la prueba y comprobar pase**

  Run: `node --test tests/vafri-contabilidad.test.mjs`

  Expected: PASS para búsqueda, ficha y tres estados de crédito sin traslape.

- [ ] **Step 5: Commit**

  ```bash
  git add mockups/vafri-contabilidad.html tests/vafri-contabilidad.test.mjs
  git commit -m "feat: add contabilidad customer accounts"
  ```

### Task 3: Validación y aplicación trazable de cobros

**Files:**
- Modify: `mockups/vafri-contabilidad.html`
- Modify: `tests/vafri-contabilidad.test.mjs`

- [ ] **Step 1: Escribir pruebas fallidas del ciclo de cobro**

  Crear un cobro `COB-301` pendiente por transferencia y comprobar que no altera saldo/documento. Probar que `validatePayment` falla si faltan referencia o comprobante y que el estado pasa a `Validado` al verificarlos; saldo aún idéntico. Probar `returnPayment(paymentId, observation)` falla sin observación y con texto deja `Devuelto con observación`, no altera saldos y audita. Probar que `applyPayment` sólo acepta un cobro validado, documento abierto del mismo cliente y monto no mayor que el saldo; reduce saldo sin permitir valores negativos y deja `Aplicado` con bitácora. Incluir efectivo `COB-302` para Task 5, sin cerrarlo todavía.

- [ ] **Step 2: Ejecutar la prueba y comprobar fallo**

  Run: `node --test tests/vafri-contabilidad.test.mjs`

  Expected: FAIL porque no hay cobros ni transiciones.

- [ ] **Step 3: Implementar bandeja Cobros y transiciones**

  Implementar `getPayment`, `validatePayment(paymentId)`, `returnPayment(paymentId, observation)` y `applyPayment({ paymentId, documentId })`. Los estados permitidos son `Pendiente de validar` → `Validado` → `Aplicado` o `Pendiente de validar` → `Devuelto con observación`; no omitir estados ni duplicar aplicación. `returnPayment` exige observación y no altera saldos. Sólo `applyPayment` actualiza documento, saldo y semáforo, y debe rechazar documento cerrado, de otro cliente o con saldo menor al importe. Para transferencia exigir `reference` y `proofName`. Auditar empleado, documento, estado previo/nuevo, importe y motivo cuando exista. Exponer estas funciones y `payments` en `window.__contabilidadTestApi`.

- [ ] **Step 4: Ejecutar la prueba y comprobar pase**

  Run: `node --test tests/vafri-contabilidad.test.mjs`

  Expected: PASS para transferencias inválidas, validación sin saldo, aplicación atómica y auditoría.

- [ ] **Step 5: Commit**

  ```bash
  git add mockups/vafri-contabilidad.html tests/vafri-contabilidad.test.mjs
  git commit -m "feat: add contabilidad payment validation"
  ```

### Task 4: Documentos, timbrado demostrativo y excepciones fiscales

**Files:**
- Modify: `mockups/vafri-contabilidad.html`
- Modify: `tests/vafri-contabilidad.test.mjs`

- [ ] **Step 1: Escribir pruebas fallidas de fiscal**

  Probar que `timbrarDocument(documentId)` falla si `invoiceRequested` no fue confirmado; que con confirmación usa S.A. de C.V. asignada por ruta y cambia sólo a `Timbrado` demostrativo, sin UUID/XML. Probar un documento sin factura que muestra su RESICO asignada. Probar que `correctFiscalEntity({ clientId, entityType, entity, reason })` exige motivo, acepta sólo `sociedad` o `resico`, modifica sólo esa asignación y deja razón anterior/nueva, tipo, empleado/hora/motivo en bitácora.

- [ ] **Step 2: Ejecutar la prueba y comprobar fallo**

  Run: `node --test tests/vafri-contabilidad.test.mjs`

  Expected: FAIL porque no existe bandeja fiscal ni transición de timbrado.

- [ ] **Step 3: Implementar Documentos y Excepciones**

  Crear datos de razón S.A. de C.V. y RESICO por ruta. Implementar:

  ```js
  function resolveFiscalEntity(client, invoiceRequested) {
    const assignment = state.fiscalOverrides[client.id] || client.fiscalAssignment;
    return invoiceRequested ? assignment.sociedad : assignment.resico;
  }
  ```

  `timbrarDocument` debe requerir `invoiceRequested === true`, entidad S.A. de C.V. resuelta y documento no timbrado. `correctFiscalEntity` debe clonar la asignación vigente completa, reemplazar exclusivamente `sociedad` o `resico` según `entityType`, guardarla en `state.fiscalOverrides[clientId]` y auditar ambos valores del campo modificado. Crear pantalla de documentos pendientes/timbrados y una pantalla/panel de excepciones. Nunca representar SAT/PAC, CFDI, XML, UUID ni envío real de factura. Exponer `resolveFiscalEntity`, `timbrarDocument`, `correctFiscalEntity` y `fiscalOverrides` en la API de prueba.

- [ ] **Step 4: Ejecutar la prueba y comprobar pase**

  Run: `node --test tests/vafri-contabilidad.test.mjs`

  Expected: PASS para factura confirmada, RESICO sin factura y corrección inmediata auditada.

- [ ] **Step 5: Commit**

  ```bash
  git add mockups/vafri-contabilidad.html tests/vafri-contabilidad.test.mjs
  git commit -m "feat: add contabilidad fiscal documents"
  ```

### Task 5: Cortes de efectivo y diferencias justificadas

**Files:**
- Modify: `mockups/vafri-contabilidad.html`
- Modify: `tests/vafri-contabilidad.test.mjs`

- [ ] **Step 1: Escribir pruebas fallidas de corte**

  Probar que un corte con esperado distinto a recibido no puede cerrarse sin motivo. Probar que `closeCashCut` rechaza importe no finito o negativo sin mutar. Probar que con importe válido y motivo conserva diferencia, cierra una sola vez y enlaza los cobros en efectivo del vendedor. Probar que un corte igual puede cerrar sin motivo; ambos casos crean bitácora.

- [ ] **Step 2: Ejecutar la prueba y comprobar fallo**

  Run: `node --test tests/vafri-contabilidad.test.mjs`

  Expected: FAIL porque no existen cortes ni reglas de diferencias.

- [ ] **Step 3: Implementar Corte de efectivo**

  Añadir `cashCuts` demo y función:

  ```js
  function closeCashCut({ cutId, receivedAmount, reason }) {
    const cut = getCashCut(cutId);
    const received = Number(receivedAmount);
    if (!cut || !Number.isFinite(received) || received < 0 || cut.status === 'Cerrado') return null;
    const difference = received - cut.expectedAmount;
    if (difference !== 0 && !reason.trim()) return null;
    cut.receivedAmount = received;
    cut.difference = difference;
    cut.reason = difference === 0 ? null : reason.trim();
    cut.status = 'Cerrado';
    audit('corte_cerrado', cut.id, { difference, reason: cut.reason });
    return cut;
  }
  ```

  Renderizar esperado, recibido, diferencia, vendedor y cobros asociados; impedir segundo cierre. No crear depósitos ni conciliación bancaria. Exponer `cashCuts` y `closeCashCut` en la API de prueba.

- [ ] **Step 4: Ejecutar la prueba y comprobar pase**

  Run: `node --test tests/vafri-contabilidad.test.mjs`

  Expected: PASS para diferencia con motivo, corte igual y no duplicación.

- [ ] **Step 5: Commit**

  ```bash
  git add mockups/vafri-contabilidad.html tests/vafri-contabilidad.test.mjs
  git commit -m "feat: add contabilidad cash cuts"
  ```

### Task 6: Conexión obligatoria, tablero y verificación final

**Files:**
- Modify: `mockups/vafri-contabilidad.html`
- Modify: `tests/vafri-contabilidad.test.mjs`

- [ ] **Step 1: Escribir pruebas fallidas de conexión y límites**

  Poner `state.connected = false` y verificar que validar/devolver/aplicar cobros, timbrar, corrección fiscal y cerrar corte retornan `null`/`false`, no mutan datos y muestran `Se requiere conexión a internet`. Verificar ausencia de `localStorage`, `indexedDB`, `operationsQueue`, conciliación, banco, inventario, carga, chofer, precio y descuento.

- [ ] **Step 2: Ejecutar la prueba y comprobar fallo**

  Run: `node --test tests/vafri-contabilidad.test.mjs`

  Expected: FAIL porque aún no hay guardia común o control de demostración.

- [ ] **Step 3: Implementar guardia, tablero y pulido**

  Implementar `requireConnection()` al inicio de toda mutación. Añadir control visible con `data-action="toggle-connection"`, etiqueta `Simular conexión`, `aria-pressed` y objetivos 44 px. Completar Inicio con cinco tarjetas navegables y estados vacíos: cobros por validar, documentos por timbrar, cuentas vencidas, excepciones fiscales y cortes pendientes. Asegurar texto junto a estados de color, espacio sin solapes para 320 px/tablet/escritorio, y que los handlers no sustituyan el aviso offline por mensajes de validación.

- [ ] **Step 4: Ejecutar suite y revisión manual**

  Run: `node --test tests/vafri-contabilidad.test.mjs tests/vafri-atencion-clientes.test.mjs tests/vafri-ruta.test.mjs tests/vafri-almacen.test.mjs`

  Expected: PASS en la suite completa.

  Abrir `mockups/vafri-contabilidad.html`; revisar login, cobro transferencia, aplicación, timbrado, excepción fiscal, corte y toggle sin conexión en escritorio y ancho 375 px.

- [ ] **Step 5: Commit**

  ```bash
  git add mockups/vafri-contabilidad.html tests/vafri-contabilidad.test.mjs
  git commit -m "feat: finalize contabilidad PWA mockup"
  ```

## Verificación de entrega

1. Ejecutar la suite de Task 6 y conservar el resultado completo.
2. Confirmar que pagos no cambian saldo antes de `Aplicado` y que ninguna transición fiscal/cobro se ejecuta sin conexión.
3. Confirmar que 60 días se muestra rojo y bloqueado, no amarillo.
4. Antes de declarar terminado, usar `@superpowers:verification-before-completion` y entregar enlaces absolutos al mockup, prueba, especificación y plan.
