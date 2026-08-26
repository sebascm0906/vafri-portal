# Vafri Ruta Mockup Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Build a self-contained, mobile-first HTML prototype that validates Vafri’s complete route-sales workflow before React Native development.

**Architecture:** One HTML document embeds CSS, JavaScript, and seeded demo data. State is maintained in memory so controls can demonstrate rules without a backend. A Node built-in test reads the HTML to preserve all required screens, labels, and interaction hooks; manual browser checks validate the simulated business flows.

**Tech Stack:** HTML5, CSS3, vanilla JavaScript, Node.js built-in test runner.

---

### Task 1: Establish the mockup shell and regression harness

**Files:**
- Create: `mockups/vafri-ruta.html`
- Create: `tests/vafri-ruta.test.mjs`

- [ ] **Step 1: Write the failing structural test**

Create tests which load `mockups/vafri-ruta.html` and assert it contains `id="app"`, `data-screen="login"`, `data-screen="home"`, `data-screen="route"`, `data-screen="client"`, `data-screen="sale"`, `data-screen="collections"`, `data-screen="inventory"`, `data-screen="new-client"`, and `renderScreen`.

- [ ] **Step 2: Run it and confirm it fails**

Run: `node --test tests/vafri-ruta.test.mjs`  
Expected: FAIL because the mockup does not exist.

- [ ] **Step 3: Create the HTML shell**

Base64-encode the supplied Vafri logo from `/var/folders/15/kxryd4s52dxbzcq344ll65dr0000gn/T/codex-clipboard-60614a18-9d94-46fa-a9c9-8c9005e26259.png` and embed it as a `data:image/png;base64,...` URI in the one-file document. Add Vafri red, corporate blue, light neutral surface, green/yellow/red status tokens, typography, 44px touch targets, `#app`, screen templates and `renderScreen`; do not create external runtime assets.

- [ ] **Step 4: Run the test and commit**

Run: `node --test tests/vafri-ruta.test.mjs`  
Expected: PASS.

```bash
git add mockups/vafri-ruta.html tests/vafri-ruta.test.mjs
git commit -m "feat: add Vafri Ruta mockup shell"
```

### Task 2: Implement entry, dashboard, navigation, and route sequence

**Files:**
- Modify: `mockups/vafri-ruta.html`
- Modify: `tests/vafri-ruta.test.mjs`

- [ ] **Step 1: Add a failing test for entry and route controls**

Assert the document contains `Número de vendedor`, `PIN`, `Iniciar ruta`, `Siguiente parada`, `Inicio`, `Ruta`, `Inventario`, `Clientes`, `Más`, and `Pendientes por sincronizar`.

- [ ] **Step 2: Run the test and confirm it fails**

Run: `node --test tests/vafri-ruta.test.mjs`  
Expected: FAIL until the UI labels and controls are implemented.

- [ ] **Step 3: Implement login, dashboard, and route state**

Seed a seller, five sequential customers, route metrics, inventory summary, and connection state. Login opens the dashboard and includes a non-functional “¿Necesitas ayuda?” support affordance. Bottom navigation changes views. Dashboard shows route progress, sales/cobros, stock summary and queue counter. Route lists numbered stops with customer, address, ETA and explicit credit-state text, plus an illustrative map and next-stop action. Opening a stop selects that customer. The **Clientes** tab renders a searchable list of all seeded customers and opens the same client detail; **Más** renders the seller profile, connection state, pending-queue entry point and support entry point.

- [ ] **Step 4: Verify and commit**

Run: `node --test tests/vafri-ruta.test.mjs`  
Expected: PASS.

Manually open `mockups/vafri-ruta.html`: login must reach Inicio, tabs must change views, and a stop must open its customer.

```bash
git add mockups/vafri-ruta.html tests/vafri-ruta.test.mjs
git commit -m "feat: add route dashboard and navigation"
```

### Task 3: Implement credit controls and sales

**Files:**
- Modify: `mockups/vafri-ruta.html`
- Modify: `tests/vafri-ruta.test.mjs`

- [ ] **Step 1: Add a failing test for sales guardrails**

Assert `Al corriente`, `Atención`, `Venta bloqueada`, `19%`, `Nueva venta`, `Cobrar saldo`, `Sin existencias suficientes`, and `data-credit-status` exist.

- [ ] **Step 2: Run the test and confirm it fails**

Run: `node --test tests/vafri-ruta.test.mjs`  
Expected: FAIL until credit and cart interactions are implemented.

- [ ] **Step 3: Implement client detail, price list, and cart**

Show contact, balance, overdue-document count, an actionable state-of-account panel listing seeded past-due notes, and a “Registrar visita” action that marks the selected route stop as visited in memory. Green is sale enabled, yellow is sale enabled with a 30–60-day warning, and red is “Venta bloqueada · +60 días” with New Sale unavailable and Collect emphasized. Render a client-specific autoparts price list and cart from stock. Quantity cannot exceed stock; discount cannot exceed double 10% / 19% effective; show price, discount, remaining allowance, subtotal and total. Sale entry cannot open for red credit.

- [ ] **Step 4: Verify and commit**

Run: `node --test tests/vafri-ruta.test.mjs`  
Expected: PASS.

Manual checks: add stock for a green customer; attempt a quantity above stock; cap a discount at 19%; select red customer and confirm only collection remains available.

```bash
git add mockups/vafri-ruta.html tests/vafri-ruta.test.mjs
git commit -m "feat: add credit-aware sales flow"
```

### Task 4: Implement delivery, signature, printing, and collections

**Files:**
- Modify: `mockups/vafri-ruta.html`
- Modify: `tests/vafri-ruta.test.mjs`

- [ ] **Step 1: Add a failing test for receipt and payment features**

Assert `Firma de recepción`, `Impresora portátil`, `Efectivo`, `Transferencia`, `Referencia de transferencia`, `Comprobante`, and `Venta confirmada` exist.

- [ ] **Step 2: Run the test and confirm it fails**

Run: `node --test tests/vafri-ruta.test.mjs`  
Expected: FAIL.

- [ ] **Step 3: Implement confirmation and payment state changes**

After sale confirmation, decrement the quantity of every sold product from in-memory inventory before showing the delivery summary, and make the updated count visible in the inventory view. Render an interactive signature-pad simulation and printer statuses Lista, Impresa and En cola. Create a collection list of past-due notes; collect amount and select cash or transfer. Show a required transfer-reference field only for transfer. Confirmation shows a method-specific receipt and updates in-memory balance and dashboard metrics.

- [ ] **Step 4: Verify and commit**

Run: `node --test tests/vafri-ruta.test.mjs`  
Expected: PASS.

Manual checks: sign, mark printer Imprimida, confirm a sold product’s inventory falls by its sold quantity, complete cash payment, block transfer without reference, complete transfer with reference, and inspect the correct receipt.

```bash
git add mockups/vafri-ruta.html tests/vafri-ruta.test.mjs
git commit -m "feat: add delivery signatures and collections"
```

### Task 5: Implement inventory, received loads, and customer applications

**Files:**
- Modify: `mockups/vafri-ruta.html`
- Modify: `tests/vafri-ruta.test.mjs`

- [ ] **Step 1: Add a failing test for inventory and onboarding**

Assert `Recibir carga`, `Reportar diferencia`, `Solicitud de alta`, `RFC`, `Ubicación`, `Evidencia`, and `En revisión` exist.

- [ ] **Step 2: Run the test and confirm it fails**

Run: `node --test tests/vafri-ruta.test.mjs`  
Expected: FAIL.

- [ ] **Step 3: Implement inventory and application flows**

List quantities and low-stock markers. Load receipt accepts product quantities, allows a difference note and increases seeded inventory after confirmation. Customer onboarding captures business, contact, RFC, address, location, proposed price list and an evidence placeholder. Submission switches only the request to En revisión; it must not add a route customer.

- [ ] **Step 4: Verify and commit**

Run: `node --test tests/vafri-ruta.test.mjs`  
Expected: PASS.

Manual checks: receive a load and inspect updated stock; report a difference; complete the required application fields and verify En revisión.

```bash
git add mockups/vafri-ruta.html tests/vafri-ruta.test.mjs
git commit -m "feat: add inventory loads and client requests"
```

### Task 6: Implement offline queue and finish visual verification

**Files:**
- Modify: `mockups/vafri-ruta.html`
- Modify: `tests/vafri-ruta.test.mjs`

- [ ] **Step 1: Add a failing test for offline behavior**

Assert `Sin conexión`, `En cola`, `Pendientes por sincronizar`, `Sincronizar ahora`, and `Conectado` exist.

- [ ] **Step 2: Run the test and confirm it fails**

Run: `node --test tests/vafri-ruta.test.mjs`  
Expected: FAIL.

- [ ] **Step 3: Implement the queue simulation**

Add a connectivity toggle. While offline, confirmed sales, collections, load receipts and applications append to an in-memory pending queue and expose an En cola status. On reconnect, Sincronizar ahora drains the queue and updates statuses. Printer En cola remains independently visible.

- [ ] **Step 4: Run full validation and commit**

Run: `node --test tests/vafri-ruta.test.mjs`  
Expected: PASS.

At 390px and desktop width, manually exercise every destination, control and restriction: red credit, 19% cap, stock cap, payment types, signature/printing, application status, offline queue, reconnection and queue drain. Fix only defects found.

```bash
git add mockups/vafri-ruta.html tests/vafri-ruta.test.mjs
git commit -m "feat: add offline queue simulation"
```
