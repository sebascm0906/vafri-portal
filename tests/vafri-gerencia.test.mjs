import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import test from 'node:test';
import vm from 'node:vm';

const mockupPath = new URL('../mockups/vafri-gerencia.html', import.meta.url);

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
  return { app, listeners, focusedSelectors, ...window.__gerenciaTestApi };
}

test('Gerencia offers a demo employee login and authorization navigation', async () => {
  const html = await readFile(mockupPath, 'utf8');
  for (const label of ['Vafri Gerencia', 'Número de empleado', 'PIN', 'Autorizaciones']) {
    assert.ok(html.includes(label), `expected ${label}`);
  }
});

test('Gerencia uses the shared embedded Vafri logo image', async () => {
  const [html, accountingHtml] = await Promise.all([
    readFile(mockupPath, 'utf8'),
    readFile(new URL('../mockups/vafri-contabilidad.html', import.meta.url), 'utf8'),
  ]);
  assert.equal(html.match(/const logo = '([^']+)';/)[1], accountingHtml.match(/const logo = '([^']+)';/)[1]);
  assert.match(html, /<img class="brand-logo" src="\$\{logo\}" alt="Vafri Ceramic">/);
});

test('executive shell restores five destinations, connected state, and dashboard filters', async () => {
  const runtime = await createAppRuntime();

  assert.equal(runtime.state.connected, true);
  assert.deepEqual({ ...runtime.state.filters }, { period: 'Mes actual', cedis: 'Todos', route: 'Todas' });
  assert.equal(runtime.login('6101', '3814'), true);
  for (const [screen, label] of [['home', 'Inicio'], ['alerts', 'Alertas'], ['authorizations', 'Autorizaciones'], ['reports', 'Reportes'], ['more', 'Más']]) {
    assert.equal(runtime.navigate(screen), true);
    assert.match(runtime.app.innerHTML, new RegExp(`data-nav="${screen}" aria-current="page">${label}`));
  }
  assert.ok(runtime.focusedSelectors.filter((selector) => selector === '[data-screen-focus]').length >= 5);
});

test('dashboard filters recalculate KPIs and alerts through their delegated handler', async () => {
  const runtime = await createAppRuntime();
  runtime.login('6101', '3814');
  assert.equal(runtime.getDashboard().sales, 840000);
  assert.match(runtime.app.innerHTML, /Documento con antigüedad de 60\+ días/);

  runtime.listeners.change({
    target: { dataset: { filter: 'cedis' }, value: 'CEDIS Uruapan', matches: (selector) => selector === '[data-filter]' },
  });
  assert.equal(runtime.getDashboard().sales, 360000);
  assert.match(runtime.app.innerHTML, /Diferencia de carga/);
  assert.doesNotMatch(runtime.app.innerHTML, /Documento con antigüedad de 60\+ días/);
  assert.equal(runtime.focusedSelectors.at(-1), '#filter-cedis');
});

test('alert priorities retain explicit targets and select the linked authorization', async () => {
  const runtime = await createAppRuntime();
  const byTitle = Object.fromEntries(runtime.getFilteredAlerts().map((alert) => [alert.title, alert]));
  assert.equal(byTitle['Documento con antigüedad de 60+ días'].priority, 'Crítica');
  assert.equal(byTitle['Diferencia de carga'].priority, 'Alta');
  assert.equal(byTitle['Ruta atrasada'].priority, 'Alta');
  assert.equal(byTitle['Cobro pendiente'].priority, 'Media');
  assert.deepEqual({ targetScreen: byTitle['Solicitud pendiente de autorización'].targetScreen, authorizationId: byTitle['Solicitud pendiente de autorización'].authorizationId }, { targetScreen: 'authorizations', authorizationId: 'AUT-CR-01' });

  runtime.login('6101', '3814');
  assert.equal(runtime.openAlert('ALT-AUTH'), true);
  assert.equal(runtime.state.screen, 'authorizations');
  assert.equal(runtime.state.selectedAuthorizationId, 'AUT-CR-01');
  assert.equal(runtime.focusedSelectors.at(-1), '#authorization-selection');
});

test('offline connection guard blocks delegated and direct decisions without mutation or a queue', async () => {
  const runtime = await createAppRuntime();
  runtime.login('8101', '7314');
  const request = runtime.authorizations[0];
  const before = JSON.stringify(request);

  runtime.listeners.click({ target: { closest: (selector) => (selector === '[data-action]' ? { dataset: { action: 'toggle-connection' } } : null) } });
  assert.equal(runtime.state.connected, false);
  assert.equal(runtime.focusedSelectors.at(-1), '#connection-toggle');
  assert.deepEqual({ ...runtime.decideAuthorization({ id: request.id, decision: 'aprobar', comment: 'No debe guardar.' }) }, { ok: false, error: 'Se requiere conexión a internet.' });
  assert.equal(JSON.stringify(request), before);
  assert.equal('queue' in runtime.state, false);
});

test('delegated login, tray selection, and decision submission preserve deterministic focus', async () => {
  const runtime = await createAppRuntime();
  let prevented = false;
  runtime.listeners.submit({
    target: { matches: (selector) => selector === '[data-form="login"]', elements: { employee: { value: '8101' }, pin: { value: '7314' } } },
    preventDefault() { prevented = true; },
  });
  assert.equal(prevented, true);
  assert.equal(runtime.state.screen, 'home');

  runtime.listeners.click({ target: { closest: (selector) => (selector === '[data-action]' ? { dataset: { action: 'open-authorization', authorizationId: 'AUT-RT-01' } } : null) } });
  assert.equal(runtime.state.selectedAuthorizationId, 'AUT-RT-01');
  assert.equal(runtime.focusedSelectors.at(-1), '#authorization-selection');

  runtime.listeners.submit({
    target: {
      matches: (selector) => selector === '[data-form="decision"]',
      dataset: { authorizationId: 'AUT-RT-01' },
      elements: { comment: { value: 'Se autoriza con seguimiento diario.' } },
    },
    submitter: { value: 'aprobar' },
    preventDefault() {},
  });
  assert.equal(runtime.authorizations[1].status, 'Aprobada');
  assert.equal(runtime.focusedSelectors.at(-1), '#authorization-selection');
});

test('rendered audit visibly includes the complete authorization trace', async () => {
  const runtime = await createAppRuntime();
  runtime.login('8101', '7314');
  runtime.decideAuthorization({ id: 'AUT-RT-01', decision: 'rechazar', comment: 'Reprogramar con los clientes.' });
  runtime.openAuthorization('AUT-RT-01');

  for (const label of ['Pendiente', 'Rechazada', 'Solicitante:', 'Motivo:', 'Evidencia:', 'Actor:', 'Fecha y hora:', 'Comentario:']) {
    assert.match(runtime.app.innerHTML, new RegExp(label));
  }
});

test('non-Gerencia users cannot navigate to, open, or inspect authorization details', async () => {
  const runtime = await createAppRuntime();
  runtime.login('6101', '3814');
  runtime.state.employee = { number: '5204', name: 'María López', role: 'Contabilidad' };

  assert.equal(runtime.navigate('authorizations'), false);
  assert.equal(runtime.openAuthorization('AUT-CR-01'), null);
  runtime.renderScreen('authorizations');
  assert.equal(runtime.state.screen, 'login');
  assert.doesNotMatch(runtime.app.innerHTML, /AUT-CR-01/);
});

test('four pending authorization contexts include their mandatory operational information', async () => {
  const runtime = await createAppRuntime();
  const byType = Object.fromEntries(runtime.authorizations.map((entry) => [entry.type, entry]));

  assert.deepEqual(Object.keys(byType).sort(), ['carga', 'credito', 'fiscal', 'ruta']);
  assert.deepEqual(Object.keys(byType.credito.context).sort(), ['antiguedad', 'cliente', 'evidencia', 'historialPago', 'limiteActual', 'limitePropuesto', 'motivo', 'saldo']);
  assert.deepEqual(Object.keys(byType.ruta.context).sort(), ['clientesImpactados', 'diaActual', 'diaPropuesto', 'evidencia', 'motivo', 'ruta', 'secuenciaActual', 'secuenciaPropuesta']);
  assert.deepEqual(Object.keys(byType.carga.context).sort(), ['cantidades', 'destino', 'disponibilidadInformativa', 'evidencia', 'motivo', 'origen', 'productos', 'tipoSolicitudCarga']);
  assert.equal(byType.carga.context.tipoSolicitudCarga, 'Especial');
  assert.deepEqual(Object.keys(byType.fiscal.context).sort(), ['asignacionActual', 'cliente', 'evidencia', 'motivoFiscal', 'razonSocialPropuesta', 'tipoFiscal']);
});

test('authorization detail renders the exact context field labels', async () => {
  const runtime = await createAppRuntime();
  runtime.login('8101', '7314');
  const labelsByAuthorization = {
    'AUT-CR-01': ['Historial de pago'],
    'AUT-RT-01': ['Clientes impactados'],
    'AUT-CA-01': ['Productos', 'Cantidades', 'Disponibilidad informativa'],
    'AUT-FI-01': ['Asignación vigente', 'Tipo fiscal', 'Motivo fiscal'],
  };

  for (const [id, labels] of Object.entries(labelsByAuthorization)) {
    runtime.openAuthorization(id);
    runtime.renderScreen('authorizations');
    for (const label of labels) assert.match(runtime.app.innerHTML, new RegExp(label));
  }
});

test('all authorization origins retain real evidence in their detail and audit, including Crédito', async () => {
  const runtime = await createAppRuntime();
  const expectedEvidence = {
    'AUT-CR-01': 'Estado de cuenta y solicitud firmada de ampliación de crédito.',
    'AUT-RT-01': 'WhatsApp de confirmación de clientes.',
    'AUT-CA-01': 'Pronóstico de ruta y fotografía de ubicación.',
    'AUT-FI-01': 'Constancia de situación fiscal ficticia.',
  };

  runtime.login('8101', '7314');
  for (const [id, evidence] of Object.entries(expectedEvidence)) {
    const request = runtime.authorizations.find((entry) => entry.id === id);
    assert.equal(request.context.evidencia, evidence);
    runtime.openAuthorization(id);
    assert.match(runtime.app.innerHTML, new RegExp(evidence));
  }

  const credit = runtime.authorizations.find((entry) => entry.id === 'AUT-CR-01');
  runtime.decideAuthorization({ id: credit.id, decision: 'aprobar', comment: 'Se autoriza con seguimiento semanal.' });
  assert.equal(credit.audit[0].evidencia, expectedEvidence[credit.id]);
  assert.notEqual(credit.audit[0].evidencia, 'Sin evidencia adicional.');
  runtime.openAuthorization(credit.id);
  runtime.renderScreen('authorizations');
  assert.match(runtime.app.innerHTML, /Estado de cuenta y solicitud firmada de ampliación de crédito\./);
});

test('only an active Gerencia session can decide an authorization with a valid decision and comment', async () => {
  const runtime = await createAppRuntime();
  const request = runtime.authorizations[0];
  const before = JSON.stringify(request);

  assert.deepEqual({ ...runtime.decideAuthorization({ id: request.id, decision: 'aprobar', comment: 'Procede por recuperación.' }) }, { ok: false, error: 'Se requiere una sesión activa de Gerencia.' });
  assert.equal(JSON.stringify(request), before);

  runtime.login('8101', '7314');
  assert.deepEqual({ ...runtime.decideAuthorization({ id: request.id, decision: 'otra', comment: 'Motivo válido.' }) }, { ok: false, error: 'Decisión no válida.' });
  assert.deepEqual({ ...runtime.decideAuthorization({ id: request.id, decision: 'aprobar', comment: '   ' }) }, { ok: false, error: 'El comentario es obligatorio.' });
  assert.equal(request.status, 'Pendiente');
});

test('a non-Gerencia session cannot mutate an authorization', async () => {
  const runtime = await createAppRuntime();
  const request = runtime.authorizations[0];
  runtime.state.employee = { id: '1201', name: 'Diego Flores', role: 'Ruta' };
  const snapshot = JSON.stringify(request);

  assert.deepEqual({ ...runtime.decideAuthorization({ id: request.id, decision: 'aprobar', comment: 'Intento inválido.' }) }, { ok: false, error: 'Se requiere una sesión activa de Gerencia.' });
  assert.equal(JSON.stringify(request), snapshot);
});

test('Gerencia decision is immutable, audit-complete, and does not execute the origin operation', async () => {
  const runtime = await createAppRuntime();
  runtime.login('8101', '7314');
  const request = runtime.authorizations[0];
  const executionSource = request.executionSource;

  const result = runtime.decideAuthorization({ id: request.id, decision: 'aprobar', comment: 'Autorizar excepción con seguimiento semanal.' });

  assert.equal(result.ok, true);
  assert.equal(request.status, 'Aprobada');
  assert.equal(request.executionSource, executionSource);
  assert.equal(request.executed, false);
  assert.equal(request.audit.length, 1);
  assert.deepEqual(Object.keys(request.audit[0]).sort(), ['actor', 'comment', 'evidencia', 'fechaHora', 'motivo', 'nextStatus', 'previousStatus', 'solicitante']);
  assert.equal(request.audit[0].actor, 'Mariana Vega · Gerencia');
  assert.equal(request.audit[0].previousStatus, 'Pendiente');
  assert.equal(request.audit[0].nextStatus, 'Aprobada');
  assert.match(request.audit[0].fechaHora, /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}\.\d{3}Z$/);

  const snapshot = JSON.stringify(request);
  assert.deepEqual({ ...runtime.decideAuthorization({ id: request.id, decision: 'rechazar', comment: 'No procede.' }) }, { ok: false, error: 'La solicitud ya fue decidida.' });
  assert.equal(JSON.stringify(request), snapshot);
});

test('authorization tray renders contextual details, escaped evidence and comment, plus decision history', async () => {
  const runtime = await createAppRuntime();
  runtime.login('8101', '7314');
  const request = runtime.authorizations[1];
  request.context.evidencia = '<img src=x onerror=alert(1)>';
  runtime.openAuthorization(request.id);
  runtime.navigate('authorizations');

  assert.match(runtime.app.innerHTML, /Crédito|Ruta|Carga|Razón social/);
  assert.match(runtime.app.innerHTML, /&lt;img src=x onerror=alert\(1\)&gt;/);
  assert.doesNotMatch(runtime.app.innerHTML, /<img src=x onerror=alert\(1\)>/);

  runtime.decideAuthorization({ id: request.id, decision: 'rechazar', comment: '<comentario de Gerencia>' });
  runtime.renderScreen('authorizations');
  assert.match(runtime.app.innerHTML, /Historial de decisión/);
  assert.match(runtime.app.innerHTML, /&lt;comentario de Gerencia&gt;/);
  assert.doesNotMatch(runtime.app.innerHTML, /<comentario de Gerencia>/);
});

test('offline blocks every Gerencia business action without mutation, persistence, queueing, or source execution', async () => {
  const runtime = await createAppRuntime();
  runtime.login('8101', '7314');
  const request = runtime.authorizations[0];
  const snapshot = JSON.stringify({ request, dashboard: runtime.getDashboard() });

  runtime.state.connected = false;
  for (const action of [
    () => runtime.decideAuthorization({ id: request.id, decision: 'aprobar', comment: 'No debe guardar.' }),
    () => runtime.exportReport(),
    () => runtime.shareReport(),
  ]) {
    const result = action();
    assert.deepEqual({ ...result }, { ok: false, error: 'Se requiere conexión a internet.' });
    assert.equal(runtime.state.notice, 'Se requiere conexión a internet.');
  }

  assert.equal(JSON.stringify({ request, dashboard: runtime.getDashboard() }), snapshot);
  for (const forbidden of ['queue', 'operationsQueue', 'localStorage', 'indexedDB', 'createSale', 'changePrice', 'adjustInventory', 'physicalLoad', 'stampInvoice', 'applyPayment', 'reconcileBank']) {
    assert.equal(forbidden in runtime.state, false, `state must not expose ${forbidden}`);
    assert.equal(forbidden in runtime, false, `Gerencia must not expose ${forbidden}`);
  }
});

test('report export and sharing are connected-only demonstrations with an accessible connection toggle', async () => {
  const runtime = await createAppRuntime();
  runtime.login('8101', '7314');

  assert.match(runtime.app.innerHTML, /Simular conexión/);
  assert.match(runtime.app.innerHTML, /data-action="toggle-connection"[^>]*aria-pressed="true"/);
  assert.equal(runtime.navigate('reports'), true);

  const exported = runtime.exportReport();
  assert.deepEqual({ ...exported }, {
    ok: true,
    message: 'Exportación preparada',
    report: runtime.buildReport(),
  });
  assert.match(runtime.app.innerHTML, /Exportación preparada/);
  const shared = runtime.shareReport();
  assert.deepEqual({ ...shared }, {
    ok: true,
    message: 'Enlace demostrativo listo',
    report: runtime.buildReport(),
  });
  assert.match(runtime.app.innerHTML, /Enlace demostrativo listo/);

  runtime.listeners.click({ target: { closest: (selector) => (selector === '[data-action]' ? { dataset: { action: 'toggle-connection' } } : null) } });
  assert.equal(runtime.state.connected, false);
  assert.match(runtime.app.innerHTML, /data-action="toggle-connection"[^>]*aria-pressed="false"/);
  assert.equal(runtime.focusedSelectors.at(-1), '#connection-toggle');
});

test('Más gives Gerencia an online-only explanation, profile and help, while the source stays free of persistence and operational handlers', async () => {
  const runtime = await createAppRuntime();
  runtime.login('8101', '7314');
  runtime.navigate('more');

  for (const label of ['Perfil de empleado', 'Mariana Vega', 'Rol: Gerencia', 'Conexión obligatoria', 'Ayuda']) {
    assert.match(runtime.app.innerHTML, new RegExp(label));
  }

  const html = await readFile(mockupPath, 'utf8');
  assert.doesNotMatch(html, /localStorage|indexedDB|operationsQueue/i);
  assert.doesNotMatch(html, /createSale|changePrice|adjustInventory|physicalLoad|stampInvoice|applyPayment|reconcileBank/);
  for (const breakpoint of ['min-width:600px', 'min-width:900px']) assert.match(html, new RegExp(breakpoint));
  assert.match(html, /article class="(?:kpi|alert|tray|card)/);
});

test('shared-filter reports retain four executive summaries and a visible, non-operational demo audit', async () => {
  const runtime = await createAppRuntime();
  runtime.login('8101', '7314');
  runtime.navigate('reports');

  assert.equal(runtime.state.reportAudit.length, 0);
  assert.equal(runtime.state.reportResult, null);
  for (const label of ['Ventas y cobranza', 'Crédito', 'Cargas', 'Rutas']) assert.match(runtime.app.innerHTML, new RegExp(label));

  runtime.state.filters.cedis = 'CEDIS Uruapan';
  runtime.renderScreen('reports');
  const filtered = runtime.buildReport();
  assert.equal(filtered.summary.sales, 360000);
  assert.equal(filtered.summary.collections, 280000);
  assert.match(runtime.app.innerHTML, /\$360,000/);

  const operationalSnapshot = JSON.stringify({ authorizations: runtime.authorizations, dashboard: runtime.getDashboard() });
  runtime.exportReport();
  assert.deepEqual({
    action: runtime.state.reportResult.action,
    name: runtime.state.reportResult.name,
    summary: runtime.state.reportResult.summary,
  }, {
    action: 'export',
    name: 'gerencia-mes-actual-cedis-uruapan-todas.csv',
    summary: 'Ventas $360,000 · Cobranza $280,000 · Crédito $430,000 · Cargas 14 de 14 · Rutas 7 de 8',
  });
  assert.equal(runtime.state.reportAudit.length, 1);
  assert.equal(runtime.state.reportAudit[0], runtime.state.reportResult);
  assert.match(runtime.app.innerHTML, /gerencia-mes-actual-cedis-uruapan-todas\.csv/);
  assert.match(runtime.app.innerHTML, /Cargas 14 de 14/);

  runtime.shareReport();
  assert.equal(runtime.state.reportAudit.length, 2);
  assert.equal(runtime.state.reportAudit[1].action, 'share');
  assert.equal(JSON.stringify({ authorizations: runtime.authorizations, dashboard: runtime.getDashboard() }), operationalSnapshot);
});

test('report audit snapshots its actor, ISO time, structured filters, and normalized route-specific names', async () => {
  const runtime = await createAppRuntime();
  runtime.login('8101', '7314');
  runtime.navigate('reports');

  runtime.state.filters.route = 'Ruta Norte';
  runtime.exportReport();
  const exported = runtime.state.reportAudit[0];
  runtime.state.filters.route = 'Ruta Poniente';
  runtime.shareReport();
  const shared = runtime.state.reportAudit[1];

  assert.equal(exported.name, 'gerencia-mes-actual-todos-ruta-norte.csv');
  assert.equal(shared.name, 'gerencia-mes-actual-todos-ruta-poniente.csv');
  assert.notEqual(exported.name, shared.name);
  for (const entry of [exported, shared]) {
    assert.equal(entry.actor, 'Mariana Vega · Gerencia');
    assert.match(entry.fechaHora, /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}\.\d{3}Z$/);
    assert.deepEqual({ ...entry.filters }, { period: 'Mes actual', cedis: 'Todos', route: entry === exported ? 'Ruta Norte' : 'Ruta Poniente' });
  }
  assert.notEqual(exported.filters, runtime.state.filters);
  assert.match(runtime.app.innerHTML, /Historial demostrativo/);
  assert.match(runtime.app.innerHTML, /Mariana Vega · Gerencia/);
  assert.match(runtime.app.innerHTML, /Ruta Norte/);
  assert.match(runtime.app.innerHTML, /Ruta Poniente/);
});

test('Gerencia keeps one page main landmark, an accessible login header, and the 1440px workspace ceiling', async () => {
  const runtime = await createAppRuntime();
  const html = await readFile(mockupPath, 'utf8');

  assert.match(html, /<body><div id="app"><\/div>/);
  assert.doesNotMatch(html, /<main id="app">/);
  assert.match(runtime.app.innerHTML, /<main class="screen login"/);
  assert.equal((runtime.app.innerHTML.match(/<main\b/g) || []).length, 1);
  assert.match(runtime.app.innerHTML, /class="brand-logo"/);
  assert.match(runtime.app.innerHTML, /data-action="toggle-connection"[^>]*aria-pressed="true"/);
  assert.match(runtime.app.innerHTML, /name="employee" inputmode="numeric" autocomplete="username"/);
  assert.match(runtime.app.innerHTML, /name="pin" type="password" inputmode="numeric" autocomplete="current-password"/);
  assert.match(html, /width:min\(100%,1440px\)/);
});
