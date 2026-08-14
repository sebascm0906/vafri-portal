# Vafri Atención a Clientes PWA Mockup Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Construir un mockup HTML navegable, desktop-first y responsivo para el Portal de Atención a Clientes de Vafri que valide preventas, rutas, urgencias, fiscal, altas y crédito sin ejecutar operaciones reales.

**Architecture:** Un único documento HTML autocontenido conservará el patrón ya usado en Almacén: datos ficticios en memoria, un objeto de estado explícito, renderizado por pantallas y manejadores delegados en `#app`. Las reglas de negocio se expresarán en funciones pequeñas y probables para que la prueba Node/VM pueda ejercitar cada transición sin navegador ni backend. El archivo de prueba verificará la interfaz y los estados; Odoo queda explícitamente fuera del mockup y será la futura fuente de verdad.

**Tech Stack:** HTML5, CSS3 responsivo, JavaScript sin dependencias, `node --test`, `vm` de Node.js.

---

## Estructura de archivos

```text
mockups/
  vafri-atencion-clientes.html      # Mockup autocontenido, datos demo, pantallas y reglas UX.
tests/
  vafri-atencion-clientes.test.mjs  # Pruebas Node/VM de navegación y transiciones demostrables.
docs/superpowers/specs/
  2026-08-12-vafri-atencion-clientes-pwa-mockup-design.md  # Alcance aprobado; sólo referencia.
```

No se modificará `mockups/vafri-almacen.html`: Atención a Clientes sólo genera solicitudes pendientes y no debe asumir carga física, aceptación de chofer o existencias.

### Task 1: Base del portal, acceso y espacio de trabajo responsivo

**Files:**
- Create: `mockups/vafri-atencion-clientes.html`
- Create: `tests/vafri-atencion-clientes.test.mjs`

- [ ] **Step 1: Escribir la prueba fallida del acceso y la estructura inicial**

  Crear un cargador VM equivalente al de `tests/vafri-almacen.test.mjs` que obtenga `window.__atencionTestApi`. Probar que el HTML contiene el nombre del portal, campos `Número de empleado` y `PIN`, y que `login('4102', '5081')` lleva el estado a `screen: 'home'` con rol `Atención a Clientes`; comprobar que un PIN incorrecto conserva la pantalla de acceso y expone un error.

- [ ] **Step 2: Ejecutar la prueba para confirmar que falla**

  Run: `node --test tests/vafri-atencion-clientes.test.mjs`

  Expected: FAIL porque el mockup y la API de prueba aún no existen.

- [ ] **Step 3: Implementar el cascarón mínimo navegable**

  En `mockups/vafri-atencion-clientes.html`, crear:

  ```js
  const state = {
    connected: true,
    screen: 'login',
    employee: null,
    notice: '',
    selectedClientId: 'CLI-101'
  };

  function login(employeeNumber, pin) {
    if (employeeNumber !== '4102' || pin !== '5081') {
      state.notice = 'Verifica tu número de empleado y PIN.';
      return false;
    }
    state.employee = { number: '4102', name: 'Andrea Ruiz', role: 'Atención a Clientes' };
    state.screen = 'home';
    state.notice = '';
    render();
    return true;
  }
  ```

  Reutilizar la cadena `data:image/...` del logotipo Vafri ya embebido en `mockups/vafri-almacen.html`; renderizarla como `<img class="brand-logo" alt="Vafri Ceramic">`, nunca como HTML inyectado. Añadir encabezado, indicador `Conectado`, navegación `Inicio`, `Clientes`, `Preventas`, `Altas`, `Más`, renderizado seguro de texto dinámico y etiquetas accesibles. Empezar con estilos móviles y, en `@media (min-width: 900px)`, convertir el área interior en una superficie de trabajo de hasta 1440 px con navegación lateral o superior y dos columnas disponibles. Todos los botones y campos deben medir al menos 44 px de alto.

  Exponer sólo los helpers necesarios para pruebas:

  ```js
  window.__atencionTestApi = { state, login, navigate, renderScreen };
  ```

- [ ] **Step 4: Ejecutar la prueba para confirmar que pasa**

  Run: `node --test tests/vafri-atencion-clientes.test.mjs`

  Expected: PASS para login válido/inválido y la base de navegación.

- [ ] **Step 5: Commit**

  ```bash
  git add mockups/vafri-atencion-clientes.html tests/vafri-atencion-clientes.test.mjs
  git commit -m "feat: add atención clientes PWA shell"
  ```

### Task 2: Clientes, búsqueda y ficha única con agenda y crédito

**Files:**
- Modify: `mockups/vafri-atencion-clientes.html`
- Modify: `tests/vafri-atencion-clientes.test.mjs`

- [ ] **Step 1: Escribir pruebas fallidas de búsqueda y ficha**

  Agregar pruebas que carguen clientes ficticios de refacciones/talleres y confirmen que `searchClients('frenos')` encuentra `Refaccionaria Frenos del Centro`, que la consulta por teléfono y código también funciona, y que `openClient('CLI-101')` renderiza contacto, datos fiscales, compras, próxima visita, día, secuencia, preventas, urgencias y crédito. Incluir una búsqueda con caracteres HTML y comprobar que aparece como texto, no como marcado inyectado.

- [ ] **Step 2: Ejecutar la prueba para confirmar que falla**

  Run: `node --test tests/vafri-atencion-clientes.test.mjs`

  Expected: FAIL porque aún no existe catálogo de clientes ni ficha.

- [ ] **Step 3: Implementar datos y vistas de clientes**

  Añadir una fuente en memoria, por ejemplo:

  ```js
  const clients = [
    {
      id: 'CLI-101', code: 'RC-014', name: 'Refaccionaria Frenos del Centro',
      phone: '443 201 4488', route: 'Ruta Centro 14', visitDay: 'Martes', sequence: 3,
      nextVisit: '19 ago · 10:30', purchases: [1240, 1680], paymentHistory: 'Al corriente',
      credit: { status: 'Bloqueado hasta la 3.ª compra', purchasesNeeded: 1 },
      contact: {}, fiscal: {}, preSales: [], urgencies: []
    }
  ];
  ```

  Implementar `escapeHtml`, `searchClients(query)`, `openClient(id)` y una ficha de dos columnas en escritorio: identidad/agenda y actividad/estado. Incluir un formulario pequeño de corrección de datos de contacto/fiscales con guardado sólo en memoria y bitácora de edición; no presentar compañías fiscales ni decisión de factura en esta vista por defecto. Mostrar una sección `Actividad reciente` que lea de `state.auditTrail` y presente empleado, hora, entidad, estado previo/nuevo y motivo cuando exista.

- [ ] **Step 4: Ejecutar la prueba para confirmar que pasa**

  Run: `node --test tests/vafri-atencion-clientes.test.mjs`

  Expected: PASS para búsqueda por tres claves, ficha completa y escape de texto.

- [ ] **Step 5: Commit**

  ```bash
  git add mockups/vafri-atencion-clientes.html tests/vafri-atencion-clientes.test.mjs
  git commit -m "feat: add atención clientes client profiles"
  ```

### Task 3: Preventas pendientes y decisión fiscal posterior

**Files:**
- Modify: `mockups/vafri-atencion-clientes.html`
- Modify: `tests/vafri-atencion-clientes.test.mjs`

- [ ] **Step 1: Escribir pruebas fallidas de preventa**

  Probar que `createPreSale` recibe únicamente cliente, líneas `{ productCode, quantity }` y tipo de entrega; para `ruta-movil` copia la próxima visita programada del cliente y genera `status: 'Solicitud pendiente'`. Guardar una instantánea de las existencias demo (si se incluye una lista sólo informativa) y comprobar que la preventa no la modifica. Verificar que el HTML no contiene controles ni etiquetas de precio o descuento dentro de la pantalla de preventas.

  Probar también que una preventa nueva parte con `fiscalStatus: 'Pendiente de confirmación del cliente'`, y que sólo después de `recordFiscalDecision(id, 'con-factura', 'Vafri Comercial, S.A. de C.V.')` muestra razón social. La decisión `sin-factura` debe finalizar sin razón social.

- [ ] **Step 2: Ejecutar la prueba para confirmar que falla**

  Run: `node --test tests/vafri-atencion-clientes.test.mjs`

  Expected: FAIL porque no existe el flujo de preventa ni la decisión fiscal.

- [ ] **Step 3: Implementar las pantallas Preventas y detalle fiscal**

  Crear catálogo informativo de productos Vafri `10026 / 11016`, `1005A`, `1005B`, `1005P`, selector de cantidades y tres entregas: `Ruta móvil`, `Directo desde CEDIS`, `Paquetería`. Implementar:

  ```js
  function createPreSale({ clientId, lines, deliveryType }) {
    const client = findClient(clientId);
    if (!client || !lines.length || lines.some(line => Number(line.quantity) <= 0)) return null;
    const sale = {
      id: nextId('PRE'), clientId, lines: lines.map(normalizeLine), deliveryType,
      requestedVisit: client.nextVisit,
      status: 'Solicitud pendiente',
      fiscalStatus: 'Pendiente de confirmación del cliente',
      fiscalEntity: null
    };
    state.preSales.unshift(sale);
    audit('preventa_creada', sale.id, 'Solicitud pendiente');
    return sale;
  }
  ```

  El resumen debe decir expresamente `Sin reserva ni descuento de inventario` y `Carga sugerida para Almacén`, sin controles de carga física, precio ni descuento. La interfaz de definición fiscal sólo puede abrirse desde una preventa existente pendiente y debe pedir confirmación del cliente antes de habilitar la decisión.

- [ ] **Step 4: Ejecutar la prueba para confirmar que pasa**

  Run: `node --test tests/vafri-atencion-clientes.test.mjs`

  Expected: PASS para solicitud pendiente, ausencia de precios/descuentos, existencias inalteradas y fiscal posterior.

- [ ] **Step 5: Commit**

  ```bash
  git add mockups/vafri-atencion-clientes.html tests/vafri-atencion-clientes.test.mjs
  git commit -m "feat: add atención clientes preventas workflow"
  ```

### Task 4: Excepciones de agenda y urgencias por paquetería

**Files:**
- Modify: `mockups/vafri-atencion-clientes.html`
- Modify: `tests/vafri-atencion-clientes.test.mjs`

- [ ] **Step 1: Escribir pruebas fallidas de cambio de ruta y urgencia**

  Probar que `requestRouteChange` rechaza una petición sin motivo, y que con motivo cambia día/secuencia, agrega una bitácora con estado previo/nuevo, empleado y motivo. Probar que `createUrgency` produce una salida `Directo desde CEDIS · Paquetería`, conserva el día y secuencia normales del cliente y registra `Cobro en próxima visita: <nextVisit>`.

- [ ] **Step 2: Ejecutar la prueba para confirmar que falla**

  Run: `node --test tests/vafri-atencion-clientes.test.mjs`

  Expected: FAIL porque no hay transiciones de agenda ni urgencia.

- [ ] **Step 3: Implementar vistas y reglas de excepción**

  Añadir al perfil y tablero formularios para día/secuencia excepcional y para urgencia. Implementar:

  ```js
  function requestRouteChange({ clientId, visitDay, sequence, reason }) {
    if (!reason.trim() || !visitDay || !Number.isInteger(Number(sequence))) return null;
    const client = findClient(clientId);
    const previous = { visitDay: client.visitDay, sequence: client.sequence };
    client.visitDay = visitDay;
    client.sequence = Number(sequence);
    const entry = audit('cambio_ruta', clientId, { previous, next: { visitDay, sequence: client.sequence }, reason });
    return entry;
  }

  function createUrgency({ clientId, lines }) {
    const client = findClient(clientId);
    const urgency = { id: nextId('URG'), clientId, lines: lines.map(normalizeLine),
      channel: 'Directo desde CEDIS · Paquetería', collectionVisit: client.nextVisit,
      routeSnapshot: { visitDay: client.visitDay, sequence: client.sequence } };
    state.urgencies.unshift(urgency);
    audit('urgencia_creada', urgency.id, urgency.channel);
    return urgency;
  }
  ```

  Mostrar las excepciones y urgencias como bandejas del Inicio. No cambiar ruta ni secuencia dentro de `createUrgency`.

- [ ] **Step 4: Ejecutar la prueba para confirmar que pasa**

  Run: `node --test tests/vafri-atencion-clientes.test.mjs`

  Expected: PASS para motivo obligatorio, bitácora y urgencia sin mutar la agenda.

- [ ] **Step 5: Commit**

  ```bash
  git add mockups/vafri-atencion-clientes.html tests/vafri-atencion-clientes.test.mjs
  git commit -m "feat: add atención clientes route exceptions"
  ```

### Task 5: Altas de vendedor y propuesta de crédito de sólo consulta

**Files:**
- Modify: `mockups/vafri-atencion-clientes.html`
- Modify: `tests/vafri-atencion-clientes.test.mjs`

- [ ] **Step 1: Escribir pruebas fallidas de altas y crédito**

  Crear una solicitud demo `ALT-203` remitida por un vendedor. Probar que `approveApplication('ALT-203')` activa al cliente inmediatamente y deja `credit.status === 'Bloqueado hasta la 3.ª compra'`. Probar que `returnApplication('ALT-203', '')` falla y que con observación registra `Devuelta con observaciones` y bitácora. Probar que `creditProposal(client)` devuelve `null` antes de tres compras y, al cargar tres tickets y un historial `Al corriente`, devuelve una propuesta basada en su promedio. Confirmar que no existe acción para editar manualmente el monto.

- [ ] **Step 2: Ejecutar la prueba para confirmar que falla**

  Run: `node --test tests/vafri-atencion-clientes.test.mjs`

  Expected: FAIL porque no hay bandeja de altas ni cálculo demostrativo.

- [ ] **Step 3: Implementar Altas y resumen de crédito**

  Agregar pantalla `Altas` con detalle verificable y acciones `Aprobar alta` / `Devolver con observaciones`. Al aprobar, crear el cliente activo sin una línea modificable. Implementar cálculo demostrativo y legible:

  ```js
  function creditProposal(client) {
    if (client.purchases.length < 3 || client.paymentHistory !== 'Al corriente') return null;
    const averageTicket = Math.round(client.purchases.reduce((sum, value) => sum + value, 0) / client.purchases.length);
    return { averageTicket, proposedLimit: averageTicket, reason: 'Promedio de 3 compras e historial al corriente' };
  }
  ```

  Presentar `Propuesta del sistema` como tarjeta de sólo lectura; no incluir input, botón de ajuste o persistencia productiva de línea de crédito.

- [ ] **Step 4: Ejecutar la prueba para confirmar que pasa**

  Run: `node --test tests/vafri-atencion-clientes.test.mjs`

  Expected: PASS para aprobación inmediata, observación obligatoria y propuesta condicionada.

- [ ] **Step 5: Commit**

  ```bash
  git add mockups/vafri-atencion-clientes.html tests/vafri-atencion-clientes.test.mjs
  git commit -m "feat: add atención clientes applications and credit"
  ```

### Task 6: Bloqueo sin conexión, pulido de prioridad y verificación final

**Files:**
- Modify: `mockups/vafri-atencion-clientes.html`
- Modify: `tests/vafri-atencion-clientes.test.mjs`

- [ ] **Step 1: Escribir pruebas fallidas de conexión y límites del portal**

  Añadir una prueba que ponga `state.connected = false` y demuestre que impide crear preventa, registrar decisión fiscal, cambio de ruta, urgencia y decisión de alta; cada acción debe devolver `null`/`false`, no mutar datos y mostrar `Se requiere conexión a internet`. Verificar con una búsqueda de texto que el documento no usa `localStorage`, `indexedDB`, `operationsQueue` ni términos de cola local, y que no expone acciones de inventario/carga/aceptación de chofer.

- [ ] **Step 2: Ejecutar la prueba para confirmar que falla**

  Run: `node --test tests/vafri-atencion-clientes.test.mjs`

  Expected: FAIL porque aún se permiten transiciones desconectadas o no hay guardia común.

- [ ] **Step 3: Centralizar la guardia y completar el tablero**

  Implementar y usar al inicio de cada transición mutante:

  ```js
  function requireConnection() {
    if (state.connected) return true;
    state.notice = 'Se requiere conexión a internet para registrar cambios.';
    render();
    return false;
  }
  ```

  Añadir al encabezado una herramienta de demostración visible, de al menos 44 px, con `data-action="toggle-connection"`, etiqueta accesible `Simular conexión` y texto/ícono `Conectado` o `Sin conexión`; debe cambiar `state.connected`, actualizar la vista y no persistir nada. Completar Inicio con tarjetas que naveguen a altas, preventas, agenda excepcional, urgencias y fiscal pendiente; usar azul para contexto, rojo sólo para prioridades/acciones críticas y texto junto a todo color semántico. Ajustar CSS para 320 px, tablet y escritorio, evitar superposición, y añadir un estado vacío útil a cada bandeja.

- [ ] **Step 4: Ejecutar la suite y revisar manualmente ambos tamaños**

  Run: `node --test tests/vafri-atencion-clientes.test.mjs && node --test tests/vafri-ruta.test.mjs tests/vafri-almacen.test.mjs`

  Expected: PASS en toda la suite, incluido el mockup existente de Ruta y el de Almacén.

  Abrir `mockups/vafri-atencion-clientes.html` en escritorio y reducir el viewport a 375 px; recorrer acceso, búsqueda, preventa, decisión fiscal, excepción, urgencia y alta para confirmar que no hay controles solapados. Usar `Simular conexión` para verificar visualmente el bloqueo y volver a `Conectado` antes de cerrar la revisión.

- [ ] **Step 5: Commit**

  ```bash
  git add mockups/vafri-atencion-clientes.html tests/vafri-atencion-clientes.test.mjs
  git commit -m "feat: finalize atención clientes PWA mockup"
  ```

## Verificación de entrega

1. Ejecutar la suite indicada en Task 6 y conservar la salida PASS.
2. Revisar que una preventa sólo comunica productos/cantidades/agenda a Almacén: nunca reserva, descuenta, prepara ni acepta carga.
3. Confirmar visualmente tanto escritorio como móvil; la prioridad no debe depender sólo del color y los controles no se deben solapar.
4. Antes de declarar finalizado, usar `@superpowers:verification-before-completion` y entregar enlaces absolutos al HTML, la prueba, especificación y este plan.
