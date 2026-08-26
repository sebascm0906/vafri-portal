import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import test from 'node:test';
import vm from 'node:vm';

const mockupPath = new URL('../mockups/vafri-almacen.html', import.meta.url);

async function createAppRuntime() {
  const html = await readFile(mockupPath, 'utf8');
  const script = html.match(/<script>([\s\S]*)<\/script>/)[1];
  const embeddedLogo = html.match(/<template data-screen="login">[\s\S]*?<img src="([^"]+)"/)[1];
  const listeners = {};
  let renderedHtml = '';
  const app = {
    dataset: {},
    renderCount: 0,
    get innerHTML() { return renderedHtml; },
    set innerHTML(value) { renderedHtml = value; this.renderCount += 1; },
    addEventListener(type, listener) { listeners[type] = listener; },
    dispatch(type, event) { listeners[type](event); },
    querySelector() { return { focus() {} }; },
  };
  const context = {
    app,
    document: {
      querySelector(selector) {
        if (selector === '#app') return app;
        if (selector === 'template[data-screen="login"]') {
          return { content: { querySelector: () => ({ getAttribute: () => embeddedLogo }) } };
        }
        return null;
      },
    },
  };
  vm.runInNewContext(`${script}\nglobalThis.__test = {
    state,
    renderScreen,
    stockFor: typeof stockFor === 'function' ? stockFor : undefined,
    availableFor: typeof availableFor === 'function' ? availableFor : undefined,
    warehouseLabel,
  };`, context);
  return { app, listeners, dispatch: app.dispatch.bind(app), ...context.__test };
}

function eventFor(dataset) {
  return { target: { closest: () => ({ dataset }) } };
}

function inputFor(dataset, value) {
  const target = { dataset, value };
  target.closest = () => target;
  return { target };
}

function submitFor(employeeNumber, pin) {
  return {
    preventDefault() {},
    target: {
      matches: (selector) => selector === 'form[data-login-form]',
      elements: {
        'employee-number': { value: employeeNumber },
        pin: { value: pin },
      },
    },
  };
}

test('Vafri Almacén mockup provides employee entry and application shell screens', async () => {
  const html = await readFile(mockupPath, 'utf8');

  for (const expectedMarkup of [
    'Número de empleado',
    'PIN',
    'Ingresar al almacén',
    'Demo: empleado 3107 · PIN 2048',
    'data-login-form',
    'type="submit"',
    'data-screen="login"',
    'data-screen="home"',
    'data-screen="receipts"',
    'data-screen="transfers"',
    'data-screen="inventory"',
    'renderScreen',
  ]) {
    assert.ok(html.includes(expectedMarkup), `expected ${expectedMarkup}`);
  }
});

test('blank or incorrect employee credentials keep the user on accessible login error', async () => {
  for (const [employeeNumber, pin] of [['', ''], ['3107', '0000']]) {
    const runtime = await createAppRuntime();

    runtime.dispatch('submit', submitFor(employeeNumber, pin));

    assert.equal(runtime.state.screen, 'login');
    assert.match(runtime.app.innerHTML, /role="alert"/);
    assert.match(runtime.app.innerHTML, /Verifica tu número de empleado y PIN/);
  }
});

test('valid employee form submit opens Carlos warehouse home', async () => {
  const runtime = await createAppRuntime();

  runtime.dispatch('submit', submitFor('3107', '2048'));

  assert.equal(runtime.state.screen, 'home');
  assert.match(runtime.app.innerHTML, /Buen día, Carlos/);
  assert.match(runtime.app.innerHTML, /Almacén activo: CEDIS Morelia/);
  assert.doesNotMatch(runtime.app.innerHTML, /cedis-morelia/);
});

test('offline state uses a distinct connection chip', async () => {
  const runtime = await createAppRuntime();
  runtime.state.connected = false;

  runtime.renderScreen('home');

  assert.match(runtime.app.innerHTML, /class="connection-chip connection-chip--offline"/);
  assert.match(runtime.app.innerHTML, /Sin conexión/);
});

test('warehouse home displays the operational priorities with text statuses', async () => {
  const runtime = await createAppRuntime();

  runtime.renderScreen('home');

  for (const priority of [
    'Prioridad FIFO',
    'Recepciones abiertas',
    'diferencias por resolver',
    'Stock crítico',
  ]) {
    assert.match(runtime.app.innerHTML, new RegExp(priority));
  }
});

test('dashboard priority actions open their associated workflows without requiring a connection', async () => {
  const runtime = await createAppRuntime();
  runtime.state.connected = false;

  for (const [action, screen] of [
    ['dashboard-fifo', 'transfers'],
    ['dashboard-open-receipts', 'receipts'],
    ['dashboard-differences', 'receipts'],
    ['dashboard-transit-transfers', 'transfers'],
    ['dashboard-critical-stock', 'inventory'],
  ]) {
    runtime.renderScreen('home');
    runtime.dispatch('click', eventFor({ action }));
    assert.equal(runtime.state.screen, screen, `${action} should open ${screen}`);
  }
});

test('inventory consults operational stock without fiscal data', async () => {
  const runtime = await createAppRuntime();

  runtime.renderScreen('inventory');

  for (const expected of ['Disponible', 'Reservado', 'En tránsito', '10026 / 11016', '1005A', '1005B', '1005P']) {
    assert.match(runtime.app.innerHTML, new RegExp(expected));
  }
  assert.doesNotMatch(runtime.app.innerHTML, /Razón social|Fecha fiscal|XML|UUID/);
});

test('warehouse action selects CEDIS Uruapan and refreshes inventory with its label', async () => {
  const runtime = await createAppRuntime();

  runtime.dispatch('click', eventFor({ action: 'warehouse', warehouse: 'cedis-uruapan' }));

  assert.equal(runtime.state.activeWarehouse, 'cedis-uruapan');
  assert.match(runtime.app.innerHTML, /CEDIS Uruapan/);
  assert.doesNotMatch(runtime.app.innerHTML, /cedis-uruapan/);
});

test('warehouse stock helpers return safe available balances', async () => {
  const runtime = await createAppRuntime();

  const stock = runtime.stockFor('1005A', 'cedis-morelia');
  assert.equal(stock.available, 42);
  assert.equal(stock.reserved, 8);
  assert.equal(stock.inTransit, 12);
  assert.equal(runtime.availableFor('1005A', 'cedis-morelia'), 34);
  const missingStock = runtime.stockFor('missing', 'cedis-morelia');
  assert.equal(missingStock.available, 0);
  assert.equal(missingStock.reserved, 0);
  assert.equal(missingStock.inTransit, 0);
  assert.equal(runtime.warehouseLabel('movil-03'), 'Móvil 03');
});

test('CEDIS Uruapan uses non-alert zero states and its own inventory details', async () => {
  const runtime = await createAppRuntime();

  runtime.renderScreen('home');
  runtime.dispatch('click', eventFor({ action: 'warehouse', warehouse: 'cedis-uruapan' }));

  assert.match(runtime.app.innerHTML, /diferencias por resolver<\/h3><p>Sin diferencias pendientes<\/p><\/div><span class="status-text status-text--success">Sin diferencias pendientes<\/span>/);
  assert.match(runtime.app.innerHTML, /Stock crítico<\/h3><p>0 SKU con disponibilidad crítica<\/p><\/div><span class="status-text status-text--success">Sin existencias críticas<\/span>/);
  assert.doesNotMatch(runtime.app.innerHTML, /diferencias por resolver[\s\S]*Atención/);
  assert.doesNotMatch(runtime.app.innerHTML, /Stock crítico[\s\S]*Reabastecer/);

  runtime.renderScreen('inventory');

  assert.match(runtime.app.innerHTML, /Rack B-01 · Nivel 1/);
  assert.match(runtime.app.innerHTML, /Conteo cíclico · hoy 07:45/);
  assert.match(runtime.app.innerHTML, /<span>Disponible<\/span><strong>15<\/strong>/);
});

test('receipts list supplier and CEDIS entries, with controlled receipt detail tools', async () => {
  const runtime = await createAppRuntime();

  runtime.renderScreen('receipts');

  for (const expected of ['REC-1028', 'Autopartes del Bajío', 'CEDIS Morelia', 'Conteo', 'REC-1029', 'CEDIS Uruapan']) {
    assert.match(runtime.app.innerHTML, new RegExp(expected));
  }

  runtime.dispatch('click', eventFor({ action: 'receipt-detail', receipt: 'REC-1028' }));

  assert.match(runtime.app.innerHTML, /Buscar por nombre o código/);
  assert.match(runtime.app.innerHTML, /Escanear código \(opcional\)/);
  assert.match(runtime.app.innerHTML, /1005A[\s\S]*Esperado[\s\S]*24[\s\S]*Recibido/);
});

test('receipt with a difference remains counting until each difference has a reason', async () => {
  const runtime = await createAppRuntime();

  runtime.renderScreen('receipts');
  runtime.dispatch('click', eventFor({ action: 'release-receipt', receipt: 'REC-1028' }));

  const receipt = runtime.state.receipts?.find((item) => item.id === 'REC-1028');
  assert.equal(receipt?.status, 'counting');
  assert.match(runtime.app.innerHTML, /Registra un motivo para cada diferencia antes de liberar/);
});

test('entering a reason through an input event releases received units exactly once', async () => {
  const runtime = await createAppRuntime();
  const initialAvailable = runtime.stockFor('1005A', 'cedis-morelia').available;

  runtime.renderScreen('receipts');
  runtime.dispatch('click', eventFor({ action: 'receipt-detail', receipt: 'REC-1028' }));
  runtime.dispatch('input', inputFor({ action: 'receipt-difference-reason', receipt: 'REC-1028', product: '1005A' }, 'Caja dañada durante traslado'));
  runtime.dispatch('click', eventFor({ action: 'release-receipt', receipt: 'REC-1028' }));

  const receipt = runtime.state.receipts.find((item) => item.id === 'REC-1028');
  assert.equal(receipt.status, 'released');
  assert.equal(runtime.stockFor('1005A', 'cedis-morelia').available, initialAvailable + 20);
  assert.equal(runtime.state.traceMovements[0].reference, 'REC-1028');
  assert.ok(runtime.state.traceMovements[0].time);
});

test('releasing an already released receipt cannot add stock twice', async () => {
  const runtime = await createAppRuntime();
  const initialAvailable = runtime.stockFor('1005A', 'cedis-morelia').available;

  runtime.renderScreen('receipts');
  runtime.dispatch('input', inputFor({ action: 'receipt-difference-reason', receipt: 'REC-1028', product: '1005A' }, 'Faltante confirmado'));
  runtime.dispatch('click', eventFor({ action: 'release-receipt', receipt: 'REC-1028' }));
  runtime.dispatch('click', eventFor({ action: 'release-receipt', receipt: 'REC-1028' }));

  assert.equal(runtime.stockFor('1005A', 'cedis-morelia').available, initialAvailable + 20);
  assert.match(runtime.app.innerHTML, /Esta recepción ya fue liberada/);
});

test('receipt counts normalize to nonnegative integers and released receipts stay immutable', async () => {
  const runtime = await createAppRuntime();

  runtime.renderScreen('receipts');
  runtime.dispatch('input', inputFor({ action: 'receipt-received', receipt: 'REC-1028', product: '1005A' }, '-5'));
  assert.equal(runtime.state.receipts.find((item) => item.id === 'REC-1028').lines[0].received, 0);
  runtime.dispatch('input', inputFor({ action: 'receipt-received', receipt: 'REC-1028', product: '1005A' }, '20.5'));
  assert.equal(runtime.state.receipts.find((item) => item.id === 'REC-1028').lines[0].received, 0);

  runtime.dispatch('input', inputFor({ action: 'receipt-received', receipt: 'REC-1028', product: '1005A' }, '20'));
  runtime.dispatch('input', inputFor({ action: 'receipt-difference-reason', receipt: 'REC-1028', product: '1005A' }, 'Faltante confirmado'));
  runtime.dispatch('click', eventFor({ action: 'release-receipt', receipt: 'REC-1028' }));
  runtime.dispatch('input', inputFor({ action: 'receipt-received', receipt: 'REC-1028', product: '1005A' }, '0'));

  assert.equal(runtime.state.receipts.find((item) => item.id === 'REC-1028').lines[0].received, 20);
});

test('receipt input events preserve multi-character typing without redrawing the detail', async () => {
  const runtime = await createAppRuntime();

  runtime.renderScreen('receipts');
  runtime.dispatch('click', eventFor({ action: 'receipt-detail', receipt: 'REC-1028' }));
  const rendersBeforeTyping = runtime.app.renderCount;

  runtime.dispatch('input', inputFor({ action: 'receipt-difference-reason', receipt: 'REC-1028', product: '1005A' }, 'Caja'));
  runtime.dispatch('input', inputFor({ action: 'receipt-difference-reason', receipt: 'REC-1028', product: '1005A' }, 'Caja dañada'));
  runtime.dispatch('input', inputFor({ action: 'receipt-received', receipt: 'REC-1028', product: '1005A' }, '2'));
  runtime.dispatch('input', inputFor({ action: 'receipt-received', receipt: 'REC-1028', product: '1005A' }, '20'));

  const receipt = runtime.state.receipts.find((item) => item.id === 'REC-1028');
  assert.equal(receipt.lines[0].differenceReason, 'Caja dañada');
  assert.equal(receipt.lines[0].received, 20);
  assert.equal(runtime.app.renderCount, rendersBeforeTyping);
});

test('CEDIS receipt atomically moves only in-transit stock and cannot release twice', async () => {
  const runtime = await createAppRuntime();
  const sourceBefore = runtime.stockFor('1005B', 'cedis-uruapan');
  const destinationBefore = runtime.stockFor('1005B', 'cedis-morelia');

  runtime.renderScreen('receipts');
  runtime.dispatch('click', eventFor({ action: 'release-receipt', receipt: 'REC-1029' }));

  assert.equal(runtime.stockFor('1005B', 'cedis-uruapan').inTransit, sourceBefore.inTransit - 10);
  assert.equal(runtime.stockFor('1005B', 'cedis-uruapan').available, sourceBefore.available);
  assert.equal(runtime.stockFor('1005B', 'cedis-morelia').available, destinationBefore.available + 10);
  assert.equal(
    runtime.stockFor('1005B', 'cedis-uruapan').inTransit + runtime.stockFor('1005B', 'cedis-morelia').available,
    sourceBefore.inTransit + destinationBefore.available,
  );
  runtime.dispatch('click', eventFor({ action: 'release-receipt', receipt: 'REC-1029' }));
  assert.equal(runtime.stockFor('1005B', 'cedis-uruapan').inTransit, sourceBefore.inTransit - 10);
  assert.match(runtime.app.innerHTML, /Esta recepción ya fue liberada/);
});

test('CEDIS receipt with insufficient in-transit stock is blocked without inventory changes', async () => {
  const runtime = await createAppRuntime();
  const receipt = runtime.state.receipts.find((item) => item.id === 'REC-1029');
  receipt.lines[0].received = 11;
  receipt.lines[0].differenceReason = 'Sobrante por validar';
  const sourceBefore = runtime.stockFor('1005B', 'cedis-uruapan');
  const destinationBefore = runtime.stockFor('1005B', 'cedis-morelia');

  runtime.renderScreen('receipts');
  runtime.dispatch('click', eventFor({ action: 'release-receipt', receipt: 'REC-1029' }));

  assert.equal(receipt.status, 'counting');
  assert.equal(runtime.stockFor('1005B', 'cedis-uruapan').inTransit, sourceBefore.inTransit);
  assert.equal(runtime.stockFor('1005B', 'cedis-morelia').available, destinationBefore.available);
  assert.match(runtime.app.innerHTML, /en tránsito suficiente/);
});

test('released receipt retains and renders one rich audit record per line', async () => {
  const runtime = await createAppRuntime();

  runtime.renderScreen('receipts');
  runtime.dispatch('click', eventFor({ action: 'receipt-detail', receipt: 'REC-1028' }));
  runtime.dispatch('input', inputFor({ action: 'receipt-difference-reason', receipt: 'REC-1028', product: '1005A' }, 'Caja dañada'));
  runtime.dispatch('click', eventFor({ action: 'release-receipt', receipt: 'REC-1028' }));

  const movements = runtime.state.traceMovements.filter((movement) => movement.reference === 'REC-1028');
  assert.equal(movements.length, 2);
  assert.deepEqual({
    type: movements[0].type,
    productCode: movements[0].productCode,
    received: movements[0].received,
    origin: movements[0].origin,
    destination: movements[0].destination,
    employee: movements[0].employee,
    differenceReason: movements[0].differenceReason,
  }, {
    type: 'Recepción proveedor', productCode: '1005A', received: 20,
    origin: 'Autopartes del Bajío', destination: 'CEDIS Morelia', employee: 'Carlos Ramírez', differenceReason: 'Caja dañada',
  });
  assert.ok(movements[0].timestamp);
  assert.match(runtime.app.innerHTML, /Registro de movimientos[\s\S]*Recepción proveedor[\s\S]*Caja dañada[\s\S]*Carlos Ramírez/);
});

test('receipt search finds lines by product code and product name after an explicit search', async () => {
  const runtime = await createAppRuntime();

  runtime.renderScreen('receipts');
  runtime.dispatch('click', eventFor({ action: 'receipt-detail', receipt: 'REC-1028' }));
  const rendersBeforeSearchTyping = runtime.app.renderCount;
  runtime.dispatch('input', inputFor({ action: 'receipt-search', receipt: 'REC-1028' }, '1005A'));
  assert.equal(runtime.app.renderCount, rendersBeforeSearchTyping);
  runtime.dispatch('click', eventFor({ action: 'receipt-search' }));
  assert.match(runtime.app.innerHTML, /Filtro: 1 resultado/);
  assert.match(runtime.app.innerHTML, /Filtro deshidratador 3\/8/);
  assert.doesNotMatch(runtime.app.innerHTML, /Aceite lubricante ISO 68/);

  runtime.dispatch('input', inputFor({ action: 'receipt-search', receipt: 'REC-1028' }, 'aceite lubricante'));
  runtime.dispatch('click', eventFor({ action: 'receipt-search' }));
  assert.match(runtime.app.innerHTML, /Aceite lubricante ISO 68/);
  assert.doesNotMatch(runtime.app.innerHTML, /Filtro deshidratador 3\/8/);
});

test('audit markup escapes a user-entered difference reason', async () => {
  const runtime = await createAppRuntime();
  const unsafeReason = '<img src=x onerror=alert(1)>';

  runtime.renderScreen('receipts');
  runtime.dispatch('click', eventFor({ action: 'receipt-detail', receipt: 'REC-1028' }));
  runtime.dispatch('input', inputFor({ action: 'receipt-difference-reason', receipt: 'REC-1028', product: '1005A' }, unsafeReason));
  runtime.dispatch('click', eventFor({ action: 'release-receipt', receipt: 'REC-1028' }));

  assert.match(runtime.app.innerHTML, /&lt;img src=x onerror=alert\(1\)&gt;/);
  assert.doesNotMatch(runtime.app.innerHTML, /<img src=x onerror=alert\(1\)>/);
});

test('releasing a reasoned difference clears unresolved difference counts in list and dashboard', async () => {
  const runtime = await createAppRuntime();

  runtime.renderScreen('receipts');
  runtime.dispatch('input', inputFor({ action: 'receipt-difference-reason', receipt: 'REC-1028', product: '1005A' }, 'Faltante confirmado'));
  runtime.dispatch('click', eventFor({ action: 'release-receipt', receipt: 'REC-1028' }));
  assert.doesNotMatch(runtime.app.innerHTML, /REC-1028[\s\S]*diferencia por resolver/);
  assert.match(runtime.app.innerHTML, /REC-1028[\s\S]*Diferencia documentada/);

  runtime.renderScreen('home');
  assert.match(runtime.app.innerHTML, /diferencias por resolver<\/h3><p>Sin diferencias pendientes<\/p>/);
});

test('distributor requests render in FIFO order without fiscal identity detail', async () => {
  const runtime = await createAppRuntime();

  runtime.renderScreen('transfers');

  assert.ok(runtime.app.innerHTML.indexOf('SOL-014') < runtime.app.innerHTML.indexOf('SOL-021'));
  assert.match(runtime.app.innerHTML, /CEDIS Morelia/);
  assert.doesNotMatch(runtime.app.innerHTML, /Razón social|Fecha fiscal|XML|UUID|Asignación fiscal/);
});

test('preparing a ready distributor request reserves stock once and hands it to assignment list', async () => {
  const runtime = await createAppRuntime();
  const request = runtime.state.distributorRequests.find((item) => item.id === 'SOL-014');
  const baselineReserved = runtime.stockFor(request.lines[0].productId, request.source.warehouseId).reserved;

  runtime.renderScreen('transfers');
  runtime.dispatch('click', eventFor({ action: 'prepare-distributor', request: 'SOL-014' }));
  runtime.dispatch('click', eventFor({ action: 'prepare-distributor', request: 'SOL-014' }));

  assert.equal(request.status, 'assignment-pending');
  assert.equal(runtime.stockFor(request.lines[0].productId, request.source.warehouseId).reserved, baselineReserved + request.lines[0].quantity);
  assert.equal(runtime.state.traceMovements[0].type, 'Reserva para lista de asignación');
  assert.equal(runtime.state.traceMovements[0].reference, 'SOL-014');
  assert.match(runtime.app.innerHTML, /Enviada a lista de asignación/);
  assert.doesNotMatch(runtime.app.innerHTML, /Asignación fiscal|Razón social|UUID|XML/);
});

test('distributor preparation enforces FIFO even when a newer request action is forged', async () => {
  const runtime = await createAppRuntime();
  const oldest = runtime.state.distributorRequests.find((item) => item.id === 'SOL-014');
  const newer = runtime.state.distributorRequests.find((item) => item.id === 'SOL-021');
  newer.status = 'ready';
  const newerReserved = runtime.stockFor(newer.lines[0].productId, newer.source.warehouseId).reserved;
  const traceBefore = runtime.state.traceMovements.length;

  runtime.renderScreen('transfers');
  assert.match(runtime.app.innerHTML, /SOL-021[\s\S]*En espera de solicitudes anteriores/);
  assert.doesNotMatch(runtime.app.innerHTML, /SOL-021[\s\S]*Preparar para lista de asignación/);
  runtime.dispatch('click', eventFor({ action: 'prepare-distributor', request: 'SOL-021' }));

  assert.equal(newer.status, 'ready');
  assert.equal(runtime.stockFor(newer.lines[0].productId, newer.source.warehouseId).reserved, newerReserved);
  assert.equal(runtime.state.traceMovements.length, traceBefore);
  assert.match(runtime.app.innerHTML, /solicitud anterior/i);

  runtime.dispatch('click', eventFor({ action: 'prepare-distributor', request: 'SOL-014' }));
  assert.equal(oldest.status, 'assignment-pending');
  runtime.dispatch('click', eventFor({ action: 'prepare-distributor', request: 'SOL-021' }));
  assert.equal(newer.status, 'assignment-pending');
  assert.equal(runtime.stockFor(newer.lines[0].productId, newer.source.warehouseId).reserved, newerReserved + newer.lines[0].quantity);
});

test('distributor request with missing date is marked invalid and cannot be prepared', async () => {
  const runtime = await createAppRuntime();
  const invalid = runtime.state.distributorRequests.find((item) => item.id === 'SOL-014');
  const valid = runtime.state.distributorRequests.find((item) => item.id === 'SOL-021');
  invalid.createdAt = '';
  valid.status = 'ready';
  const invalidReserved = runtime.stockFor(invalid.lines[0].productId, invalid.source.warehouseId).reserved;

  runtime.renderScreen('transfers');
  assert.match(runtime.app.innerHTML, /SOL-014[\s\S]*Fecha de solicitud inválida/);
  assert.doesNotMatch(runtime.app.innerHTML, /SOL-014[\s\S]*Preparar para lista de asignación/);
  runtime.dispatch('click', eventFor({ action: 'prepare-distributor', request: 'SOL-014' }));

  assert.equal(invalid.status, 'ready');
  assert.equal(runtime.stockFor(invalid.lines[0].productId, invalid.source.warehouseId).reserved, invalidReserved);
  assert.match(runtime.app.innerHTML, /Fecha de solicitud inválida/);
  runtime.dispatch('click', eventFor({ action: 'prepare-distributor', request: 'SOL-021' }));
  assert.equal(valid.status, 'assignment-pending');
});

test('transfer review submission with insufficient available stock stays preparing', async () => {
  const runtime = await createAppRuntime();
  const transfer = runtime.state.mobileTransfers.find((item) => item.id === 'TFM-0248');
  transfer.lines[0].quantity = 999;

  runtime.renderScreen('transfers');
  runtime.dispatch('click', eventFor({ action: 'submit-driver-review', transfer: 'TFM-0248' }));

  assert.equal(transfer.status, 'preparing');
  assert.match(runtime.app.innerHTML, /existencia disponible/i);
});

test('forged inherited transfer actions are rejected without changing state', async () => {
  const runtime = await createAppRuntime();
  const transfer = runtime.state.mobileTransfers.find((item) => item.id === 'TFM-0248');
  const sourceBefore = runtime.stockFor('10026-11016', 'cedis-morelia');

  runtime.renderScreen('transfers');
  assert.doesNotThrow(() => runtime.dispatch('click', eventFor({ action: 'toString', transfer: 'TFM-0248' })));

  assert.equal(transfer.status, 'preparing');
  assert.deepEqual(runtime.stockFor('10026-11016', 'cedis-morelia'), sourceBefore);
  assert.match(runtime.app.innerHTML, /no está permitida|no se encontró/i);
});

test('driver rejection releases a review reservation and recount permits resubmission', async () => {
  const runtime = await createAppRuntime();
  const transfer = runtime.state.mobileTransfers.find((item) => item.id === 'TFM-0248');
  const baselineReserved = runtime.stockFor('10026-11016', 'cedis-morelia').reserved;
  const mobileBefore = runtime.stockFor('10026-11016', 'movil-02').available;

  runtime.renderScreen('transfers');
  runtime.dispatch('click', eventFor({ action: 'submit-driver-review', transfer: 'TFM-0248' }));
  assert.equal(transfer.status, 'driver-review');
  assert.equal(runtime.stockFor('10026-11016', 'cedis-morelia').reserved, baselineReserved + 12);
  assert.match(runtime.app.innerHTML, /Pendiente de aceptación del chofer/);
  assert.match(runtime.app.innerHTML, /Respuesta simulada del chofer/);
  assert.match(runtime.app.innerHTML, /simulada/i);

  runtime.dispatch('click', eventFor({ action: 'driver-reject', transfer: 'TFM-0248' }));
  assert.equal(transfer.status, 'recount-required');
  assert.equal(runtime.stockFor('10026-11016', 'cedis-morelia').reserved, baselineReserved);
  assert.equal(transfer.documentStatus, 'not-requested');
  assert.equal(runtime.stockFor('10026-11016', 'movil-02').available, mobileBefore);

  runtime.dispatch('click', eventFor({ action: 'complete-recount', transfer: 'TFM-0248' }));
  assert.equal(transfer.status, 'preparing');
  assert.equal(runtime.state.traceMovements[0].type, 'Reconteo requerido');
  assert.equal(runtime.state.traceMovements[0].reference, 'TFM-0248');
  assert.ok(runtime.state.traceMovements[0].timestamp);

  runtime.dispatch('click', eventFor({ action: 'submit-driver-review', transfer: 'TFM-0248' }));
  assert.equal(transfer.status, 'driver-review');
});

test('accepted driver response requires valid document before an atomic departure', async () => {
  const runtime = await createAppRuntime();
  const transfer = runtime.state.mobileTransfers.find((item) => item.id === 'TFM-0248');
  const sourceBefore = runtime.stockFor('10026-11016', 'cedis-morelia');
  const mobileBefore = runtime.stockFor('10026-11016', 'movil-02');

  runtime.renderScreen('transfers');
  runtime.dispatch('click', eventFor({ action: 'submit-driver-review', transfer: 'TFM-0248' }));
  runtime.dispatch('click', eventFor({ action: 'driver-accept', transfer: 'TFM-0248' }));
  assert.equal(transfer.status, 'documentation-pending');
  assert.match(runtime.app.innerHTML, /Validada, pendiente de documentación/);

  runtime.dispatch('click', eventFor({ action: 'authorize-departure', transfer: 'TFM-0248' }));
  assert.equal(transfer.status, 'documentation-pending');
  assert.match(runtime.app.innerHTML, /documentación válida/i);

  runtime.dispatch('click', eventFor({ action: 'mark-document-valid', transfer: 'TFM-0248' }));
  assert.equal(transfer.status, 'departure-authorized');
  assert.match(runtime.app.innerHTML, /Documentación de traslado: válida/);

  runtime.dispatch('click', eventFor({ action: 'authorize-departure', transfer: 'TFM-0248' }));
  assert.equal(transfer.status, 'departed');
  assert.equal(runtime.stockFor('10026-11016', 'cedis-morelia').available, sourceBefore.available - 12);
  assert.equal(runtime.stockFor('10026-11016', 'cedis-morelia').reserved, sourceBefore.reserved);
  assert.equal(runtime.stockFor('10026-11016', 'movil-02').available, mobileBefore.available + 12);
  const departureMovements = runtime.state.traceMovements.filter((movement) => movement.reference === 'TFM-0248' && movement.type === 'Salida autorizada');
  assert.equal(departureMovements.length, 1);
  assert.deepEqual(JSON.parse(JSON.stringify(departureMovements[0])), {
    type: 'Salida autorizada',
    reference: 'TFM-0248',
    productCode: '10026 / 11016',
    quantity: 12,
    origin: 'CEDIS Morelia',
    destination: 'Móvil 02',
    employee: 'Carlos Ramírez',
    documentStatus: 'valid',
    timestamp: departureMovements[0].timestamp,
    time: departureMovements[0].time,
  });
  assert.ok(departureMovements[0].timestamp);
  assert.match(runtime.app.innerHTML, /Registro de salida autorizada/);
  assert.match(runtime.app.innerHTML, /10026 \/ 11016 · Cantidad: 12/);

  runtime.dispatch('click', eventFor({ action: 'authorize-departure', transfer: 'TFM-0248' }));
  assert.equal(runtime.stockFor('10026-11016', 'cedis-morelia').available, sourceBefore.available - 12);
  assert.equal(runtime.stockFor('10026-11016', 'cedis-morelia').reserved, sourceBefore.reserved);
  assert.equal(runtime.stockFor('10026-11016', 'movil-02').available, mobileBefore.available + 12);
  assert.equal(runtime.state.traceMovements.filter((movement) => movement.reference === 'TFM-0248' && movement.type === 'Salida autorizada').length, 1);
});

function offlineTransferSnapshot(runtime, transfer) {
  return JSON.stringify({
    transfer,
    stock: {
      source: runtime.stockFor('10026-11016', 'cedis-morelia'),
      mobile: runtime.stockFor('10026-11016', 'movil-02'),
    },
    movements: runtime.state.traceMovements,
  });
}

test('offline receipt release is blocked without a queue or audit movement', async () => {
  const runtime = await createAppRuntime();
  const receipt = runtime.state.receipts.find((item) => item.id === 'REC-1029');
  const before = JSON.stringify({ receipt, stock: runtime.stockFor('1005B', 'cedis-uruapan'), movements: runtime.state.traceMovements });
  runtime.state.connected = false;

  runtime.renderScreen('receipts');
  runtime.dispatch('click', eventFor({ action: 'release-receipt', receipt: 'REC-1029' }));

  assert.equal(JSON.stringify({ receipt, stock: runtime.stockFor('1005B', 'cedis-uruapan'), movements: runtime.state.traceMovements }), before);
  assert.equal(runtime.state.operationsQueue, undefined);
  assert.match(runtime.app.innerHTML, /Se requiere conexión para registrar movimientos\. Revisa tu red e inténtalo de nuevo\./);
});

test('offline receipt quantity and difference inputs leave their line untouched', async () => {
  const runtime = await createAppRuntime();
  const line = runtime.state.receipts.find((item) => item.id === 'REC-1028').lines[0];
  const before = JSON.stringify(line);
  runtime.state.connected = false;

  runtime.renderScreen('receipts');
  runtime.dispatch('input', inputFor({ action: 'receipt-received', receipt: 'REC-1028', product: '1005A' }, '24'));
  runtime.dispatch('input', inputFor({ action: 'receipt-difference-reason', receipt: 'REC-1028', product: '1005A' }, 'Daño en empaque'));

  assert.equal(JSON.stringify(line), before);
  assert.match(runtime.app.innerHTML, /Se requiere conexión para registrar movimientos\. Revisa tu red e inténtalo de nuevo\./);
});

test('offline distributor preparation and recount do not reserve stock or create movements', async () => {
  const runtime = await createAppRuntime();
  const request = runtime.state.distributorRequests.find((item) => item.id === 'SOL-014');
  const transfer = runtime.state.mobileTransfers.find((item) => item.id === 'TFM-0248');
  transfer.status = 'recount-required';
  const before = JSON.stringify({
    request,
    transfer,
    requestStock: runtime.stockFor('1005A', 'cedis-morelia'),
    transferStock: runtime.stockFor('10026-11016', 'cedis-morelia'),
    movements: runtime.state.traceMovements,
  });
  runtime.state.connected = false;

  runtime.renderScreen('transfers');
  runtime.dispatch('click', eventFor({ action: 'prepare-distributor', request: 'SOL-014' }));
  runtime.dispatch('click', eventFor({ action: 'complete-recount', transfer: 'TFM-0248' }));

  assert.equal(JSON.stringify({
    request,
    transfer,
    requestStock: runtime.stockFor('1005A', 'cedis-morelia'),
    transferStock: runtime.stockFor('10026-11016', 'cedis-morelia'),
    movements: runtime.state.traceMovements,
  }), before);
  assert.match(runtime.app.innerHTML, /Se requiere conexión para registrar movimientos\. Revisa tu red e inténtalo de nuevo\./);
});

test('each remaining transfer mutation is blocked offline before transfer, stock, or audit state changes', async () => {
  for (const [action, status] of [
    ['submit-driver-review', 'preparing'],
    ['driver-accept', 'driver-review'],
    ['driver-reject', 'driver-review'],
    ['mark-document-valid', 'documentation-pending'],
    ['authorize-departure', 'departure-authorized'],
  ]) {
    const runtime = await createAppRuntime();
    const transfer = runtime.state.mobileTransfers.find((item) => item.id === 'TFM-0248');
    transfer.status = status;
    const before = offlineTransferSnapshot(runtime, transfer);
    runtime.state.connected = false;

    runtime.renderScreen('transfers');
    runtime.dispatch('click', eventFor({ action, transfer: 'TFM-0248' }));

    assert.equal(offlineTransferSnapshot(runtime, transfer), before, `${action} must not mutate while offline`);
    assert.match(runtime.app.innerHTML, /Se requiere conexión para registrar movimientos\. Revisa tu red e inténtalo de nuevo\./);
  }
});

test('bottom navigation keeps five labelled controls with decorative inline SVGs and 44px targets', async () => {
  const html = await readFile(mockupPath, 'utf8');
  const runtime = await createAppRuntime();

  runtime.renderScreen('home');
  const navButtons = runtime.app.innerHTML.match(/<button class="nav-button"[\s\S]*?<\/button>/g) || [];
  assert.equal(navButtons.length, 5);
  for (const label of ['Inicio', 'Recepciones', 'Transferencias', 'Inventario', 'Más']) {
    const button = navButtons.find((markup) => markup.includes(`>${label}<`));
    assert.ok(button, `expected ${label} navigation label`);
    assert.match(button, /<svg[^>]*aria-hidden="true"/);
  }
  assert.match(html, /\.nav-button[^}]*min-height:\s*(?:44|[5-9]\d)px/);
});

test('Más toggles the demo connection state and renders the persistent online or offline chip', async () => {
  const runtime = await createAppRuntime();

  runtime.renderScreen('more');
  assert.match(runtime.app.innerHTML, /PWA operativa con conexión obligatoria/);
  runtime.dispatch('click', eventFor({ action: 'toggle-connection' }));
  assert.equal(runtime.state.connected, false);
  assert.match(runtime.app.innerHTML, /connection-chip connection-chip--offline/);
  assert.match(runtime.app.innerHTML, /Sin conexión/);

  runtime.dispatch('click', eventFor({ action: 'toggle-connection' }));
  assert.equal(runtime.state.connected, true);
  assert.match(runtime.app.innerHTML, /class="connection-chip" role="status">Conectado/);
});

test('Almacén interactive control overrides preserve 44px minimum touch targets', async () => {
  const html = await readFile(mockupPath, 'utf8');
  const style = html.match(/<style>([\s\S]*?)<\/style>/)[1];
  const selectors = ['.warehouse-option', '.receipt-card button', '.receipt-numbers input'];

  for (const selector of selectors) {
    const escapedSelector = selector.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    const rule = style.match(new RegExp(`${escapedSelector}\\s*\\{([^}]*)\\}`));
    assert.ok(rule, `expected CSS rule for ${selector}`);
    const target = rule[1].match(/(?:min-)?height:\s*(\d+)px/);
    assert.ok(target, `expected an explicit height for ${selector}`);
    assert.ok(Number(target[1]) >= 44, `${selector} must retain a 44px touch target`);
  }
});

test('Almacén uses a desktop-first workspace while retaining responsive narrow layouts', async () => {
  const html = await readFile(mockupPath, 'utf8');
  const style = html.match(/<style>([\s\S]*?)<\/style>/)[1];

  assert.match(style, /@media \(min-width: 900px\)[\s\S]*?#app\s*\{[\s\S]*?max-width:\s*1440px/);
  assert.match(style, /@media \(min-width: 900px\)[\s\S]*?\.priority-list,\s*\.inventory-list\s*\{[\s\S]*?grid-template-columns:\s*repeat\(2,\s*minmax\(0,\s*1fr\)\)/);
  assert.match(style, /@media \(max-width: 420px\)/);
});
