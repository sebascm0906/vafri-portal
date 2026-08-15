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

test('Subgerencia exposes the four Gerencia authorization contexts strictly for consultation', async () => {
  const runtime = await createAppRuntime();
  runtime.login('7101', '4926');

  assert.equal(typeof runtime.getAuthorization, 'function');
  assert.equal(typeof runtime.openAuthorization, 'function');
  assert.equal(typeof runtime.authDetail, 'function');
  assert.equal(typeof runtime.authScreen, 'function');
  assert.deepEqual(JSON.parse(JSON.stringify(runtime.authorizations.map(({ id }) => id))), ['AUT-CR-01', 'AUT-RT-01', 'AUT-CA-01', 'AUT-FI-01']);

  const expectations = {
    'AUT-CR-01': {
      solicitante: 'Daniel Salas · Ventas', motivo: 'Pedido preventivo para temporada alta.', motivoLabel: 'Motivo:', evidencia: 'Estado de cuenta y solicitud firmada de ampliación de crédito.', labels: ['Cliente', 'Saldo', 'Antigüedad', 'Historial de pago', 'Límite actual', 'Límite propuesto'],
    },
    'AUT-RT-01': {
      solicitante: 'Carmen Ríos · Ruta 12', motivo: 'Cita de recepción confirmada para viernes.', motivoLabel: 'Motivo:', evidencia: 'WhatsApp de confirmación de clientes.', labels: ['Ruta', 'Día actual', 'Día propuesto', 'Secuencia actual', 'Secuencia propuesta', 'Clientes impactados'],
    },
    'AUT-CA-01': {
      solicitante: 'Iván Torres · Almacén', motivo: 'Reposición adicional por venta proyectada.', motivoLabel: 'Motivo:', evidencia: 'Pronóstico de ruta y fotografía de ubicación.', labels: ['Origen', 'Destino', 'Productos', 'Cantidades', 'Disponibilidad informativa', 'Tipo de solicitud'],
    },
    'AUT-FI-01': {
      solicitante: 'Laura Méndez · Contabilidad', motivo: 'Actualización solicitada antes de la siguiente factura.', motivoLabel: 'Motivo fiscal:', evidencia: 'Constancia de situación fiscal ficticia.', labels: ['Cliente', 'Asignación vigente', 'Razón social propuesta', 'Tipo fiscal', 'Motivo fiscal'],
    },
  };

  for (const [id, expected] of Object.entries(expectations)) {
    const authorization = runtime.openAuthorization(id);
    assert.equal(authorization.id, id);
    assert.equal(authorization.executed, false);
    assert.match(runtime.app.innerHTML, /id="authorization-selection"[^>]*tabindex="-1"/);
    assert.equal(runtime.focusedSelectors.at(-1), '#authorization-selection');
    const coreStart = runtime.app.innerHTML.indexOf('class="auth-core"');
    const typeSpecificStart = runtime.app.innerHTML.indexOf('class="auth-context"');
    const auditStart = runtime.app.innerHTML.indexOf('id="authorization-audit"');
    assert.ok(coreStart >= 0, `${id} should have core authorization metadata`);
    assert.ok(coreStart < auditStart && auditStart < typeSpecificStart, `${id} should place core metadata, then audit, before type-specific fields`);
    const coreMetadata = runtime.app.innerHTML.slice(coreStart, typeSpecificStart);
    assert.ok(coreMetadata.indexOf('Solicitante:') < coreMetadata.indexOf('Estatus:'));
    assert.ok(coreMetadata.indexOf('Estatus:') < coreMetadata.indexOf(expected.motivoLabel));
    assert.ok(coreMetadata.indexOf(expected.motivoLabel) < coreMetadata.indexOf('Evidencia:'));
    assert.match(coreMetadata, /class="lock" aria-hidden="true">🔒<\/span>/);
    for (const value of [id, authorization.status, expected.solicitante, expected.motivo, expected.evidencia, 'Solicitante:', 'Estatus:', expected.motivoLabel, 'Evidencia:', 'Actor:', 'Fecha y hora:', 'Comentario:', 'Decisión exclusiva de Gerencia', ...expected.labels, ...Object.values(authorization.audit[0])]) {
      assert.ok(runtime.app.innerHTML.includes(value), `${id} should render ${value}`);
    }
  }
});

test('Subgerencia authorization tray, alert link, and source are read-only', async () => {
  const runtime = await createAppRuntime();
  runtime.login('7101', '4926');

  runtime.listeners.click({
    target: { closest: (selector) => (selector === '[data-action]' ? { dataset: { action: 'open-authorization', authorizationId: 'AUT-RT-01' } } : null) },
  });
  assert.equal(runtime.state.selectedAuthorizationId, 'AUT-RT-01');
  assert.equal(runtime.focusedSelectors.at(-1), '#authorization-selection');

  assert.equal(runtime.openAlert('ALT-AUTH'), true);
  assert.equal(runtime.state.screen, 'authorizations');
  assert.equal(runtime.state.selectedAuthorizationId, 'AUT-CR-01');
  assert.equal(runtime.focusedSelectors.at(-1), '#authorization-selection');

  const html = await readFile(mockupPath, 'utf8');
  const authorizationScreen = runtime.authScreen();
  assert.match(authorizationScreen, /Decisión exclusiva de Gerencia/);
  assert.doesNotMatch(authorizationScreen, /<textarea|Aprobar|Rechazar|data-form="decision"/i);
  assert.doesNotMatch(html, /decideAuthorization|data-form="decision"|name="decision"/i);
});

test('Subgerencia creates visible, filter-scoped demonstration report audit records', async () => {
  const runtime = await createAppRuntime();
  runtime.login('7101', '4926');
  runtime.setFilters({ cedis: 'CEDIS Morelia', route: 'Ruta Norte' });
  runtime.navigate('reports');

  for (const summary of ['Ventas y cobranza', 'Crédito vencido', 'Cargas e inventario', 'Progreso de rutas']) {
    assert.match(runtime.app.innerHTML, new RegExp(summary));
  }
  assert.match(runtime.app.innerHTML, /Exportar demostración/);
  assert.match(runtime.app.innerHTML, /Compartir demostración/);

  const exportResult = runtime.exportReport();
  assert.equal(exportResult.ok, true);
  assert.equal(runtime.state.reportAudit.length, 1);
  assert.equal(runtime.state.reportResult.action, 'Exportar demostración');
  assert.equal(runtime.state.reportResult.actor, 'Elena Rojas · Subgerencia');
  assert.match(runtime.state.reportResult.fechaHora, /^\d{4}-\d{2}-\d{2}T/);
  assert.deepEqual(JSON.parse(JSON.stringify(runtime.state.reportResult.filters)), { period: 'Mes actual', cedis: 'CEDIS Morelia', route: 'Ruta Norte' });
  assert.equal(runtime.state.reportResult.name, 'subgerencia-mes-actual-cedis-morelia-ruta-norte.csv');
  assert.ok(runtime.state.reportResult.summary.includes('Ventas y cobranza'));

  const shareResult = runtime.shareReport();
  assert.equal(shareResult.ok, true);
  assert.equal(runtime.state.reportAudit.length, 2);
  for (const value of [
    'Bitácora demostrativa', 'Exportar demostración', 'Compartir demostración', 'Elena Rojas · Subgerencia',
    'Mes actual', 'CEDIS Morelia', 'Ruta Norte', 'subgerencia-mes-actual-cedis-morelia-ruta-norte.csv',
    runtime.state.reportAudit[0].fechaHora, runtime.state.reportAudit[0].summary,
  ]) assert.ok(runtime.app.innerHTML.includes(value), `expected visible audit value ${value}`);
});

test('Subgerencia report actions are online-only and preserve report state while offline', async () => {
  const runtime = await createAppRuntime();
  runtime.login('7101', '4926');
  runtime.navigate('reports');
  const before = JSON.stringify({ result: runtime.state.reportResult, audit: runtime.state.reportAudit });
  runtime.state.connected = false;

  assert.equal(JSON.stringify(runtime.exportReport()), JSON.stringify({ ok: false, error: 'Se requiere conexión a internet.' }));
  assert.equal(JSON.stringify({ result: runtime.state.reportResult, audit: runtime.state.reportAudit }), before);
  assert.match(runtime.app.innerHTML, /Se requiere conexión a internet\./);
  assert.equal(runtime.focusedSelectors.at(-1), '#report-actions');
});

test('Subgerencia routes delegated export and share report button clicks to their demonstration actions', async () => {
  const runtime = await createAppRuntime();
  runtime.login('7101', '4926');
  runtime.navigate('reports');
  const clickReportAction = (action) => runtime.listeners.click({
    target: { closest: (selector) => (selector === '[data-action]' ? { dataset: { action } } : null) },
  });

  clickReportAction('export-report');
  assert.equal(runtime.state.reportAudit.length, 1);
  assert.equal(runtime.state.reportAudit[0].action, 'Exportar demostración');
  assert.equal(runtime.state.reportResult, runtime.state.reportAudit[0]);

  clickReportAction('share-report');
  assert.equal(runtime.state.reportAudit.length, 2);
  assert.equal(runtime.state.reportAudit[1].action, 'Compartir demostración');
  assert.equal(runtime.state.reportResult, runtime.state.reportAudit[1]);
});

test('Subgerencia connection control is accessible and preserves focus when toggled', async () => {
  const runtime = await createAppRuntime();
  runtime.login('7101', '4926');
  assert.match(runtime.app.innerHTML, /id="connection-toggle"[^>]*aria-pressed="true"/);

  runtime.listeners.click({
    target: { closest: (selector) => (selector === '[data-action]' ? { dataset: { action: 'toggle-connection' } } : null) },
  });
  assert.equal(runtime.state.connected, false);
  assert.match(runtime.app.innerHTML, /id="connection-toggle"[^>]*aria-pressed="false"/);
  assert.equal(runtime.focusedSelectors.at(-1), '#connection-toggle');
});

test('Subgerencia reports use no operational browser APIs and More states the read-only access safeguards', async () => {
  const [runtime, html] = await Promise.all([createAppRuntime(), readFile(mockupPath, 'utf8')]);
  runtime.login('7101', '4926');
  runtime.navigate('more');

  for (const content of [
    'Elena Rojas', 'Subgerencia', 'Permisos de consulta', 'decisiones exclusivas de Gerencia',
    'solo con conexión', 'No se crean colas ni se realizan cambios operativos', 'Ayuda',
  ]) assert.match(runtime.app.innerHTML, new RegExp(content, 'i'));
  assert.doesNotMatch(html, /\bURL(?:\.|\s*\()/, 'must not use URL APIs');
  for (const forbidden of ['Blob', 'createObjectURL', 'fetch(', 'localStorage', 'sessionStorage', 'serviceWorker', 'navigator.share', 'queueMicrotask', 'setTimeout', 'setInterval']) {
    assert.equal(html.includes(forbidden), false, `must not use ${forbidden}`);
  }
});

test('Subgerencia maintains responsive, focused, single-main layout rules', async () => {
  const html = await readFile(mockupPath, 'utf8');
  assert.match(html, /button,input,select\{min-height:44px/);
  assert.match(html, /:focus-visible\{outline:3px solid/);
  assert.match(html, /width:min\(100%,1440px\)/);
  assert.match(html, /@media\(min-width:600px\)/);
  assert.match(html, /@media\(min-width:900px\)/);
  assert.match(html, /@media\(max-width:599px\)/);
  assert.equal((html.match(/<main\b/g) || []).length, 2, 'one main template is rendered for login or an authenticated screen');
});
