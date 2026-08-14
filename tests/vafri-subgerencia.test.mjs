import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import test from 'node:test';
import vm from 'node:vm';

const mockupPath = new URL('../mockups/vafri-subgerencia.html', import.meta.url);

async function createAppRuntime() {
  const html = await readFile(mockupPath, 'utf8');
  const script = html.match(/<script>([\s\S]*)<\/script>/)[1];
  const listeners = {};
  let renderedHtml = '';
  const focusedSelectors = [];
  const app = {
    get innerHTML() { return renderedHtml; },
    set innerHTML(value) { renderedHtml = value; },
    addEventListener(type, listener) { listeners[type] = listener; },
    querySelector(selector) {
      const id = selector.startsWith('#') ? `id="${selector.slice(1)}"` : selector.replace(/[\[\]]/g, '');
      return renderedHtml.includes(id) ? { focus() { focusedSelectors.push(selector); } } : null;
    },
  };
  const window = {};
  vm.runInNewContext(script, {
    window,
    document: { querySelector: (selector) => (selector === '#app' ? app : null) },
  });
  return { app, listeners, focusedSelectors, ...window.__subgerenciaTestApi };
}

test('Subgerencia login identifies the Vafri portal and numeric employee credentials', async () => {
  const html = await readFile(mockupPath, 'utf8');
  for (const label of ['Vafri Subgerencia', 'Número de empleado', 'PIN']) {
    assert.ok(html.includes(label), `expected ${label}`);
  }
  assert.match(html, /name="employee"[^>]*inputmode="numeric"/);
  assert.match(html, /name="pin"[^>]*inputmode="numeric"/);
});

test('Subgerencia copies the shared embedded Vafri logo', async () => {
  const [html, gerenciaHtml] = await Promise.all([
    readFile(mockupPath, 'utf8'),
    readFile(new URL('../mockups/vafri-gerencia.html', import.meta.url), 'utf8'),
  ]);
  assert.equal(html.match(/const logo = '([^']+)';/)[1], gerenciaHtml.match(/const logo = '([^']+)';/)[1]);
  assert.match(html, /<img class="brand-logo" src="\$\{logo\}" alt="Vafri Ceramic">/);
});

test('Subgerencia authenticates the demo role and exposes five consultation destinations', async () => {
  const runtime = await createAppRuntime();

  assert.equal(runtime.state.connected, true);
  assert.match(runtime.app.innerHTML, /class="chip" role="status">Conectado/);
  assert.deepEqual({ ...runtime.state.filters }, { period: 'Mes actual', cedis: 'Todos', route: 'Todas' });
  assert.equal(runtime.login('7101', '4926'), true);
  assert.equal(runtime.state.employee.role, 'Subgerencia');
  assert.equal(runtime.state.screen, 'home');
  assert.match(runtime.app.innerHTML, /Modo consulta · decisiones exclusivas de Gerencia/);

  for (const [screen, label] of [['home', 'Inicio'], ['alerts', 'Alertas'], ['authorizations', 'Autorizaciones'], ['reports', 'Reportes'], ['more', 'Más']]) {
    assert.equal(runtime.navigate(screen), true);
    assert.match(runtime.app.innerHTML, new RegExp(`data-nav="${screen}" aria-current="page">${label}`));
  }
});

test('Subgerencia rejects invalid credentials and directs focus to the login error', async () => {
  const runtime = await createAppRuntime();

  assert.equal(runtime.login('7101', '0000'), false);
  assert.equal(runtime.state.screen, 'login');
  assert.equal(runtime.focusedSelectors.at(-1), '#login-error');
});

test('Subgerencia uses two workspace columns from 600px upward', async () => {
  const html = await readFile(mockupPath, 'utf8');

  assert.match(html, /@media\(min-width:600px\)\{\.workspace\{grid-template-columns:repeat\(2,minmax\(0,1fr\)\)\}\}/);
});
