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

  assert.match(html, /@media\(min-width:600px\)\{\.workspace\{grid-template-columns:repeat\(2,minmax\(0,1fr\)\)\}/);
});

test('Subgerencia filters executive metrics and all approved alert priorities by period, CEDIS, and route', async () => {
  const runtime = await createAppRuntime();
  runtime.login('7101', '4926');

  const dashboard = runtime.getDashboard();
  assert.equal(dashboard.sales.status, 'Ventas y cobranza en objetivo');
  assert.equal(dashboard.credit.status, 'Crédito y vencido bajo vigilancia');
  assert.equal(dashboard.loads.status, 'Cargas e inventario conciliados');
  assert.equal(dashboard.routes.status, 'Rutas con avance monitoreado');

  const alerts = runtime.getFilteredAlerts();
  assert.equal(JSON.stringify(alerts.map(({ id, title, priority }) => ({ id, title, priority }))), JSON.stringify([
    { id: 'ALT-60', title: 'Documento con antigüedad de 60+ días', priority: 'Prioridad alta' },
    { id: 'ALT-LOAD', title: 'Diferencia de carga', priority: 'Prioridad alta' },
    { id: 'ALT-ROUTE', title: 'Ruta atrasada', priority: 'Prioridad media' },
    { id: 'ALT-PAY', title: 'Cobro pendiente', priority: 'Prioridad alta' },
    { id: 'ALT-AUTH', title: 'Solicitud pendiente de autorización', priority: 'Prioridad alta' },
  ]));

  runtime.setFilters({ cedis: 'CDMX Norte', route: 'R-101 · Polanco' });
  assert.match(runtime.getDashboard().sales.value, /^\$428,000 ventas · \$398,000 cobrados$/);
  assert.equal(JSON.stringify(runtime.getFilteredAlerts().map((alert) => alert.id)), JSON.stringify(['ALT-60', 'ALT-AUTH']));
  assert.match(runtime.app.innerHTML, /CDMX Norte/);
  assert.match(runtime.app.innerHTML, /R-101 · Polanco/);

  runtime.setFilters({ period: 'Mes anterior' });
  assert.match(runtime.getDashboard().sales.value, /^\$405,000 ventas · \$390,000 cobrados$/);
  assert.equal(runtime.getFilteredAlerts().length, 0);
});

test('Subgerencia clears stale selected alerts and focuses the filtered alert detail', async () => {
  const runtime = await createAppRuntime();
  runtime.login('7101', '4926');

  assert.equal(runtime.openAlert('ALT-60'), true);
  assert.equal(runtime.state.selectedAlertId, 'ALT-60');
  assert.match(runtime.app.innerHTML, /id="alert-details"[^>]*tabindex="-1"/);
  assert.equal(runtime.focusedSelectors.at(-1), '#alert-details');
  assert.match(runtime.app.innerHTML, /aria-label="Consultar alerta: Documento con antigüedad de 60\+ días"/);

  runtime.setFilters({ cedis: 'Puebla', route: 'R-204 · Centro' });
  assert.equal(runtime.state.selectedAlertId, null);
  assert.equal(JSON.stringify(runtime.getFilteredAlerts().map((alert) => alert.id)), JSON.stringify(['ALT-ROUTE']));
  assert.doesNotMatch(runtime.app.innerHTML, /id="alert-details"/);
});

test('Subgerencia preserves focus on the filter changed through its delegated listener', async () => {
  const runtime = await createAppRuntime();
  runtime.login('7101', '4926');

  runtime.listeners.change({
    target: {
      closest(selector) {
        assert.equal(selector, '[data-filter]');
        return { dataset: { filter: 'cedis' }, value: 'Puebla' };
      },
    },
  });

  assert.equal(runtime.state.filters.cedis, 'Puebla');
  assert.equal(runtime.focusedSelectors.at(-1), '#filter-cedis');
});

test('Subgerencia renders the read-only band on Inicio and Alertas', async () => {
  const runtime = await createAppRuntime();
  runtime.login('7101', '4926');
  assert.match(runtime.app.innerHTML, /Modo consulta · decisiones exclusivas de Gerencia/);
  assert.match(runtime.app.innerHTML, /Ventas y cobranza en objetivo/);

  runtime.navigate('alerts');
  assert.match(runtime.app.innerHTML, /Modo consulta · decisiones exclusivas de Gerencia/);
  for (const title of ['Documento con antigüedad de 60+ días', 'Diferencia de carga', 'Ruta atrasada', 'Cobro pendiente', 'Solicitud pendiente de autorización']) {
    assert.ok(runtime.app.innerHTML.includes(title), `expected ${title}`);
  }
});
