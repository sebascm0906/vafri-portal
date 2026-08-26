import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import test from 'node:test';
import vm from 'node:vm';

const mockupPath = new URL('../mockups/vafri-ruta.html', import.meta.url);

async function createAppRuntime() {
  const html = await readFile(mockupPath, 'utf8');
  const script = html.match(/<script>([\s\S]*)<\/script>/)[1];
  const embeddedLogo = html.match(/<template data-screen="login">[\s\S]*?<img src="([^"]+)"/)[1];
  const listeners = {};
  const app = {
    dataset: {},
    innerHTML: '',
    addEventListener(type, listener) { listeners[type] = listener; },
    querySelector() { return { focus() {} }; },
  };
  const context = {
    Intl,
    app,
    document: {
      querySelector(selector) {
        if (selector === '#app') return app;
        if (selector === 'template[data-screen="login"]') return { content: { querySelector: () => ({ getAttribute: () => embeddedLogo }) } };
        return null;
      },
    },
    window: { alert() {} },
  };
  vm.runInNewContext(`${script}\nglobalThis.__test = { state, renderScreen, completedStops };`, context);
  return { app, listeners, ...context.__test };
}

function eventFor(dataset) {
  return { target: { closest: () => ({ dataset }) } };
}

test('Vafri Ruta mockup provides the application shell screens', async () => {
  const html = await readFile(mockupPath, 'utf8');

  for (const expectedMarkup of [
    'id="app"',
    'data-screen="login"',
    'data-screen="home"',
    'data-screen="route"',
    'data-screen="client"',
    'data-screen="sale"',
    'data-screen="collections"',
    'data-screen="inventory"',
    'data-screen="new-client"',
    'renderScreen',
  ]) {
    assert.ok(html.includes(expectedMarkup), `expected ${expectedMarkup}`);
  }
});

test('Vafri Ruta exposes the route workflow labels', async () => {
  const html = await readFile(mockupPath, 'utf8');

  for (const label of [
    'Número de vendedor',
    'PIN',
    'Iniciar ruta',
    'Siguiente parada',
    'Inicio',
    'Ruta',
    'Inventario',
    'Clientes',
    'Más',
    'Pendientes por sincronizar',
  ]) {
    assert.ok(html.includes(label), `expected workflow label: ${label}`);
  }
});

test('bottom navigation pairs each destination with an inline SVG icon', async () => {
  const runtime = await createAppRuntime();

  runtime.renderScreen('home');

  for (const label of ['Inicio', 'Ruta', 'Inventario', 'Clientes', 'Más']) {
    assert.match(runtime.app.innerHTML, new RegExp(`data-nav="[^"]+"[^>]*>[\\s\\S]*?<svg[^>]*aria-hidden="true"[\\s\\S]*?${label}`));
  }
});

test('More stacks its secondary actions with a fixed gap', async () => {
  const runtime = await createAppRuntime();

  runtime.renderScreen('more');

  assert.match(runtime.app.innerHTML, /class="profile-actions">[\s\S]*?Pendientes por sincronizar[\s\S]*?¿Necesitas ayuda\?/);
});

test('Vafri Ruta exposes credit-aware sales controls', async () => {
  const html = await readFile(mockupPath, 'utf8');

  for (const label of [
    'Al corriente',
    'Atención',
    'Venta bloqueada',
    '19%',
    'Nueva venta',
    'Cobrar saldo',
    'Sin existencias suficientes',
    'data-credit-status',
  ]) {
    assert.ok(html.includes(label), `expected credit or sale control: ${label}`);
  }
});

test('Vafri Ruta uses refaccionaria customers and catalogue codes from the provided export', async () => {
  const runtime = await createAppRuntime();

  assert.equal(runtime.state.customers[0].name, 'Refaccionaria La Esperanza');
  assert.equal(runtime.state.customers[1].name, 'Taller Mecánico San José');
  assert.equal(runtime.state.products[0].name, '10026 / 11016');
  assert.equal(runtime.state.products[1].name, '1005A');
});

test('connection toggle keeps a 44px touch target', async () => {
  const html = await readFile(mockupPath, 'utf8');

  assert.match(html, /\.connection-toggle\s*\{[^}]*min-height:\s*44px/);
});

test('Inicio renders a plausible demo date', async () => {
  const runtime = await createAppRuntime();

  runtime.renderScreen('home');

  assert.match(runtime.app.innerHTML, /11 de agosto de 2026/);
});

test('live application header renders the embedded Vafri logo', async () => {
  const runtime = await createAppRuntime();

  runtime.renderScreen('home');

  assert.match(runtime.app.innerHTML, /<img class="brand-logo" src="data:image\/png;base64,/);
});

test('blocked customers cannot reach the sale screen', async () => {
  const runtime = await createAppRuntime();
  runtime.state.selectedCustomerId = 4;
  runtime.renderScreen('sale');

  assert.equal(runtime.state.screen, 'client');
  assert.match(runtime.app.innerHTML, /Venta bloqueada/);
  assert.doesNotMatch(runtime.app.innerHTML, /data-nav="sale"/);
});

test('vehicle stock is shared by every customer cart', async () => {
  const runtime = await createAppRuntime();
  runtime.state.carts[2] = { 'aceite-20w50': 12 };
  runtime.state.selectedCustomerId = 1;
  runtime.renderScreen('sale');

  assert.match(runtime.app.innerHTML, /10026 \/ 11016[\s\S]*?Disponibles: 0[\s\S]*?data-product-id="aceite-20w50" data-product-change="1" disabled/);
});

test('discount values clamp to the permitted 0% through 19% range', async () => {
  const runtime = await createAppRuntime();
  runtime.state.selectedCustomerId = 1;
  runtime.renderScreen('sale');

  runtime.listeners.input({ target: { matches: (selector) => selector === '[data-discount]', value: '25' } });
  assert.equal(runtime.state.requestedDiscount, 19);
  runtime.listeners.input({ target: { matches: (selector) => selector === '[data-discount]', value: '-3' } });
  assert.equal(runtime.state.requestedDiscount, 0);
});

test('registering a visit updates the selected stop and completed count', async () => {
  const runtime = await createAppRuntime();
  runtime.state.selectedCustomerId = 2;
  const completedBefore = runtime.completedStops();

  runtime.listeners.click(eventFor({ action: 'register-visit' }));

  assert.equal(runtime.state.customers.find((customer) => customer.id === 2).visited, true);
  assert.equal(runtime.completedStops(), completedBefore + 1);
});

test('account expansion toggles the overdue note listing', async () => {
  const runtime = await createAppRuntime();
  runtime.state.selectedCustomerId = 2;

  runtime.listeners.click(eventFor({ action: 'toggle-account' }));
  assert.equal(runtime.state.accountExpanded, true);
  assert.match(runtime.app.innerHTML, /NV-18342/);
  runtime.listeners.click(eventFor({ action: 'toggle-account' }));
  assert.equal(runtime.state.accountExpanded, false);
  assert.doesNotMatch(runtime.app.innerHTML, /NV-18342/);
});

test('customer search is escaped in the rendered input attribute', async () => {
  const runtime = await createAppRuntime();
  runtime.state.customerSearch = '" autofocus><img src=x onerror=alert(1)>';
  runtime.renderScreen('customers');

  assert.match(runtime.app.innerHTML, /value="&quot; autofocus&gt;&lt;img src=x onerror=alert\(1\)&gt;"/);
  assert.doesNotMatch(runtime.app.innerHTML, /<img src=x onerror=alert\(1\)>/);
});

test('quantity controls have descriptive accessible labels', async () => {
  const runtime = await createAppRuntime();
  runtime.state.selectedCustomerId = 1;
  runtime.renderScreen('sale');

  assert.match(runtime.app.innerHTML, /aria-label="Reducir 10026 \/ 11016"/);
  assert.match(runtime.app.innerHTML, /aria-label="Agregar 10026 \/ 11016"/);
});

test('confirming a sale reserves delivery and decreases the vehicle inventory', async () => {
  const runtime = await createAppRuntime();
  runtime.state.selectedCustomerId = 1;
  runtime.state.carts[1] = { 'aceite-20w50': 2, 'filtro-aceite': 1 };
  const oil = runtime.state.products.find((product) => product.id === 'aceite-20w50');
  const filter = runtime.state.products.find((product) => product.id === 'filtro-aceite');

  runtime.listeners.click(eventFor({ action: 'confirm-sale' }));

  assert.equal(runtime.state.screen, 'delivery');
  assert.equal(oil.stock, 10);
  assert.equal(filter.stock, 5);
  assert.match(runtime.app.innerHTML, /Entrega de venta/);
  assert.match(runtime.app.innerHTML, /Venta confirmada/);
  assert.match(runtime.app.innerHTML, /class="sale-success"[\s\S]*?✓[\s\S]*?Venta confirmada/);
  runtime.renderScreen('inventory');
  assert.match(runtime.app.innerHTML, /26 piezas disponibles/);
});

test('delivery receipt supports signature and portable printer states', async () => {
  const runtime = await createAppRuntime();
  runtime.state.selectedCustomerId = 1;
  runtime.state.carts[1] = { 'aceite-20w50': 1 };
  runtime.listeners.click(eventFor({ action: 'confirm-sale' }));

  assert.match(runtime.app.innerHTML, /Firma de recepción/);
  assert.match(runtime.app.innerHTML, /Impresora portátil: Lista/);
  runtime.listeners.click(eventFor({ action: 'sign-delivery' }));
  assert.match(runtime.app.innerHTML, /Firma capturada/);
  runtime.listeners.click(eventFor({ action: 'clear-signature' }));
  assert.match(runtime.app.innerHTML, /Sin firma/);
  runtime.listeners.click(eventFor({ action: 'queue-print' }));
  assert.match(runtime.app.innerHTML, /Impresora portátil: En cola/);
  runtime.listeners.click(eventFor({ action: 'print-delivery' }));
  assert.match(runtime.app.innerHTML, /Impresora portátil: Impresa/);
});

test('collections record cash and require a reference for transfers', async () => {
  const runtime = await createAppRuntime();
  runtime.state.selectedCustomerId = 2;
  const customer = runtime.state.customers.find((item) => item.id === 2);
  const balanceBefore = customer.balance;
  const collectionsBefore = runtime.state.metrics.collections;
  runtime.listeners.click(eventFor({ action: 'new-collection' }));

  assert.match(runtime.app.innerHTML, /Efectivo/);
  assert.match(runtime.app.innerHTML, /Transferencia/);
  assert.doesNotMatch(runtime.app.innerHTML, /Referencia de transferencia/);
  runtime.listeners.click(eventFor({ action: 'confirm-collection' }));
  assert.equal(customer.balance, balanceBefore - 2380);
  assert.equal(runtime.state.metrics.collections, collectionsBefore + 2380);
  assert.match(runtime.app.innerHTML, /Comprobante/);
  assert.match(runtime.app.innerHTML, /Método: Efectivo/);

  runtime.listeners.click(eventFor({ action: 'new-collection' }));
  runtime.listeners.click(eventFor({ action: 'select-payment-method', paymentMethod: 'transfer' }));
  assert.match(runtime.app.innerHTML, /Referencia de transferencia/);
  runtime.listeners.click(eventFor({ action: 'confirm-collection' }));
  assert.match(runtime.app.innerHTML, /Referencia de transferencia es obligatoria/);
  runtime.listeners.input({ target: { matches: (selector) => selector === '[data-transfer-reference]', value: 'SPEI-88421' } });
  runtime.listeners.click(eventFor({ action: 'confirm-collection' }));
  assert.match(runtime.app.innerHTML, /Método: Transferencia/);
  assert.match(runtime.app.innerHTML, /SPEI-88421/);
});

test('transfer references are rendered as text in a receipt', async () => {
  const runtime = await createAppRuntime();
  runtime.state.selectedCustomerId = 2;
  runtime.listeners.click(eventFor({ action: 'new-collection' }));
  runtime.listeners.click(eventFor({ action: 'select-payment-method', paymentMethod: 'transfer' }));
  runtime.listeners.input({ target: { matches: (selector) => selector === '[data-transfer-reference]', value: '<img src=x onerror=alert(1)>' } });
  runtime.listeners.click(eventFor({ action: 'confirm-collection' }));

  assert.match(runtime.app.innerHTML, /&lt;img src=x onerror=alert\(1\)&gt;/);
  assert.doesNotMatch(runtime.app.innerHTML, /<img src=x onerror=alert\(1\)>/);
});

test('forged sale confirmations cannot bypass credit policy or reduce stock', async () => {
  const runtime = await createAppRuntime();
  runtime.state.selectedCustomerId = 4;
  runtime.state.carts[4] = { 'aceite-20w50': 1 };
  const stockBefore = runtime.state.products.find((product) => product.id === 'aceite-20w50').stock;

  runtime.listeners.click(eventFor({ action: 'confirm-sale' }));

  assert.equal(runtime.state.screen, 'client');
  assert.equal(runtime.state.products.find((product) => product.id === 'aceite-20w50').stock, stockBefore);
});

test('forged oversized carts cannot produce negative inventory', async () => {
  const runtime = await createAppRuntime();
  runtime.state.selectedCustomerId = 1;
  runtime.state.carts[1] = { 'aceite-20w50': 99 };
  const stockBefore = runtime.state.products.find((product) => product.id === 'aceite-20w50').stock;

  runtime.listeners.click(eventFor({ action: 'confirm-sale' }));

  assert.equal(runtime.state.screen, 'sale');
  assert.equal(runtime.state.products.find((product) => product.id === 'aceite-20w50').stock, stockBefore);
  assert.match(runtime.app.innerHTML, /Sin existencias suficientes/);
});

test('collections recalculate blocked credit after partial and full payment', async () => {
  const partialRuntime = await createAppRuntime();
  partialRuntime.state.selectedCustomerId = 4;
  partialRuntime.listeners.click(eventFor({ action: 'new-collection' }));
  partialRuntime.listeners.input({ target: { matches: (selector) => selector === '[data-collection-amount]', value: '100' } });
  partialRuntime.listeners.click(eventFor({ action: 'confirm-collection' }));
  assert.equal(partialRuntime.state.customers.find((customer) => customer.id === 4).creditStatus, 'blocked');

  const fullRuntime = await createAppRuntime();
  fullRuntime.state.selectedCustomerId = 4;
  fullRuntime.listeners.click(eventFor({ action: 'new-collection' }));
  fullRuntime.listeners.click(eventFor({ action: 'confirm-collection' }));
  fullRuntime.listeners.click(eventFor({ action: 'new-collection' }));
  fullRuntime.listeners.click(eventFor({ action: 'confirm-collection' }));
  const customer = fullRuntime.state.customers.find((item) => item.id === 4);
  assert.equal(customer.documents.length, 0);
  assert.equal(customer.creditStatus, 'current');
});

test('switching a transfer back to cash clears its reference and receipt', async () => {
  const runtime = await createAppRuntime();
  runtime.state.selectedCustomerId = 2;
  runtime.listeners.click(eventFor({ action: 'new-collection' }));
  runtime.listeners.click(eventFor({ action: 'select-payment-method', paymentMethod: 'transfer' }));
  runtime.listeners.input({ target: { matches: (selector) => selector === '[data-transfer-reference]', value: 'SPEI-SECRET' } });
  runtime.listeners.click(eventFor({ action: 'select-payment-method', paymentMethod: 'cash' }));
  assert.equal(runtime.state.collection.transferReference, '');
  runtime.listeners.click(eventFor({ action: 'confirm-collection' }));
  assert.match(runtime.app.innerHTML, /Método: Efectivo/);
  assert.doesNotMatch(runtime.app.innerHTML, /SPEI-SECRET|Referencia:/);
});

test('inventory lists stock, flags low stock, and receives a load with a discrepancy', async () => {
  const runtime = await createAppRuntime();
  const oil = runtime.state.products.find((product) => product.id === 'aceite-20w50');
  const stockBefore = oil.stock;

  runtime.renderScreen('inventory');
  assert.match(runtime.app.innerHTML, new RegExp(`10026 / 11016[\\s\\S]*?${stockBefore} piezas`));
  assert.match(runtime.app.innerHTML, /Existencia baja/);
  assert.match(runtime.app.innerHTML, /Recibir carga/);

  runtime.listeners.click(eventFor({ action: 'receive-load' }));
  runtime.listeners.input({ target: { matches: (selector) => selector === '[data-load-quantity="aceite-20w50"]', value: '5' } });
  runtime.listeners.input({ target: { matches: (selector) => selector === '[data-load-quantity="anticongelante"]', value: '1' } });
  runtime.listeners.click(eventFor({ action: 'report-discrepancy' }));
  assert.match(runtime.app.innerHTML, /Reportar diferencia/);
  runtime.listeners.input({ target: { matches: (selector) => selector === '[data-load-discrepancy]', value: 'Faltó una botella en el manifiesto.' } });
  runtime.listeners.click(eventFor({ action: 'confirm-load' }));

  assert.equal(oil.stock, stockBefore + 5);
  assert.equal(runtime.state.inventory.lowStock, 0);
  assert.equal(runtime.state.loadReceipt.discrepancy, 'Faltó una botella en el manifiesto.');
  assert.match(runtime.app.innerHTML, /Carga recibida/);
});

test('load receipt rejects a fractional quantity without changing any inventory', async () => {
  const runtime = await createAppRuntime();
  const stockBefore = runtime.state.products.map((product) => product.stock);

  runtime.listeners.click(eventFor({ action: 'receive-load' }));
  runtime.listeners.input({ target: { matches: (selector) => selector === '[data-load-quantity="aceite-20w50"]', value: '5' } });
  runtime.listeners.input({ target: { matches: (selector) => selector === '[data-load-quantity="anticongelante"]', value: '1.5' } });
  runtime.listeners.click(eventFor({ action: 'confirm-load' }));

  assert.deepEqual(runtime.state.products.map((product) => product.stock), stockBefore);
  assert.match(runtime.app.innerHTML, /cantidad válida/);
  assert.doesNotMatch(runtime.app.innerHTML, /Carga recibida/);
});

test('load receipt rejects forged non-finite quantities without changing any inventory', async () => {
  for (const invalidQuantity of [Infinity, NaN]) {
    const runtime = await createAppRuntime();
    const stockBefore = runtime.state.products.map((product) => product.stock);

    runtime.listeners.click(eventFor({ action: 'receive-load' }));
    runtime.state.loadReceipt.quantities['aceite-20w50'] = 5;
    runtime.state.loadReceipt.quantities.anticongelante = invalidQuantity;
    runtime.listeners.click(eventFor({ action: 'confirm-load' }));

    assert.deepEqual(runtime.state.products.map((product) => product.stock), stockBefore);
    assert.match(runtime.app.innerHTML, /cantidad válida/);
    assert.doesNotMatch(runtime.app.innerHTML, /Carga recibida/);
  }
});

test('client application enforces required fields and submits only an En revisión request', async () => {
  const runtime = await createAppRuntime();
  const customersBefore = runtime.state.customers.length;

  runtime.renderScreen('new-client');
  assert.match(runtime.app.innerHTML, /Solicitud de alta/);
  assert.match(runtime.app.innerHTML, /RFC/);
  assert.match(runtime.app.innerHTML, /Ubicación/);
  assert.match(runtime.app.innerHTML, /Evidencia/);
  runtime.listeners.click(eventFor({ action: 'submit-client-request' }));
  assert.match(runtime.app.innerHTML, /Completa los campos obligatorios/);

  for (const [selector, value] of [
    ['[data-client-business-name]', 'Refacciones El Faro'],
    ['[data-client-contact]', 'Ana Torres · 55 1111 2222'],
    ['[data-client-rfc]', 'FAR010203AB1'],
    ['[data-client-address]', 'Av. Marina 77, Centro'],
    ['[data-client-location]', '19.4326, -99.1332'],
    ['[data-client-price-list]', 'Mayoreo Centro'],
    ['[data-client-evidence]', 'Foto de fachada pendiente de adjuntar'],
  ]) {
    runtime.listeners.input({ target: { matches: (candidate) => candidate === selector, value } });
  }
  runtime.listeners.click(eventFor({ action: 'submit-client-request' }));

  assert.equal(runtime.state.customers.length, customersBefore);
  assert.equal(runtime.state.clientRequests.length, 1);
  assert.equal(runtime.state.clientRequests[0].status, 'En revisión');
  assert.match(runtime.app.innerHTML, /En revisión/);
  assert.doesNotMatch(runtime.app.innerHTML, /Refacciones El Faro/);
});

test('offline sales stay En cola until Sincronizar ahora drains them after reconnecting', async () => {
  const runtime = await createAppRuntime();
  runtime.renderScreen('home');
  assert.match(runtime.app.innerHTML, /Conectado/);

  runtime.listeners.click(eventFor({ action: 'toggle-connection' }));
  assert.equal(runtime.state.connection.online, false);
  assert.match(runtime.app.innerHTML, /Sin conexión/);

  runtime.state.selectedCustomerId = 1;
  runtime.state.carts[1] = { 'aceite-20w50': 1 };
  runtime.listeners.click(eventFor({ action: 'confirm-sale' }));
  assert.equal(runtime.state.operationQueue.length, 1);
  assert.equal(runtime.state.operationQueue[0].type, 'Venta');
  assert.equal(runtime.state.operationQueue[0].status, 'En cola');
  assert.equal(runtime.state.delivery.syncStatus, 'En cola');

  runtime.renderScreen('home');
  assert.match(runtime.app.innerHTML, /Pendientes por sincronizar: 1/);
  runtime.listeners.click(eventFor({ action: 'toggle-connection' }));
  assert.match(runtime.app.innerHTML, /Conectado/);
  runtime.listeners.click(eventFor({ nav: 'sync' }));
  assert.match(runtime.app.innerHTML, /Sincronizar ahora/);
  runtime.listeners.click(eventFor({ action: 'sync-now' }));

  assert.equal(runtime.state.operationQueue.length, 0);
  assert.equal(runtime.state.delivery.syncStatus, 'Enviado');
  assert.match(runtime.app.innerHTML, /0 movimientos pendientes/);
});

test('offline collections, loads, and customer applications are each added to the operations queue', async () => {
  const runtime = await createAppRuntime();
  runtime.listeners.click(eventFor({ action: 'toggle-connection' }));

  runtime.state.selectedCustomerId = 2;
  runtime.listeners.click(eventFor({ action: 'new-collection' }));
  runtime.listeners.click(eventFor({ action: 'confirm-collection' }));
  assert.equal(runtime.state.collection.receipt.syncStatus, 'En cola');

  runtime.listeners.click(eventFor({ action: 'receive-load' }));
  runtime.listeners.input({ target: { matches: (selector) => selector === '[data-load-quantity="aceite-20w50"]', value: '1' } });
  runtime.listeners.click(eventFor({ action: 'confirm-load' }));
  assert.equal(runtime.state.loadReceipt.syncStatus, 'En cola');

  runtime.listeners.click(eventFor({ action: 'new-client-request' }));
  for (const [selector, value] of [
    ['[data-client-business-name]', 'Refacciones En Cola'],
    ['[data-client-contact]', 'Ana Torres'],
    ['[data-client-rfc]', 'COL010203AB1'],
    ['[data-client-address]', 'Av. Marina 77'],
    ['[data-client-location]', '19.4326, -99.1332'],
    ['[data-client-price-list]', 'Mayoreo Centro'],
    ['[data-client-evidence]', 'Fachada'],
  ]) runtime.listeners.input({ target: { matches: (candidate) => candidate === selector, value } });
  runtime.listeners.click(eventFor({ action: 'submit-client-request' }));

  assert.equal(runtime.state.clientRequests[0].syncStatus, 'En cola');
  assert.deepEqual(Array.from(runtime.state.operationQueue, (operation) => operation.type), ['Cobro', 'Carga', 'Solicitud de alta']);
  runtime.renderScreen('more');
  assert.match(runtime.app.innerHTML, /Pendientes por sincronizar: 3/);
});

test('printer En cola is independent from the main offline operations queue', async () => {
  const runtime = await createAppRuntime();
  runtime.state.selectedCustomerId = 1;
  runtime.state.carts[1] = { 'aceite-20w50': 1 };
  runtime.listeners.click(eventFor({ action: 'confirm-sale' }));
  runtime.listeners.click(eventFor({ action: 'queue-print' }));

  assert.equal(runtime.state.delivery.printer, 'En cola');
  assert.equal(runtime.state.operationQueue.length, 0);
});

test('More and synchronization itemize queued operations until they are sent', async () => {
  const runtime = await createAppRuntime();
  runtime.listeners.click(eventFor({ action: 'toggle-connection' }));
  runtime.state.selectedCustomerId = 1;
  runtime.state.carts[1] = { 'aceite-20w50': 1 };
  runtime.listeners.click(eventFor({ action: 'confirm-sale' }));

  runtime.renderScreen('more');
  assert.match(runtime.app.innerHTML, /Venta[\s\S]*En cola/);
  runtime.renderScreen('sync');
  assert.match(runtime.app.innerHTML, /Venta[\s\S]*En cola/);

  runtime.listeners.click(eventFor({ action: 'toggle-connection' }));
  runtime.listeners.click(eventFor({ action: 'sync-now' }));
  assert.match(runtime.app.innerHTML, /Todos los movimientos están enviados/);
  assert.doesNotMatch(runtime.app.innerHTML, /Venta[\s\S]*En cola/);
});
