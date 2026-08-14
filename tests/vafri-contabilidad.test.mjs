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
  return { app, listeners, ...window.__contabilidadTestApi };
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
