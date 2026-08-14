import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import test from 'node:test';
import vm from 'node:vm';

const mockupPath = new URL('../mockups/vafri-contabilidad.html', import.meta.url);

async function createAppRuntime() {
  const html = await readFile(mockupPath, 'utf8');
  const script = html.match(/<script>([\s\S]*)<\/script>/)[1];
  let renderedHtml = '';
  const listeners = {};
  const focusedSelectors = [];
  const app = {
    get innerHTML() { return renderedHtml; },
    set innerHTML(value) { renderedHtml = value; },
    addEventListener(type, listener) { listeners[type] = listener; },
    querySelector(selector) { return { focus() { focusedSelectors.push(selector); } }; },
  };
  const window = {};
  const context = {
    window,
    document: { querySelector: (selector) => (selector === '#app' ? app : null) },
  };

  vm.runInNewContext(script, context);
  return { app, listeners, focusedSelectors, ...window.__contabilidadTestApi };
}

test('Vafri Contabilidad provides the employee login shell', async () => {
  const html = await readFile(mockupPath, 'utf8');

  for (const expectedMarkup of ['Vafri Contabilidad', 'Número de empleado', 'PIN']) {
    assert.ok(html.includes(expectedMarkup), `expected ${expectedMarkup}`);
  }
});

test('valid demo credentials open Contabilidad home', async () => {
  const runtime = await createAppRuntime();

  runtime.login('5204', '1947');

  assert.equal(runtime.state.screen, 'home');
  assert.equal(runtime.state.employee.role, 'Contabilidad');
});

test('incorrect PIN remains on login with an accessible error', async () => {
  const runtime = await createAppRuntime();

  runtime.login('5204', '0000');

  assert.equal(runtime.state.screen, 'login');
  assert.match(runtime.app.innerHTML, /role="alert"/);
  assert.match(runtime.app.innerHTML, /Verifica tu número de empleado y PIN/);
});

test('accounts shell renders the selected client and document context safely', async () => {
  const runtime = await createAppRuntime();

  runtime.login('5204', '1947');
  runtime.state.selectedClientId = '<CLI-001>';
  runtime.state.selectedDocumentId = 'DOC-<001>';
  runtime.navigate('accounts');

  assert.equal(runtime.state.screen, 'accounts');
  assert.match(runtime.app.innerHTML, /Cliente seleccionado: &lt;CLI-001&gt;/);
  assert.match(runtime.app.innerHTML, /Documento seleccionado: DOC-&lt;001&gt;/);
  assert.doesNotMatch(runtime.app.innerHTML, /Cliente seleccionado: <CLI-001>/);
});

test('delegated login submission opens the home screen', async () => {
  const runtime = await createAppRuntime();
  let prevented = false;

  runtime.listeners.submit({
    target: {
      matches: (selector) => selector === '[data-form="login"]',
      elements: { employee: { value: '5204' }, pin: { value: '1947' } },
    },
    preventDefault() { prevented = true; },
  });

  assert.equal(prevented, true);
  assert.equal(runtime.state.screen, 'home');
  assert.equal(runtime.state.employee.role, 'Contabilidad');
});

test('delegated navigation renders its active bottom-nav item and focuses the new screen', async () => {
  const runtime = await createAppRuntime();
  runtime.login('5204', '1947');
  runtime.focusedSelectors.length = 0;

  runtime.listeners.click({
    target: { closest: (selector) => (selector === '[data-nav]' ? { dataset: { nav: 'documents' } } : null) },
  });

  assert.equal(runtime.state.screen, 'documents');
  assert.match(runtime.app.innerHTML, /data-nav="documents" aria-current="page">Documentos/);
  assert.deepEqual(runtime.focusedSelectors, ['[data-screen-focus]']);
});

test('delegated connection toggle updates its pressed state, status label, and focus', async () => {
  const runtime = await createAppRuntime();
  runtime.focusedSelectors.length = 0;

  runtime.listeners.click({
    target: {
      closest: (selector) => (selector === '[data-action="toggle-connection"]'
        ? { dataset: { action: 'toggle-connection' } }
        : null),
    },
  });

  assert.equal(runtime.state.connected, false);
  assert.match(runtime.app.innerHTML, /aria-pressed="false"/);
  assert.match(runtime.app.innerHTML, /role="status" aria-label="Sin conexión">Sin conexión/);
  assert.match(runtime.app.innerHTML, /aria-label="Cambiar estado de conexión\. Estado actual: Sin conexión"/);
  assert.deepEqual(runtime.focusedSelectors, ['[data-screen-focus]', '[data-action="toggle-connection"]']);
});
