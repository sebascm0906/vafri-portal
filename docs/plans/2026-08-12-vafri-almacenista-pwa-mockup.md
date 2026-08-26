# Vafri Almacén PWA Mockup Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Build a self-contained, interactive Vafri Almacén HTML mockup that validates the connected PWA workflow for two CEDIS, three mobile warehouses, receipts, FIFO reservations, and driver-accepted transfers.

**Architecture:** Create a new standalone HTML prototype beside the existing sales-route mockup. Its inline JavaScript owns deterministic demo state and renders each screen from small screen functions; DOM events transition only through explicit actions. A Node `node:test` harness executes the embedded script in a VM and asserts rendered states and server-like business constraints without needing a browser or dependencies.

**Tech Stack:** Semantic HTML, CSS custom properties, vanilla JavaScript, inline accessible SVG icons, Node.js `node:test`, `node:vm`.

---

## File structure

- Create: `mockups/vafri-almacen.html` - Full interactive PWA mockup, styles, demo data, state machine, and responsive layout.
- Create: `tests/vafri-almacen.test.mjs` - VM-based interaction and markup regression tests for the mockup.
- Modify: `.gitignore` only if `.superpowers/` is not already ignored; do not add or modify any generated brainstorm companion files.

No existing route mockup code will be changed. Both mockups remain independently openable through `file://`.

### Task 1: Create the PWA shell, shared employee entry, and Vafri design system

**Files:**
- Create: `tests/vafri-almacen.test.mjs`
- Create: `mockups/vafri-almacen.html`

- [ ] **Step 1: Write the failing shell and access tests**

Create a VM loader equivalent to `tests/vafri-ruta.test.mjs`, adapted for `../mockups/vafri-almacen.html`. The fake `document.querySelector` must support `#app` and the login template's Vafri logo via `template.content.querySelector('img')`.

Add tests that assert:

```js
test('Vafri Almacén provides employee entry and operational screens', async () => {
  const html = await readFile(mockupPath, 'utf8');
  for (const expected of [
    'Número de empleado', 'PIN', 'Ingresar al almacén',
    'data-screen="login"', 'data-screen="home"',
    'data-screen="receipts"', 'data-screen="transfers"',
    'data-screen="inventory"', 'renderScreen',
  ]) assert.ok(html.includes(expected));
});

test('login takes a warehouse employee to the operational dashboard', async () => {
  const runtime = await createAppRuntime();
  runtime.listeners.click(eventFor({ action: 'login' }));
  assert.equal(runtime.state.screen, 'home');
  assert.match(runtime.app.innerHTML, /Buen día, Carlos/);
});
```

- [ ] **Step 2: Run the targeted tests to verify they fail**

Run: `node --test tests/vafri-almacen.test.mjs`

Expected: FAIL because `mockups/vafri-almacen.html` does not exist.

- [ ] **Step 3: Implement the application shell and design tokens**

Create one complete `mockups/vafri-almacen.html` document. Reuse only the supplied Vafri logo as an embedded data URL from the existing route mockup; do not request external resources.

Implement:

```js
const state = {
  screen: 'login',
  employee: { number: '3107', name: 'Carlos Ramírez', role: 'Almacenista' },
  connected: true,
  activeWarehouse: 'cedis-morelia',
  // receipts, transfers, products and movement log are added in later tasks
};

function renderScreen(screenName) {
  state.screen = screenName;
  app.innerHTML = screens[screenName]();
  app.querySelector('[autofocus]')?.focus();
}
```

Use CSS variables: `--vafri-blue: #173a75`, `--vafri-red: #e62a32`, a pale blue-gray page background, white cards, and semantic green/amber/red status colors. Include a compact Vafri Almacén header, persistent connection chip, and five-button bottom navigation with inline `aria-hidden="true"` SVG and text labels: Inicio, Recepciones, Transferencias, Inventario, Más. Do not use black card backgrounds.

The login form contains number of employee and PIN inputs, but demo login always opens the warehouse role. State clearly that employee and permissions will come from Odoo in production.

- [ ] **Step 4: Run the targeted tests to verify they pass**

Run: `node --test tests/vafri-almacen.test.mjs`

Expected: PASS for both shell tests.

- [ ] **Step 5: Commit the shell**

```bash
git add mockups/vafri-almacen.html tests/vafri-almacen.test.mjs
git commit -m "feat: add almacenista PWA mockup shell"
```

### Task 2: Implement dashboard priorities, warehouse visibility, and inventory consultation

**Files:**
- Modify: `tests/vafri-almacen.test.mjs`
- Modify: `mockups/vafri-almacen.html`

- [ ] **Step 1: Write failing tests for operating inventory views**

Add demo inventory with CEDIS Morelia, CEDIS Uruapan, and Móvil 01–03. Include products `10026 / 11016`, `1005A`, `1005B`, and `1005P`, with explicit `available`, `reserved`, and `inTransit` values.

```js
test('dashboard prioritizes FIFO, active receipts, differences, and critical stock', async () => {
  const runtime = await createAppRuntime();
  runtime.renderScreen('home');
  for (const label of ['Prioridad FIFO', 'Recepciones abiertas', 'diferencias por resolver', 'Stock crítico']) {
    assert.match(runtime.app.innerHTML, new RegExp(label));
  }
});

test('inventory shows operational stock without fiscal-company fields', async () => {
  const runtime = await createAppRuntime();
  runtime.renderScreen('inventory');
  assert.match(runtime.app.innerHTML, /Disponible/);
  assert.match(runtime.app.innerHTML, /Reservado/);
  assert.match(runtime.app.innerHTML, /En tránsito/);
  assert.doesNotMatch(runtime.app.innerHTML, /Razón social|Fecha fiscal/);
});

test('warehouse selector changes the visible operational warehouse', async () => {
  const runtime = await createAppRuntime();
  runtime.listeners.click(eventFor({ action: 'warehouse', warehouse: 'cedis-uruapan' }));
  assert.equal(runtime.state.activeWarehouse, 'cedis-uruapan');
});
```

- [ ] **Step 2: Run the inventory tests to verify they fail**

Run: `node --test tests/vafri-almacen.test.mjs --test-name-pattern "dashboard|inventory|warehouse selector"`

Expected: FAIL for missing dashboard inventory content and warehouse action.

- [ ] **Step 3: Implement dashboard and inventory renderers**

Add `homeScreen()` and `inventoryScreen()` with warehouse context controlled by `state.activeWarehouse`. The home renderer must summarize overdue FIFO tasks, open receipts, unresolved differences, transfers in transit, and low stock. Inventory rows show the product code/name, available, reserved, transit, storage location and latest movement. Use status tags with labels, not color alone.

Create shared helpers:

```js
function stockFor(productId, warehouseId) { /* return copied demo balance */ }
function availableFor(productId, warehouseId) {
  const stock = stockFor(productId, warehouseId);
  return stock.available - stock.reserved;
}
function warehouseLabel(id) { /* CEDIS Morelia, CEDIS Uruapan, Móvil 01–03 */ }
```

Do not show company, customer fiscal name, fiscal date, XML/UUID, or other fiscal detail in any warehouse view.

- [ ] **Step 4: Run the inventory tests to verify they pass**

Run: `node --test tests/vafri-almacen.test.mjs --test-name-pattern "dashboard|inventory|warehouse selector"`

Expected: PASS.

- [ ] **Step 5: Commit dashboard and inventory**

```bash
git add mockups/vafri-almacen.html tests/vafri-almacen.test.mjs
git commit -m "feat: add warehouse dashboard and inventory views"
```

### Task 3: Implement supplier/CEDIS receipts and controlled difference release

**Files:**
- Modify: `tests/vafri-almacen.test.mjs`
- Modify: `mockups/vafri-almacen.html`

- [ ] **Step 1: Write failing tests for receipt validation**

Use a demo receipt `REC-1028` from `Autopartes del Bajío` and a CEDIS-to-CEDIS receipt. Model each line with `expected`, `received`, and `differenceReason`.

```js
test('receipt with a difference cannot release stock without a reason', async () => {
  const runtime = await createAppRuntime();
  runtime.state.screen = 'receipt-detail';
  runtime.listeners.click(eventFor({ action: 'release-receipt', receipt: 'REC-1028' }));
  assert.equal(runtime.state.receipts[0].status, 'counting');
  assert.match(runtime.app.innerHTML, /motivo/);
});

test('reasoned receipt release adds received quantities to available stock', async () => {
  const runtime = await createAppRuntime();
  const before = runtime.state.stock['cedis-morelia']['1005A'].available;
  runtime.listeners.input(inputFor({ field: 'difference-reason', receipt: 'REC-1028', product: '1005A' }, 'Faltante confirmado por proveedor'));
  runtime.listeners.click(eventFor({ action: 'release-receipt', receipt: 'REC-1028' }));
  assert.equal(runtime.state.receipts[0].status, 'released');
  assert.equal(runtime.state.stock['cedis-morelia']['1005A'].available, before + 20);
});

test('a released receipt cannot add inventory a second time', async () => {
  const runtime = await createAppRuntime();
  const before = runtime.state.stock['cedis-morelia']['1005A'].available;
  runtime.listeners.input(inputFor({ field: 'difference-reason', receipt: 'REC-1028', product: '1005A' }, 'Faltante confirmado por proveedor'));
  runtime.listeners.click(eventFor({ action: 'release-receipt', receipt: 'REC-1028' }));
  runtime.listeners.click(eventFor({ action: 'release-receipt', receipt: 'REC-1028' }));
  assert.equal(runtime.state.stock['cedis-morelia']['1005A'].available, before + 20);
  assert.match(runtime.app.innerHTML, /ya fue liberada/);
});

test('receipt supports search and marks barcode scan as optional', async () => {
  const runtime = await createAppRuntime();
  runtime.renderScreen('receipt-detail');
  assert.match(runtime.app.innerHTML, /Buscar por nombre o código/);
  assert.match(runtime.app.innerHTML, /Escanear código \(opcional\)/);
});
```

- [ ] **Step 2: Run receipt tests to verify they fail**

Run: `node --test tests/vafri-almacen.test.mjs --test-name-pattern "receipt"`

Expected: FAIL because receipt state and release guard are not implemented.

- [ ] **Step 3: Implement receipt list, detail, and release guard**

Render a receipt list with supplier/CEDIS source, destination, status, and outstanding differences. The receipt detail must provide expected-vs-received line items and a reason field for any mismatch. Keep counts integer and non-negative.

Extend the VM test harness to store both `click` and `input` listeners, and add `inputFor(dataset, value)` so these assertions exercise the rendered field events rather than direct test-state mutation.

Implement only one transition helper:

```js
function releaseReceipt(receipt) {
  if (receipt.status !== 'counting') return { ok: false, message: 'Esta recepción ya fue liberada.' };
  const unresolved = receipt.lines.some((line) => line.expected !== line.received && !line.differenceReason?.trim());
  if (unresolved) return { ok: false, message: 'Registra un motivo para cada diferencia antes de liberar.' };
  receipt.lines.forEach((line) => { state.stock[receipt.destination][line.productId].available += line.received; });
  receipt.status = 'released';
  state.movements.unshift({ type: 'Recepción liberada', reference: receipt.id, at: 'Hoy, 09:42' });
  return { ok: true };
}
```

The optional barcode button only exposes a demo message; it must not require camera access or block manual search.

- [ ] **Step 4: Run receipt tests to verify they pass**

Run: `node --test tests/vafri-almacen.test.mjs --test-name-pattern "receipt"`

Expected: PASS.

- [ ] **Step 5: Commit receipt controls**

```bash
git add mockups/vafri-almacen.html tests/vafri-almacen.test.mjs
git commit -m "feat: add controlled warehouse receipts"
```

### Task 4: Implement FIFO reservations and driver-accepted mobile transfer state machine

**Files:**
- Modify: `tests/vafri-almacen.test.mjs`
- Modify: `mockups/vafri-almacen.html`

- [ ] **Step 1: Write failing tests for FIFO and transfer transitions**

Seed two distributor requests, one dated last week and one dated today, plus one CEDIS Morelia → Móvil 02 transfer. The transfer begins `preparing` with each requested quantity within available stock.

```js
test('distributor requests appear in FIFO order without fiscal identity details', async () => {
  const runtime = await createAppRuntime();
  runtime.renderScreen('transfers');
  const older = runtime.app.innerHTML.indexOf('SOL-014');
  const newer = runtime.app.innerHTML.indexOf('SOL-021');
  assert.ok(older >= 0 && newer > older);
  assert.doesNotMatch(runtime.app.innerHTML, /Razón social|Fecha fiscal/);
});

test('FIFO distributor preparation reserves stock and hands off a fiscal-neutral assignment request', async () => {
  const runtime = await createAppRuntime();
  const before = runtime.state.stock['cedis-morelia']['1005B'].reserved;
  runtime.listeners.click(eventFor({ action: 'prepare-distributor', request: 'SOL-014' }));
  const request = runtime.state.distributorRequests[0];
  assert.equal(request.status, 'assignment-pending');
  assert.equal(runtime.state.stock['cedis-morelia']['1005B'].reserved, before + request.lines[0].quantity);
  assert.match(runtime.app.innerHTML, /Enviada a lista de asignación/);
  assert.doesNotMatch(runtime.app.innerHTML, /Razón social|Fecha fiscal/);
});

test('transfer cannot reserve more than operational stock', async () => {
  const runtime = await createAppRuntime();
  runtime.state.transfers[0].lines[0].quantity = 999;
  runtime.listeners.click(eventFor({ action: 'submit-driver-review', transfer: 'TFM-0248' }));
  assert.equal(runtime.state.transfers[0].status, 'preparing');
  assert.match(runtime.app.innerHTML, /existencia disponible/);
});

test('preparing a mobile load reserves stock and a rejection releases exactly that reservation', async () => {
  const runtime = await createAppRuntime();
  const before = runtime.state.stock['cedis-morelia']['10026 / 11016'].reserved;
  runtime.listeners.click(eventFor({ action: 'submit-driver-review', transfer: 'TFM-0248' }));
  assert.equal(runtime.state.stock['cedis-morelia']['10026 / 11016'].reserved, before + 12);
  runtime.listeners.click(eventFor({ action: 'driver-reject', transfer: 'TFM-0248' }));
  assert.equal(runtime.state.transfers[0].status, 'recount-required');
  assert.equal(runtime.state.stock['cedis-morelia']['10026 / 11016'].reserved, before);
});

test('driver rejection requires recount and neither documents nor transfers stock', async () => {
  const runtime = await createAppRuntime();
  runtime.listeners.click(eventFor({ action: 'submit-driver-review', transfer: 'TFM-0248' }));
  runtime.listeners.click(eventFor({ action: 'driver-reject', transfer: 'TFM-0248' }));
  assert.equal(runtime.state.transfers[0].status, 'recount-required');
  assert.equal(runtime.state.transfers[0].documentStatus, 'not-requested');
});

test('driver rejection requires a traceable recount before the load can be submitted again', async () => {
  const runtime = await createAppRuntime();
  runtime.listeners.click(eventFor({ action: 'submit-driver-review', transfer: 'TFM-0248' }));
  runtime.listeners.click(eventFor({ action: 'driver-reject', transfer: 'TFM-0248' }));
  runtime.listeners.click(eventFor({ action: 'complete-recount', transfer: 'TFM-0248' }));
  assert.equal(runtime.state.transfers[0].status, 'preparing');
  assert.match(runtime.state.movements[0].type, /Reconteo/);
  runtime.listeners.click(eventFor({ action: 'submit-driver-review', transfer: 'TFM-0248' }));
  assert.equal(runtime.state.transfers[0].status, 'driver-review');
});

test('accepted transfer is blocked until documentation is valid, then moves stock to mobile', async () => {
  const runtime = await createAppRuntime();
  const sourceBefore = runtime.state.stock['cedis-morelia']['10026 / 11016'].available;
  const mobileBefore = runtime.state.stock['mobile-02']['10026 / 11016'].available;
  runtime.listeners.click(eventFor({ action: 'submit-driver-review', transfer: 'TFM-0248' }));
  runtime.listeners.click(eventFor({ action: 'driver-accept', transfer: 'TFM-0248' }));
  runtime.listeners.click(eventFor({ action: 'authorize-departure', transfer: 'TFM-0248' }));
  assert.equal(runtime.state.transfers[0].status, 'documentation-pending');
  runtime.listeners.click(eventFor({ action: 'mark-document-valid', transfer: 'TFM-0248' }));
  runtime.listeners.click(eventFor({ action: 'authorize-departure', transfer: 'TFM-0248' }));
  assert.equal(runtime.state.transfers[0].status, 'departed');
  assert.equal(runtime.state.stock['cedis-morelia']['10026 / 11016'].available, sourceBefore - 12);
  assert.equal(runtime.state.stock['cedis-morelia']['10026 / 11016'].reserved, 0);
  assert.equal(runtime.state.stock['mobile-02']['10026 / 11016'].available, mobileBefore + 12);
});
```

- [ ] **Step 2: Run transfer tests to verify they fail**

Run: `node --test tests/vafri-almacen.test.mjs --test-name-pattern "distributor|transfer|driver|preparing"`

Expected: FAIL because FIFO requests and transfer transitions are absent.

- [ ] **Step 3: Implement explicit transfer transitions and screens**

Add `transfersScreen()` and `transferDetailScreen()`. It must show distributor requests in FIFO order and only their operational state (ready, assignment pending, assignment confirmed); never fiscal name or date. A ready request exposes **“Preparar y enviar a lista de asignación”**. Its `prepareDistributor(request)` helper validates every requested quantity with `availableFor()`, increments source `reserved` exactly once, changes status to `assignment-pending`, and appends a movement/audit item such as `Reserva para lista de asignación · SOL-014`. The handoff is visible as **“Enviada a lista de asignación”**; there is no screen, action, or data field to select fiscal company or date. Seed a separate pre-existing `assignment-confirmed` request only to demonstrate the later state without letting the warehouse user perform fiscal assignment.

The mobile load exposes a clearly labelled **“Respuesta simulada del chofer”** with Accept and Reject controls; it is not a driver login or a hidden second portal. After a rejection, render the **“Registrar reconteo”** control. `completeRecount(transfer)` records a `Reconteo requerido` movement with transfer reference and timestamp, changes the transfer back to `preparing`, and requires it to be submitted again for driver review before it can be accepted.

Implement a single validated action helper with these allowed transitions:

```js
const allowed = {
  preparing: ['driver-review'],
  'driver-review': ['documentation-pending', 'recount-required'],
  'documentation-pending': ['departure-authorized'],
  'departure-authorized': ['departed'],
  'recount-required': ['preparing'],
};
```

On `submit-driver-review`, first check every requested quantity against `availableFor()` and then add each quantity exactly once to the source's `reserved` balance; persist `transfer.reserved = true` to prevent a second review action from reserving again. Use these UI states in order: **Preparando** → **Pendiente de aceptación del chofer** → **Validada, pendiente de documentación** → **Documentación válida · salida autorizada** → **En tránsito**. In the demo, `mark-document-valid` simulates fiscal/system confirmation, changes the state to `departure-authorized`, and displays only “Documentación de traslado: válida”; never render a company, reason social, date, UUID, XML, or Carta Porte fields.

On rejection, subtract each line's quantity from source `reserved`, clear `transfer.reserved`, set `recount-required`, and do not mutate mobile stock. On departure, atomically subtract source `available`, subtract source `reserved`, and add destination `available` exactly once; set `transfer.moved = true` and reject repeated departure events.

- [ ] **Step 4: Run transfer tests to verify they pass**

Run: `node --test tests/vafri-almacen.test.mjs --test-name-pattern "distributor|transfer|driver|preparing"`

Expected: PASS.

- [ ] **Step 5: Commit FIFO transfers**

```bash
git add mockups/vafri-almacen.html tests/vafri-almacen.test.mjs
git commit -m "feat: add FIFO transfers and driver acceptance"
```

### Task 5: Enforce online-only operation, final accessibility, and regression verification

**Files:**
- Modify: `tests/vafri-almacen.test.mjs`
- Modify: `mockups/vafri-almacen.html`

- [ ] **Step 1: Write failing tests for connectivity and accessibility**

```js
test('offline state blocks mutations without recording a local queue', async () => {
  const runtime = await createAppRuntime();
  runtime.state.connected = false;
  runtime.listeners.click(eventFor({ action: 'release-receipt', receipt: 'REC-1028' }));
  assert.equal(runtime.state.receipts[0].status, 'counting');
  assert.match(runtime.app.innerHTML, /Se requiere conexión para registrar movimientos/);
  assert.equal(runtime.state.operationsQueue, undefined);
});

test('offline state also blocks receipt counts and difference-reason capture', async () => {
  const runtime = await createAppRuntime();
  runtime.state.connected = false;
  const line = runtime.state.receipts[0].lines[1];
  const receivedBefore = line.received;
  runtime.listeners.input(inputFor({ field: 'received', receipt: 'REC-1028', product: '1005A' }, '21'));
  runtime.listeners.input(inputFor({ field: 'difference-reason', receipt: 'REC-1028', product: '1005A' }, 'Conteo manual'));
  assert.equal(line.received, receivedBefore);
  assert.equal(line.differenceReason, '');
  assert.match(runtime.app.innerHTML, /Se requiere conexión para registrar movimientos/);
});

test('offline state blocks distributor reservations and recount completion', async () => {
  const runtime = await createAppRuntime();
  runtime.state.connected = false;
  runtime.state.transfers[0].status = 'recount-required';
  const reservedBefore = runtime.state.stock['cedis-morelia']['1005B'].reserved;
  runtime.listeners.click(eventFor({ action: 'prepare-distributor', request: 'SOL-014' }));
  runtime.listeners.click(eventFor({ action: 'complete-recount', transfer: 'TFM-0248' }));
  assert.equal(runtime.state.distributorRequests[0].status, 'ready');
  assert.equal(runtime.state.stock['cedis-morelia']['1005B'].reserved, reservedBefore);
  assert.equal(runtime.state.transfers[0].status, 'recount-required');
});

test('navigation exposes text labels with inline accessible icons', async () => {
  const runtime = await createAppRuntime();
  runtime.renderScreen('home');
  for (const label of ['Inicio', 'Recepciones', 'Transferencias', 'Inventario', 'Más']) {
    assert.match(runtime.app.innerHTML, new RegExp(`data-nav="[^"]+"[^>]*>[\\s\\S]*?<svg[^>]*aria-hidden="true"[\\s\\S]*?${label}`));
  }
});
```

- [ ] **Step 2: Run the targeted tests to verify they fail**

Run: `node --test tests/vafri-almacen.test.mjs --test-name-pattern "offline|navigation"`

Expected: FAIL until all mutation controls have the connectivity guard and full nav icons exist.

- [ ] **Step 3: Add central connection guard and final UI polish**

Route each state-changing event through:

```js
function requireConnection() {
  if (state.connected) return true;
  state.notice = 'Se requiere conexión para registrar movimientos. Revisa tu red e inténtalo de nuevo.';
  renderScreen(state.screen);
  return false;
}
```

Apply it to every state mutation: receipt quantity input, difference-reason input, receipt release, distributor preparation/reservation, transfer submission, driver simulation response, recount completion, document simulation, and departure authorization. Add a connection toggle in Más for the demo only, explain “PWA operativa con conexión obligatoria”, and confirm that no `operationsQueue`, `localStorage`, service-worker queue, or sync action is introduced.

Finish responsive CSS for narrow phone width and desktop preview, preserve 44px minimum control touch targets, use meaningful `aria-label`s for action buttons, and show notices via `role="status"`.

- [ ] **Step 4: Run full automated verification**

Run: `node --test tests/vafri-almacen.test.mjs && node --test tests/vafri-ruta.test.mjs && git diff --check`

Expected: all Almacén and Ruta tests PASS; no whitespace errors.

- [ ] **Step 5: Manually verify in a browser**

Open `mockups/vafri-almacen.html` and exercise:

1. Employee login and every navigation item.
2. Warehouse selector and low-stock view.
3. Receipt release blocked without a reason, then allowed with a reason.
4. FIFO request list without fiscal fields.
5. Driver reject → recount, then accept → valid document → departure.
6. Offline toggle blocks every mutation without a queue.
7. Narrow mobile width and desktop width for clipping or overlapping actions.

- [ ] **Step 6: Commit final safeguards**

```bash
git add mockups/vafri-almacen.html tests/vafri-almacen.test.mjs
git commit -m "feat: finalize almacenista PWA mockup"
```
