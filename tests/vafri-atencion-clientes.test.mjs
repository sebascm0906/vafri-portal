import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import test from 'node:test';
import vm from 'node:vm';

const mockupPath = new URL('../mockups/vafri-atencion-clientes.html', import.meta.url);

async function createAppRuntime() {
  const html = await readFile(mockupPath, 'utf8');
  const script = html.match(/<script>([\s\S]*)<\/script>/)[1];
  let renderedHtml = '';
  const listeners = {};
  const app = {
    get innerHTML() { return renderedHtml; },
    set innerHTML(value) { renderedHtml = value; },
    addEventListener(type, listener) { listeners[type] = listener; },
    querySelector() { return { focus() {} }; },
  };
  const window = {};
  const context = {
    window,
    document: { querySelector: (selector) => (selector === '#app' ? app : null) },
  };

  vm.runInNewContext(script, context);
  return { app, ...window.__atencionTestApi };
}

test('Vafri Atención a Clientes provides the employee login shell', async () => {
  const html = await readFile(mockupPath, 'utf8');

  for (const expectedMarkup of ['Vafri Atención a Clientes', 'Número de empleado', 'PIN']) {
    assert.ok(html.includes(expectedMarkup), `expected ${expectedMarkup}`);
  }
});

test('valid demo credentials open Atención a Clientes home', async () => {
  const runtime = await createAppRuntime();

  runtime.login('4102', '5081');

  assert.equal(runtime.state.screen, 'home');
  assert.equal(runtime.state.employee.role, 'Atención a Clientes');
});

test('incorrect PIN remains on login with an accessible error', async () => {
  const runtime = await createAppRuntime();

  runtime.login('4102', '0000');

  assert.equal(runtime.state.screen, 'login');
  assert.match(runtime.app.innerHTML, /role="alert"/);
  assert.match(runtime.app.innerHTML, /Verifica tu número de empleado y PIN/);
});

test('connection indicator follows the live state on login and workspace screens', async () => {
  const runtime = await createAppRuntime();

  runtime.state.connected = false;
  runtime.renderScreen('login');
  assert.match(runtime.app.innerHTML, /class="connection-chip connection-chip--offline"/);
  assert.match(runtime.app.innerHTML, /role="status" aria-label="Sin conexión">Sin conexión/);

  runtime.renderScreen('home');
  assert.match(runtime.app.innerHTML, /Sin conexión/);

  runtime.state.connected = true;
  runtime.renderScreen('home');
  assert.match(runtime.app.innerHTML, /role="status" aria-label="Conectado">Conectado/);
  assert.doesNotMatch(runtime.app.innerHTML, /connection-chip--offline/);
});

test('client search finds refaccionarias by name, phone, and code', async () => {
  const runtime = await createAppRuntime();

  assert.deepEqual(
    Array.from(runtime.searchClients('frenos'), (client) => client.name),
    ['Refaccionaria Frenos del Centro'],
  );
  assert.deepEqual(
    Array.from(runtime.searchClients('443 201 4488'), (client) => client.id),
    ['CLI-101'],
  );
  assert.deepEqual(
    Array.from(runtime.searchClients('RC-014'), (client) => client.id),
    ['CLI-101'],
  );
});

test('opening CLI-101 renders its customer profile and schedule', async () => {
  const runtime = await createAppRuntime();

  runtime.openClient('CLI-101');

  assert.equal(runtime.state.selectedClientId, 'CLI-101');
  for (const expectedContent of [
    'Refaccionaria Frenos del Centro',
    '443 201 4488',
    'Ruta Centro 14',
    'Martes',
    'Secuencia 3',
    '19 ago · 10:30',
    '$1,240',
    '$1,680',
    'Al corriente',
    'Bloqueado hasta la 3.ª compra',
    'Preventas',
    'Urgencias',
  ]) {
    assert.match(runtime.app.innerHTML, new RegExp(expectedContent.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')));
  }
});

test('client search renders HTML-like text as escaped content', async () => {
  const runtime = await createAppRuntime();

  runtime.searchClients('<img src=x onerror=alert(1)>');

  assert.match(runtime.app.innerHTML, /&lt;img src=x onerror=alert\(1\)&gt;/);
  assert.doesNotMatch(runtime.app.innerHTML, /<img src=x onerror=alert\(1\)>/);
});

test('contact corrections remain in memory and are visible in the audit trail', async () => {
  const runtime = await createAppRuntime();

  runtime.updateClientContact('CLI-101', { phone: '443 555 0198' }, 'Teléfono confirmado con recepción');
  runtime.openClient('CLI-101');

  assert.match(runtime.app.innerHTML, /443 555 0198/);
  assert.match(runtime.app.innerHTML, /Andrea Ruiz/);
  assert.match(runtime.app.innerHTML, /Contacto/);
  assert.match(runtime.app.innerHTML, /443 201 4488 → 443 555 0198/);
  assert.match(runtime.app.innerHTML, /Teléfono confirmado con recepción/);
});

test('an address-only fiscal correction records the address prior and new state', async () => {
  const runtime = await createAppRuntime();
  const previousAddress = 'Av. Madero 214, Centro, Morelia, Mich.';
  const newAddress = 'Av. Madero 216, Centro, Morelia, Mich.';

  runtime.updateClientFiscal('CLI-101', { address: newAddress }, 'Domicilio confirmado por titular');
  runtime.openClient('CLI-101');

  const [entry] = runtime.state.auditTrail;
  assert.equal(entry.clientId, 'CLI-101');
  assert.equal(entry.field, 'Domicilio fiscal');
  assert.equal(entry.previousValue, previousAddress);
  assert.equal(entry.newValue, newAddress);
  assert.match(runtime.app.innerHTML, /Domicilio fiscal: Av\. Madero 214, Centro, Morelia, Mich\. → Av\. Madero 216, Centro, Morelia, Mich\./);
  assert.doesNotMatch(runtime.app.innerHTML, /RFC010203AB1 → RFC010203AB1/);
});

test('a contact-name correction records the changed field and values', async () => {
  const runtime = await createAppRuntime();

  runtime.updateClientContact('CLI-101', { name: 'Mariana Torres Vega' }, 'Nombre confirmado con la encargada');
  runtime.openClient('CLI-101');

  const [entry] = runtime.state.auditTrail;
  assert.equal(entry.field, 'Nombre de contacto');
  assert.equal(entry.previousValue, 'Mariana Torres');
  assert.equal(entry.newValue, 'Mariana Torres Vega');
  assert.match(runtime.app.innerHTML, /Nombre de contacto: Mariana Torres → Mariana Torres Vega/);
});

test('client activity does not show another client audit entries', async () => {
  const runtime = await createAppRuntime();

  runtime.updateClientContact('CLI-101', { phone: '443 555 0198' }, 'Confirmación exclusiva CLI-101');
  runtime.openClient('CLI-102');

  assert.equal(runtime.state.auditTrail[0].clientId, 'CLI-101');
  assert.doesNotMatch(runtime.app.innerHTML, /Confirmación exclusiva CLI-101/);
  assert.doesNotMatch(runtime.app.innerHTML, /443 201 4488 → 443 555 0198/);
});
