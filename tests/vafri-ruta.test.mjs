import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import test from 'node:test';
import vm from 'node:vm';

const mockupPath = new URL('../mockups/vafri-ruta.html', import.meta.url);

async function createAppRuntime() {
  const html = await readFile(mockupPath, 'utf8');
  const script = html.match(/<script>([\s\S]*)<\/script>/)[1];
  const listeners = {};
  const app = {
    dataset: {},
    innerHTML: '',
    addEventListener(type, listener) { listeners[type] = listener; },
    querySelector() { return { focus() {} }; },
  };
  const context = { Intl, app, document: { querySelector: () => app }, window: { alert() {} } };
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

  assert.match(runtime.app.innerHTML, /Aceite de motor 20W-50[\s\S]*?Disponibles: 0[\s\S]*?data-product-id="aceite-20w50" data-product-change="1" disabled/);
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

  assert.match(runtime.app.innerHTML, /aria-label="Reducir Aceite de motor 20W-50"/);
  assert.match(runtime.app.innerHTML, /aria-label="Agregar Aceite de motor 20W-50"/);
});
