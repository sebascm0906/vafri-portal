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
