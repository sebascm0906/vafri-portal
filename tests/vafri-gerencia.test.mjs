import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import test from 'node:test';
import vm from 'node:vm';

const mockupPath = new URL('../mockups/vafri-gerencia.html', import.meta.url);

async function createAppRuntime() {
  const html = await readFile(mockupPath, 'utf8');
  const script = html.match(/<script>([\s\S]*)<\/script>/)[1];
  const listeners = {};
  const app = {
    innerHTML: '',
    addEventListener(type, listener) { listeners[type] = listener; },
    querySelector() { return { focus() {} }; },
  };
  const window = {};
  vm.runInNewContext(script, {
    window,
    document: { querySelector: (selector) => (selector === '#app' ? app : null) },
  });
  return { app, listeners, ...window.__gerenciaTestApi };
}

test('Gerencia offers a demo employee login and authorization navigation', async () => {
  const html = await readFile(mockupPath, 'utf8');
  for (const label of ['Vafri Gerencia', 'Número de empleado', 'PIN', 'Autorizaciones']) {
    assert.ok(html.includes(label), `expected ${label}`);
  }
});

test('four pending authorization contexts include their mandatory operational information', async () => {
  const runtime = await createAppRuntime();
  const byType = Object.fromEntries(runtime.authorizations.map((entry) => [entry.type, entry]));

  assert.deepEqual(Object.keys(byType).sort(), ['carga', 'credito', 'fiscal', 'ruta']);
  assert.deepEqual(Object.keys(byType.credito.context).sort(), ['antiguedad', 'cliente', 'historialPago', 'limiteActual', 'limitePropuesto', 'motivo', 'saldo']);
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
    'AUT-FI-01': ['Asignación actual', 'Tipo fiscal', 'Motivo fiscal'],
  };

  for (const [id, labels] of Object.entries(labelsByAuthorization)) {
    runtime.openAuthorization(id);
    runtime.renderScreen('authorizations');
    for (const label of labels) assert.match(runtime.app.innerHTML, new RegExp(label));
  }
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
