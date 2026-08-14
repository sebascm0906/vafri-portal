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
  const selectionRanges = [];
  const app = {
    get innerHTML() { return renderedHtml; },
    set innerHTML(value) { renderedHtml = value; },
    addEventListener(type, listener) { listeners[type] = listener; },
    querySelector(selector) {
      return {
        focus() { focusedSelectors.push(selector); },
        setSelectionRange(start, end) { selectionRanges.push({ selector, start, end }); },
      };
    },
  };
  const window = {};
  const context = {
    window,
    document: { querySelector: (selector) => (selector === '#app' ? app : null) },
  };

  vm.runInNewContext(script, context);
  return { app, listeners, focusedSelectors, selectionRanges, ...window.__contabilidadTestApi };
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

test('client search finds fictional refaccionaria and taller accounts by name, code, and phone', async () => {
  const runtime = await createAppRuntime();

  assert.equal(runtime.searchClients('motor norte')[0].id, 'CLI-REF-001');
  assert.equal(runtime.searchClients('CLI-TAL-002')[0].name, 'Taller El Pistón, S.A. de C.V.');
  assert.equal(runtime.searchClients('55 5555 0147')[0].id, 'CLI-TAL-002');
});

test('opening a client exposes account identity, assignments, balance, open documents, aging, payments, and audit trail', async () => {
  const runtime = await createAppRuntime();

  const profile = runtime.openClient('CLI-TAL-002');
  const openDocuments = runtime.getOpenDocuments('CLI-TAL-002');

  assert.equal(profile.name, 'Taller El Pistón, S.A. de C.V.');
  assert.equal(profile.route, 'Ruta 12 · Poniente');
  assert.equal(profile.taxRegime, 'S.A. de C.V.');
  assert.equal(profile.assignedTo, 'RESICO');
  assert.equal(profile.balance, 28450);
  assert.deepEqual([...openDocuments.map((document) => document.number)], ['FAC-2026-00418', 'NTA-2026-00073']);
  assert.equal(profile.accountStatus.label, 'Rojo · 60+ días · ventas bloqueadas');
  assert.equal(profile.accountStatus.blocked, true);
  assert.ok(profile.appliedPayments.length > 0);
  assert.ok(profile.auditTrail.length > 0);
});

test('opening a different client clears the previously selected document', async () => {
  const runtime = await createAppRuntime();

  runtime.state.selectedDocumentId = 'DOC-391';
  runtime.openClient('CLI-TAL-002');

  assert.equal(runtime.state.selectedClientId, 'CLI-TAL-002');
  assert.equal(runtime.state.selectedDocumentId, null);
});

test('account semáforo is derived from the oldest open document and blocks sales from 60 days', async () => {
  const runtime = await createAppRuntime();

  assert.deepEqual({ ...runtime.getAccountStatus('CLI-REF-001') }, {
    color: 'verde', label: 'Verde · al corriente', maxDaysOpen: 18, blocked: false,
  });

  runtime.documents.find((document) => document.number === 'FAC-2026-00391').daysOpen = 29;
  assert.deepEqual({ ...runtime.getAccountStatus('CLI-REF-001') }, {
    color: 'verde', label: 'Verde · al corriente', maxDaysOpen: 29, blocked: false,
  });

  runtime.documents.find((document) => document.number === 'FAC-2026-00391').daysOpen = 45;
  assert.deepEqual({ ...runtime.getAccountStatus('CLI-REF-001') }, {
    color: 'amarillo', label: 'Amarillo · 30–59 días', maxDaysOpen: 45, blocked: false,
  });

  runtime.documents.find((document) => document.number === 'FAC-2026-00391').daysOpen = 59;
  assert.deepEqual({ ...runtime.getAccountStatus('CLI-REF-001') }, {
    color: 'amarillo', label: 'Amarillo · 30–59 días', maxDaysOpen: 59, blocked: false,
  });

  runtime.documents.find((document) => document.number === 'FAC-2026-00391').daysOpen = 60;
  assert.deepEqual({ ...runtime.getAccountStatus('CLI-REF-001') }, {
    color: 'rojo', label: 'Rojo · 60+ días · ventas bloqueadas', maxDaysOpen: 60, blocked: true,
  });
});

test('accounts UI renders the selected account details and escapes dynamic client content', async () => {
  const runtime = await createAppRuntime();

  runtime.login('5204', '1947');
  const client = runtime.clients.find((entry) => entry.id === 'CLI-TAL-002');
  client.route = '<Ruta Poniente>';
  runtime.openClient(client.id);
  runtime.navigate('accounts');

  assert.match(runtime.app.innerHTML, /Taller El Pistón, S.A. de C.V./);
  assert.match(runtime.app.innerHTML, /&lt;Ruta Poniente&gt;/);
  assert.match(runtime.app.innerHTML, /RESICO/);
  assert.match(runtime.app.innerHTML, /Saldo abierto/);
  assert.match(runtime.app.innerHTML, /FAC-2026-00418/);
  assert.doesNotMatch(runtime.app.innerHTML, /<Ruta Poniente>/);
});

test('Cuentas search input filters result buttons and opens the selected account through delegated events', async () => {
  const runtime = await createAppRuntime();

  runtime.login('5204', '1947');
  runtime.navigate('accounts');
  runtime.listeners.input({
    target: {
      value: 'pistón',
      matches: (selector) => selector === '[data-input="client-search"]',
    },
  });

  assert.equal(runtime.state.accountSearch, 'pistón');
  assert.match(runtime.app.innerHTML, /data-action="open-client" data-client-id="CLI-TAL-002"/);
  assert.doesNotMatch(runtime.app.innerHTML, /CLI-REF-001/);

  runtime.listeners.click({
    target: {
      closest: (selector) => (selector === '[data-action="open-client"]'
        ? { dataset: { action: 'open-client', clientId: 'CLI-TAL-002' } }
        : null),
    },
  });

  assert.equal(runtime.state.selectedClientId, 'CLI-TAL-002');
  assert.match(runtime.app.innerHTML, /Taller El Pistón, S\.A\. de C\.V\./);
  assert.match(runtime.app.innerHTML, /Documentos abiertos/);
});

test('Cuentas search keeps focus and caret while typing multi-character names, codes, and phones', async () => {
  const runtime = await createAppRuntime();
  const typeSearch = (value) => {
    for (let index = 1; index <= value.length; index += 1) {
      const typed = value.slice(0, index);
      runtime.listeners.input({
        target: {
          value: typed,
          selectionStart: typed.length,
          selectionEnd: typed.length,
          matches: (selector) => selector === '[data-input="client-search"]',
        },
      });
    }
  };

  runtime.login('5204', '1947');
  runtime.navigate('accounts');
  runtime.focusedSelectors.length = 0;
  runtime.selectionRanges.length = 0;

  typeSearch('pistón');
  assert.match(runtime.app.innerHTML, /data-client-id="CLI-TAL-002"/);
  typeSearch('CLI-TAL-002');
  assert.match(runtime.app.innerHTML, /data-client-id="CLI-TAL-002"/);
  typeSearch('55 5555 0147');
  assert.match(runtime.app.innerHTML, /data-client-id="CLI-TAL-002"/);

  const totalKeystrokes = 'pistón'.length + 'CLI-TAL-002'.length + '55 5555 0147'.length;
  assert.equal(runtime.focusedSelectors.filter((selector) => selector === '#client-search').length, totalKeystrokes);
  assert.deepEqual(runtime.selectionRanges.at(-1), {
    selector: '#client-search', start: '55 5555 0147'.length, end: '55 5555 0147'.length,
  });
});

test('Cuentas keeps the composing input in place and filters when composition ends', async () => {
  const runtime = await createAppRuntime();

  runtime.login('5204', '1947');
  runtime.navigate('accounts');
  const initialMarkup = runtime.app.innerHTML;

  runtime.listeners.input({
    isComposing: true,
    target: {
      value: 'Pist', selectionStart: 4, selectionEnd: 4,
      matches: (selector) => selector === '[data-input="client-search"]',
    },
  });

  assert.equal(runtime.state.accountSearch, 'Pist');
  assert.equal(runtime.app.innerHTML, initialMarkup);

  runtime.listeners.compositionend({
    target: {
      value: 'Pistón', selectionStart: 6, selectionEnd: 6,
      matches: (selector) => selector === '[data-input="client-search"]',
    },
  });

  assert.equal(runtime.state.accountSearch, 'Pistón');
  assert.match(runtime.app.innerHTML, /data-client-id="CLI-TAL-002"/);
  assert.equal(runtime.focusedSelectors.at(-1), '#client-search');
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

test('pending transfer COB-301 leaves its client and documents unchanged', async () => {
  const runtime = await createAppRuntime();
  const payment = runtime.getPayment('COB-301');
  const client = runtime.clients.find((entry) => entry.id === payment.clientId);
  const document = runtime.documents.find((entry) => entry.id === 'DOC-073');
  const initialBalance = client.balance;
  const initialDocumentBalance = document.balance;

  assert.equal(payment.status, 'Pendiente de validar');
  assert.equal(client.balance, initialBalance);
  assert.equal(document.balance, initialDocumentBalance);
  assert.equal(document.open, true);
});

test('validating a transfer requires reference and proof but does not apply its balance', async () => {
  const runtime = await createAppRuntime();
  runtime.login('5204', '1947');
  const payment = runtime.getPayment('COB-301');
  const client = runtime.clients.find((entry) => entry.id === payment.clientId);
  const document = runtime.documents.find((entry) => entry.id === 'DOC-073');
  const initialBalance = client.balance;
  const initialDocumentBalance = document.balance;
  const initialAuditCount = runtime.auditTrail.length;

  assert.deepEqual({ ...runtime.validatePayment('COB-301') }, {
    ok: false, error: 'La transferencia requiere referencia y comprobante.',
  });
  assert.equal(payment.status, 'Pendiente de validar');
  assert.deepEqual({ ...runtime.validatePayment('COB-301', {
    reference: 'SPEI-847291', proof: 'comprobante-cob-301.pdf',
  }) }, { ok: true, payment });
  assert.equal(payment.status, 'Validado');
  assert.equal(client.balance, initialBalance);
  assert.equal(document.balance, initialDocumentBalance);
  assert.equal(runtime.auditTrail.length, initialAuditCount + 1);
  const { timestamp, ...validationAudit } = { ...runtime.auditTrail.at(-1) };
  assert.match(timestamp, /^\d{4}-\d{2}-\d{2}T/);
  assert.deepEqual(validationAudit, {
    clientId: payment.clientId,
    employeeId: '5204',
    employeeName: 'María López',
    paymentId: 'COB-301',
    documentId: null,
    previousStatus: 'Pendiente de validar',
    nextStatus: 'Validado',
    amount: 6350,
    reference: 'SPEI-847291',
    evidence: 'comprobante-cob-301.pdf',
    observation: '',
    motive: 'Validación de COB-301',
  });
});

test('returning a pending payment requires an observation and never changes balances', async () => {
  const runtime = await createAppRuntime();
  runtime.login('5204', '1947');
  const payment = runtime.getPayment('COB-301');
  const client = runtime.clients.find((entry) => entry.id === payment.clientId);
  const document = runtime.documents.find((entry) => entry.id === 'DOC-073');
  const initialBalance = client.balance;
  const initialDocumentBalance = document.balance;
  const initialAuditCount = runtime.auditTrail.length;

  assert.deepEqual({ ...runtime.returnPayment('COB-301') }, {
    ok: false, error: 'Registra una observación para devolver el pago.',
  });
  assert.deepEqual({ ...runtime.returnPayment('COB-301', 'Comprobante ilegible') }, { ok: true, payment });
  assert.equal(payment.status, 'Devuelto con observación');
  assert.equal(payment.observation, 'Comprobante ilegible');
  assert.equal(client.balance, initialBalance);
  assert.equal(document.balance, initialDocumentBalance);
  assert.equal(runtime.auditTrail.length, initialAuditCount + 1);
  const { timestamp, ...returnAudit } = { ...runtime.auditTrail.at(-1) };
  assert.match(timestamp, /^\d{4}-\d{2}-\d{2}T/);
  assert.deepEqual(returnAudit, {
    clientId: payment.clientId,
    employeeId: '5204',
    employeeName: 'María López',
    paymentId: 'COB-301',
    documentId: null,
    previousStatus: 'Pendiente de validar',
    nextStatus: 'Devuelto con observación',
    amount: 6350,
    reference: '',
    evidence: '',
    observation: 'Comprobante ilegible',
    motive: 'Devolución de COB-301',
  });
});

test('payment application rejects pending, cross-client, closed, and overpaid documents', async () => {
  const runtime = await createAppRuntime();
  runtime.login('5204', '1947');
  const payment = runtime.getPayment('COB-301');
  const document = runtime.documents.find((entry) => entry.id === 'DOC-073');
  const initialBalance = document.balance;

  assert.deepEqual({ ...runtime.applyPayment({ paymentId: 'COB-301', documentId: 'DOC-073' }) }, {
    ok: false, error: 'Solo se pueden aplicar pagos validados.',
  });
  runtime.validatePayment('COB-301', { reference: 'SPEI-847291', proof: 'comprobante-cob-301.pdf' });
  assert.deepEqual({ ...runtime.applyPayment({ paymentId: 'COB-301', documentId: 'DOC-391' }) }, {
    ok: false, error: 'El documento no corresponde al cliente del pago.',
  });
  document.open = false;
  assert.deepEqual({ ...runtime.applyPayment({ paymentId: 'COB-301', documentId: 'DOC-073' }) }, {
    ok: false, error: 'Solo se pueden aplicar documentos abiertos.',
  });
  document.open = true;
  payment.amount = initialBalance + 1;
  assert.deepEqual({ ...runtime.applyPayment({ paymentId: 'COB-301', documentId: 'DOC-073' }) }, {
    ok: false, error: 'El pago excede el saldo del documento.',
  });
  assert.equal(document.balance, initialBalance);
  assert.equal(document.open, true);
});

test('a validated payment applies once, closes its document, and creates a complete audit entry', async () => {
  const runtime = await createAppRuntime();
  runtime.login('5204', '1947');
  const payment = runtime.getPayment('COB-301');
  const client = runtime.clients.find((entry) => entry.id === payment.clientId);
  const document = runtime.documents.find((entry) => entry.id === 'DOC-073');
  const previousClientBalance = client.balance;
  const previousDocumentBalance = document.balance;
  const previousAuditCount = runtime.auditTrail.length;

  runtime.validatePayment('COB-301', { reference: 'SPEI-847291', proof: 'comprobante-cob-301.pdf' });
  assert.deepEqual({ ...runtime.applyPayment({ paymentId: 'COB-301', documentId: 'DOC-073' }) }, { ok: true, payment, document });

  assert.equal(payment.status, 'Aplicado');
  assert.equal(document.balance, 0);
  assert.equal(document.status, 'Aplicado');
  assert.equal(document.open, false);
  assert.equal(client.balance, previousClientBalance - previousDocumentBalance);
  assert.deepEqual([...runtime.getOpenDocuments(client.id).map((entry) => entry.id)], ['DOC-418']);
  assert.equal(runtime.auditTrail.length, previousAuditCount + 2);
  const { timestamp, ...applicationAudit } = { ...runtime.auditTrail.at(-1) };
  assert.match(timestamp, /^\d{4}-\d{2}-\d{2}T/);
  assert.deepEqual(applicationAudit, {
    clientId: client.id,
    employeeId: '5204',
    employeeName: 'María López',
    paymentId: 'COB-301',
    documentId: document.id,
    previousStatus: 'Validado',
    nextStatus: 'Aplicado',
    previousBalance: previousDocumentBalance,
    nextBalance: 0,
    amount: payment.amount,
    reference: 'SPEI-847291',
    evidence: 'comprobante-cob-301.pdf',
    observation: '',
    motive: 'Aplicación de COB-301 a NTA-2026-00073',
  });
  runtime.openClient(client.id);
  runtime.navigate('accounts');
  assert.match(runtime.app.innerHTML, /Empleado 5204/);
  assert.match(runtime.app.innerHTML, /Pago COB-301<\/strong> · Pendiente de validar → Validado/);
  assert.match(runtime.app.innerHTML, /Referencia: SPEI-847291 · Comprobante: comprobante-cob-301\.pdf/);
  assert.match(runtime.app.innerHTML, /Pago COB-301<\/strong> · Validado → Aplicado/);
  assert.match(runtime.app.innerHTML, /Documento aplicado: NTA-2026-00073/);
  assert.match(runtime.app.innerHTML, /Aplicación de COB-301 a NTA-2026-00073/);
  assert.match(runtime.app.innerHTML, /NTA-2026-00073 · \$6,350\.00 → \$0\.00/);
  assert.deepEqual({ ...runtime.applyPayment({ paymentId: 'COB-301', documentId: 'DOC-073' }) }, {
    ok: false, error: 'Solo se pueden aplicar pagos validados.',
  });
  assert.equal(runtime.auditTrail.length, previousAuditCount + 2);
});

test('a validated payment preserves an open document with its remaining balance', async () => {
  const runtime = await createAppRuntime();
  runtime.login('5204', '1947');
  const payment = runtime.getPayment('COB-301');
  const client = runtime.clients.find((entry) => entry.id === payment.clientId);
  const document = runtime.documents.find((entry) => entry.id === 'DOC-073');
  payment.amount = 2500;

  runtime.validatePayment('COB-301', { reference: 'SPEI-847291', proof: 'comprobante-cob-301.pdf' });
  assert.equal(runtime.applyPayment({ paymentId: 'COB-301', documentId: 'DOC-073' }).ok, true);

  assert.equal(payment.status, 'Aplicado');
  assert.equal(document.balance, 3850);
  assert.equal(document.status, 'Parcial');
  assert.equal(document.open, true);
  assert.equal(client.balance, 25950);
  const profile = runtime.openClient(client.id);
  assert.equal(profile.appliedPayments.at(-1).reference, 'SPEI-847291');
  assert.equal(profile.appliedPayments.at(-1).amount, 2500);
  runtime.navigate('accounts');
  assert.match(runtime.app.innerHTML, /Saldo pendiente · <span class="document-amount">\$3,850\.00/);
});

test('payment mutations reject unauthenticated or non-Contabilidad callers without changing state', async () => {
  const runtime = await createAppRuntime();
  const payment = runtime.getPayment('COB-301');
  const client = runtime.clients.find((entry) => entry.id === payment.clientId);
  const document = runtime.documents.find((entry) => entry.id === 'DOC-073');
  const snapshot = () => ({
    status: payment.status, reference: payment.reference, proof: payment.proof, observation: payment.observation,
    clientBalance: client.balance, documentBalance: document.balance, auditCount: runtime.auditTrail.length,
  });
  const initial = snapshot();

  for (const employee of [null, { number: '7001', name: 'Diego Ventas', role: 'Ventas' }]) {
    runtime.state.employee = employee;
    assert.deepEqual({ ...runtime.validatePayment('COB-301', { reference: 'SPEI-1', proof: 'proof.pdf' }) }, {
      ok: false, error: 'Se requiere una sesión activa de Contabilidad.',
    });
    assert.deepEqual({ ...runtime.returnPayment('COB-301', 'Sin autorización') }, {
      ok: false, error: 'Se requiere una sesión activa de Contabilidad.',
    });
    assert.deepEqual({ ...runtime.applyPayment({ paymentId: 'COB-301', documentId: 'DOC-073' }) }, {
      ok: false, error: 'Se requiere una sesión activa de Contabilidad.',
    });
    assert.deepEqual(snapshot(), initial);
  }
});

test('zero, negative, and non-finite payment amounts cannot validate or apply', async () => {
  for (const invalidAmount of [0, -1, Number.NaN]) {
    const runtime = await createAppRuntime();
    runtime.login('5204', '1947');
    const payment = runtime.getPayment('COB-301');
    const client = runtime.clients.find((entry) => entry.id === payment.clientId);
    const document = runtime.documents.find((entry) => entry.id === 'DOC-073');
    payment.amount = invalidAmount;
    const initial = { status: payment.status, clientBalance: client.balance, documentBalance: document.balance, auditCount: runtime.auditTrail.length };

    assert.deepEqual({ ...runtime.validatePayment('COB-301', { reference: 'SPEI-1', proof: 'proof.pdf' }) }, {
      ok: false, error: 'El monto del pago debe ser mayor a cero.',
    });
    payment.status = 'Validado';
    assert.deepEqual({ ...runtime.applyPayment({ paymentId: 'COB-301', documentId: 'DOC-073' }) }, {
      ok: false, error: 'El monto del pago debe ser mayor a cero.',
    });
    assert.equal(payment.status, 'Validado');
    assert.equal(client.balance, initial.clientBalance);
    assert.equal(document.balance, initial.documentBalance);
    assert.equal(runtime.auditTrail.length, initial.auditCount);
  }
});

test('delegated Cobros handlers enforce the session guard and create audited transitions', async () => {
  const runtime = await createAppRuntime();
  const payment = runtime.getPayment('COB-301');
  let prevented = false;
  const validationForm = {
    matches: (selector) => selector === '[data-form="validate-payment"]',
    dataset: { paymentId: 'COB-301' },
    elements: { reference: { value: 'SPEI-847291' }, proof: { value: 'comprobante-cob-301.pdf' } },
  };

  runtime.listeners.submit({ target: validationForm, preventDefault() { prevented = true; } });
  assert.equal(prevented, true);
  assert.equal(payment.status, 'Pendiente de validar');
  assert.equal(runtime.auditTrail.length, 3);
  assert.match(runtime.state.notice, /sesión activa de Contabilidad/);

  runtime.login('5204', '1947');
  runtime.navigate('collections');
  runtime.listeners.submit({ target: validationForm, preventDefault() {} });
  assert.equal(payment.status, 'Validado');
  runtime.listeners.click({
    target: {
      closest: (selector) => (selector === '[data-action="apply-payment"]'
        ? { dataset: { paymentId: 'COB-301', documentId: 'DOC-073' } } : null),
    },
  });
  assert.equal(payment.status, 'Aplicado');
  assert.equal(runtime.auditTrail.length, 5);

  const returnRuntime = await createAppRuntime();
  returnRuntime.login('5204', '1947');
  returnRuntime.navigate('collections');
  returnRuntime.listeners.submit({
    target: {
      matches: (selector) => selector === '[data-form="return-payment"]',
      dataset: { paymentId: 'COB-301' }, elements: { observation: { value: 'Datos incompletos' } },
    },
    preventDefault() {},
  });
  assert.equal(returnRuntime.getPayment('COB-301').status, 'Devuelto con observación');
  assert.equal(returnRuntime.auditTrail.length, 4);
});

test('Cobros shows pending payment actions and the unclosed cash demo payment', async () => {
  const runtime = await createAppRuntime();
  runtime.login('5204', '1947');
  runtime.navigate('collections');

  assert.equal(runtime.getPayment('COB-302').method, 'Efectivo');
  assert.equal(runtime.getPayment('COB-302').status, 'Pendiente de validar');
  assert.match(runtime.app.innerHTML, /COB-301/);
  assert.match(runtime.app.innerHTML, /COB-302/);
  assert.match(runtime.app.innerHTML, /Validar/);
  assert.match(runtime.app.innerHTML, /Devolver/);
});

test('Cobros retains transfer evidence and its applied document target', async () => {
  const runtime = await createAppRuntime();
  runtime.login('5204', '1947');
  runtime.validatePayment('COB-301', { reference: 'SPEI-847291', proof: 'comprobante-cob-301.pdf' });
  runtime.navigate('collections');

  assert.match(runtime.app.innerHTML, /Referencia: SPEI-847291/);
  assert.match(runtime.app.innerHTML, /Comprobante: comprobante-cob-301\.pdf/);

  runtime.applyPayment({ paymentId: 'COB-301', documentId: 'DOC-073' });
  runtime.renderScreen('collections');
  assert.match(runtime.app.innerHTML, /Aplicado a: NTA-2026-00073/);
});

test('audit rendering branches by transition and never formats missing balances as NaN', async () => {
  const runtime = await createAppRuntime();
  runtime.login('5204', '1947');
  runtime.validatePayment('COB-301', { reference: 'SPEI-847291', proof: 'comprobante-cob-301.pdf' });
  runtime.applyPayment({ paymentId: 'COB-301', documentId: 'DOC-073' });
  runtime.auditTrail.push({
    clientId: 'CLI-TAL-002', timestamp: '2026-08-14T12:00:00.000Z', employeeId: '5204', employeeName: 'María López',
    paymentId: 'COB-MAL', documentId: null, previousStatus: 'Pendiente de validar', nextStatus: 'Devuelto con observación',
    previousBalance: Number.NaN, nextBalance: undefined, amount: 500, reference: '', evidence: '', observation: 'Información pendiente', motive: 'Prueba incompleta',
  });

  runtime.openClient('CLI-TAL-002');
  runtime.navigate('accounts');
  assert.match(runtime.app.innerHTML, /Pago COB-301<\/strong> · Pendiente de validar → Validado/);
  assert.match(runtime.app.innerHTML, /Pago COB-301<\/strong> · Validado → Aplicado/);
  assert.match(runtime.app.innerHTML, /Referencia: SPEI-847291 · Comprobante: comprobante-cob-301\.pdf/);
  assert.match(runtime.app.innerHTML, /Documento aplicado: NTA-2026-00073/);
  assert.match(runtime.app.innerHTML, /Observación: Información pendiente/);
  assert.doesNotMatch(runtime.app.innerHTML, /NaN/);
});

test('a malformed delegated return form reports the required observation without throwing', async () => {
  const runtime = await createAppRuntime();
  runtime.login('5204', '1947');
  runtime.navigate('collections');

  assert.doesNotThrow(() => runtime.listeners.submit({
    target: {
      matches: (selector) => selector === '[data-form="return-payment"]',
      dataset: { paymentId: 'COB-301' }, elements: {},
    },
    preventDefault() {},
  }));
  assert.equal(runtime.getPayment('COB-301').status, 'Pendiente de validar');
  assert.match(runtime.state.notice, /Registra una observación/);
});

test('timbrarDocument rejects a document unless invoice was requested exactly', async () => {
  const runtime = await createAppRuntime();
  runtime.login('5204', '1947');
  const document = runtime.documents.find((entry) => entry.id === 'DOC-073');
  const before = { ...document };

  assert.deepEqual({ ...runtime.timbrarDocument('DOC-073') }, {
    ok: false, error: 'El documento no tiene factura solicitada.',
  });
  assert.deepEqual({ ...document }, before);
});

test('timbrarDocument resolves the sociedad override and only marks the confirmed demo as Timbrado', async () => {
  const runtime = await createAppRuntime();
  runtime.login('5204', '1947');
  const document = runtime.documents.find((entry) => entry.id === 'DOC-418');
  const before = { ...document };

  const correction = runtime.correctFiscalEntity({
    clientId: document.clientId, entityType: 'sociedad', entity: 'S.A. de C.V.', reason: 'Cliente confirmó sus datos fiscales.',
  });
  assert.equal(correction.ok, true);
  assert.deepEqual({ ...runtime.resolveFiscalEntity(document.clientId, true) }, {
    entityType: 'sociedad', entity: 'S.A. de C.V.', source: 'override',
  });

  const result = runtime.timbrarDocument(document.id);
  assert.equal(result.ok, true);
  assert.equal(result.fiscalEntity, 'S.A. de C.V.');
  assert.deepEqual({ ...document }, { ...before, status: 'Timbrado' });
  assert.equal('uuid' in document, false);
  assert.equal('xml' in document, false);
  assert.deepEqual({ ...runtime.timbrarDocument(document.id) }, {
    ok: false, error: 'El documento ya está timbrado.',
  });
});

test('Documentos exposes the RESICO route when the invoice was not requested', async () => {
  const runtime = await createAppRuntime();
  runtime.login('5204', '1947');
  runtime.navigate('documents');

  assert.match(runtime.app.innerHTML, /NTA-2026-00073/);
  assert.match(runtime.app.innerHTML, /Factura no solicitada/);
  assert.match(runtime.app.innerHTML, /Ruta fiscal: RESICO/);
});

test('correctFiscalEntity requires a reason and only accepts sociedad or resico', async () => {
  const runtime = await createAppRuntime();
  runtime.login('5204', '1947');
  const assignments = runtime.fiscalAssignments.map((assignment) => ({ ...assignment }));

  assert.deepEqual({ ...runtime.correctFiscalEntity({
    clientId: 'CLI-TAL-002', entityType: 'sociedad', entity: 'S.A. de C.V.', reason: ' ',
  }) }, { ok: false, error: 'Registra el motivo de la corrección fiscal.' });
  assert.deepEqual({ ...runtime.correctFiscalEntity({
    clientId: 'CLI-TAL-002', entityType: 'persona_física', entity: 'Ana López', reason: 'Tipo inválido.',
  }) }, { ok: false, error: 'Selecciona sociedad o RESICO.' });
  assert.deepEqual(runtime.fiscalAssignments.map((assignment) => ({ ...assignment })), assignments);
});

test('correctFiscalEntity creates an immediate cloned override and complete fiscal audit', async () => {
  const runtime = await createAppRuntime();
  runtime.login('5204', '1947');
  const original = runtime.fiscalAssignments.find((assignment) => assignment.clientId === 'CLI-TAL-002');
  const beforeAudit = runtime.fiscalAuditTrail.length;

  const result = runtime.correctFiscalEntity({
    clientId: 'CLI-TAL-002', entityType: 'sociedad', entity: 'Vafri Comercializadora, S.A. de C.V.', reason: 'Constancia fiscal actualizada.',
  });

  assert.equal(result.ok, true);
  const override = runtime.fiscalOverrides.find((entry) => entry.clientId === 'CLI-TAL-002');
  assert.notEqual(override, original);
  assert.deepEqual({ ...override }, {
    clientId: 'CLI-TAL-002', sociedad: 'Vafri Comercializadora, S.A. de C.V.', resico: 'RESICO',
  });
  assert.equal(original.sociedad, 'S.A. de C.V.');
  assert.equal(original.resico, 'RESICO');
  const audit = runtime.fiscalAuditTrail.at(-1);
  assert.equal(runtime.fiscalAuditTrail.length, beforeAudit + 1);
  assert.deepEqual({ ...audit, timestamp: 'time' }, {
    clientId: 'CLI-TAL-002', oldEntity: 'S.A. de C.V.', newEntity: 'Vafri Comercializadora, S.A. de C.V.', entityType: 'sociedad',
    employeeId: '5204', employeeName: 'María López', timestamp: 'time', motive: 'Constancia fiscal actualizada.',
  });
  assert.match(audit.timestamp, /^\d{4}-\d{2}-\d{2}T/);
});

test('fiscal assignments resolve Sociedad for a requested invoice and RESICO otherwise', async () => {
  const runtime = await createAppRuntime();
  const assignment = runtime.fiscalAssignments.find((entry) => entry.clientId === 'CLI-TAL-002');

  assert.deepEqual({ ...assignment }, { clientId: 'CLI-TAL-002', sociedad: 'S.A. de C.V.', resico: 'RESICO' });
  assert.deepEqual({ ...runtime.resolveFiscalEntity('CLI-TAL-002', true) }, {
    entityType: 'sociedad', entity: 'S.A. de C.V.', source: 'assignment',
  });
  assert.deepEqual({ ...runtime.resolveFiscalEntity('CLI-TAL-002', false) }, {
    entityType: 'resico', entity: 'RESICO', source: 'assignment',
  });
});

test('sequential fiscal corrections preserve both entity routes in the cloned override', async () => {
  const runtime = await createAppRuntime();
  runtime.login('5204', '1947');

  assert.equal(runtime.correctFiscalEntity({
    clientId: 'CLI-TAL-002', entityType: 'sociedad', entity: 'Grupo Vafri, S.A. de C.V.', reason: 'Constancia de sociedad.',
  }).ok, true);
  assert.equal(runtime.correctFiscalEntity({
    clientId: 'CLI-TAL-002', entityType: 'resico', entity: 'RESICO actualizado', reason: 'Constancia RESICO.',
  }).ok, true);

  const override = runtime.fiscalOverrides.at(-1);
  assert.deepEqual({ ...override }, {
    clientId: 'CLI-TAL-002', sociedad: 'Grupo Vafri, S.A. de C.V.', resico: 'RESICO actualizado',
  });
  assert.equal(runtime.resolveFiscalEntity('CLI-TAL-002', true).entity, 'Grupo Vafri, S.A. de C.V.');
  assert.equal(runtime.resolveFiscalEntity('CLI-TAL-002', false).entity, 'RESICO actualizado');
});

test('Documentos renders fiscal correction audit with prior, new, type, actor, time, and motive', async () => {
  const runtime = await createAppRuntime();
  runtime.login('5204', '1947');
  runtime.correctFiscalEntity({
    clientId: 'CLI-TAL-002', entityType: 'sociedad', entity: 'Grupo Vafri, S.A. de C.V.', reason: 'Constancia fiscal verificada.',
  });
  runtime.navigate('documents');

  assert.match(runtime.app.innerHTML, /Correcciones fiscales/);
  assert.match(runtime.app.innerHTML, /Anterior: S.A. de C.V./);
  assert.match(runtime.app.innerHTML, /Nueva: Grupo Vafri, S.A. de C.V./);
  assert.match(runtime.app.innerHTML, /Tipo: Sociedad/);
  assert.match(runtime.app.innerHTML, /María López/);
  assert.match(runtime.app.innerHTML, /Constancia fiscal verificada./);
  assert.match(runtime.app.innerHTML, /T\d{2}:\d{2}:/);
});

test('fiscal document mutations require an active Contabilidad session', async () => {
  const runtime = await createAppRuntime();
  const document = runtime.documents.find((entry) => entry.id === 'DOC-418');
  const before = { ...document };

  for (const employee of [null, { number: '7001', name: 'Diego Ventas', role: 'Ventas' }]) {
    runtime.state.employee = employee;
    assert.deepEqual({ ...runtime.timbrarDocument('DOC-418') }, {
      ok: false, error: 'Se requiere una sesión activa de Contabilidad.',
    });
    assert.deepEqual({ ...runtime.correctFiscalEntity({
      clientId: 'CLI-TAL-002', entityType: 'sociedad', entity: 'S.A. de C.V.', reason: 'Sin autorización.',
    }) }, { ok: false, error: 'Se requiere una sesión activa de Contabilidad.' });
    assert.deepEqual({ ...document }, before);
    assert.equal(runtime.fiscalOverrides.length, 0);
    assert.equal(runtime.fiscalAuditTrail.length, 0);
  }
});

test('fiscal selects have the same 44px target and visible keyboard focus as other controls', async () => {
  const html = await readFile(mockupPath, 'utf8');

  assert.match(html, /button, input, select \{ min-height: 44px;/);
  assert.match(html, /button:focus-visible, input:focus-visible, select:focus-visible \{/);
});

test('delegated fiscal form submit records the correction and delegated timbrar click updates only the demo status', async () => {
  const runtime = await createAppRuntime();
  runtime.login('5204', '1947');
  runtime.navigate('documents');
  let prevented = false;

  runtime.listeners.submit({
    target: {
      matches: (selector) => selector === '[data-form="correct-fiscal"]',
      elements: {
        clientId: { value: 'CLI-TAL-002' }, entityType: { value: 'sociedad' },
        entity: { value: 'Grupo Vafri, S.A. de C.V.' }, reason: { value: 'Constancia validada.' },
      },
    },
    preventDefault() { prevented = true; },
  });
  assert.equal(prevented, true);
  assert.equal(runtime.fiscalAuditTrail.length, 1);
  assert.equal(runtime.fiscalOverrides.at(-1).sociedad, 'Grupo Vafri, S.A. de C.V.');
  assert.equal(runtime.state.notice, 'Corrección fiscal registrada.');

  runtime.listeners.click({
    target: {
      closest: (selector) => (selector === '[data-action="timbrar-document"]'
        ? { dataset: { documentId: 'DOC-418' } } : null),
    },
  });
  const document = runtime.documents.find((entry) => entry.id === 'DOC-418');
  assert.equal(document.status, 'Timbrado');
  assert.equal(runtime.state.notice, 'Documento DOC-418 marcado Timbrado.');
  assert.equal('uuid' in document, false);
  assert.equal('xml' in document, false);
});

test('delegated fiscal handlers reject malformed fields and unauthorised correction or timbrado', async () => {
  const runtime = await createAppRuntime();

  assert.doesNotThrow(() => runtime.listeners.submit({
    target: {
      matches: (selector) => selector === '[data-form="correct-fiscal"]',
      elements: {},
    },
    preventDefault() {},
  }));
  assert.equal(runtime.state.notice, 'Se requiere una sesión activa de Contabilidad.');
  assert.equal(runtime.fiscalAuditTrail.length, 0);

  runtime.login('5204', '1947');
  runtime.listeners.submit({
    target: {
      matches: (selector) => selector === '[data-form="correct-fiscal"]',
      elements: {},
    },
    preventDefault() {},
  });
  assert.equal(runtime.state.notice, 'Registra el motivo de la corrección fiscal.');
  assert.equal(runtime.fiscalAuditTrail.length, 0);

  runtime.state.employee = null;
  runtime.listeners.click({
    target: {
      closest: (selector) => (selector === '[data-action="timbrar-document"]'
        ? { dataset: { documentId: 'DOC-418' } } : null),
    },
  });
  assert.equal(runtime.state.notice, 'Se requiere una sesión activa de Contabilidad.');
  assert.equal(runtime.documents.find((entry) => entry.id === 'DOC-418').status, 'Abierto');
});

test('a cash cut with a difference cannot close without a reason', async () => {
  const runtime = await createAppRuntime();
  runtime.login('5204', '1947');
  const cut = runtime.getCashCut('COR-401');
  const before = { ...cut };
  const auditCount = runtime.auditTrail.length;

  assert.equal(runtime.closeCashCut({ cutId: cut.id, receivedAmount: cut.expectedAmount - 100, reason: '  ' }), null);
  assert.deepEqual({ ...cut }, before);
  assert.equal(runtime.auditTrail.length, auditCount);
});

test('cash cuts reject non-finite and negative received amounts without mutation', async () => {
  for (const receivedAmount of [Number.NaN, Number.POSITIVE_INFINITY, -1]) {
    const runtime = await createAppRuntime();
    runtime.login('5204', '1947');
    const cut = runtime.getCashCut('COR-401');
    const before = { ...cut };
    const auditCount = runtime.auditTrail.length;

    assert.equal(runtime.closeCashCut({ cutId: cut.id, receivedAmount, reason: 'Diferencia revisada.' }), null);
    assert.deepEqual({ ...cut }, before);
    assert.equal(runtime.auditTrail.length, auditCount);
  }
});

test('cash cuts reject absent or blank received amounts without mutation', async () => {
  for (const receivedAmount of [undefined, null, '', '   ']) {
    const runtime = await createAppRuntime();
    runtime.login('5204', '1947');
    const cut = runtime.getCashCut('COR-401');
    const before = { ...cut };
    const auditCount = runtime.auditTrail.length;

    assert.equal(runtime.closeCashCut({ cutId: cut.id, receivedAmount, reason: 'Diferencia revisada.' }), null);
    assert.deepEqual({ ...cut }, before);
    assert.equal(runtime.auditTrail.length, auditCount);
  }
});

test('cash cuts retain explicit numeric zero input when zero is the expected amount', async () => {
  for (const receivedAmount of [0, '0']) {
    const runtime = await createAppRuntime();
    runtime.login('5204', '1947');
    const cut = runtime.getCashCut('COR-402');
    cut.expectedAmount = 0;

    assert.equal(runtime.closeCashCut({ cutId: cut.id, receivedAmount, reason: '' }), cut);
    assert.equal(cut.receivedAmount, 0);
    assert.equal(cut.difference, 0);
    assert.equal(cut.reason, null);
  }
});

test('a justified cash-cut difference closes once, retains the difference, and links seller cash payments', async () => {
  const runtime = await createAppRuntime();
  runtime.login('5204', '1947');
  const cut = runtime.getCashCut('COR-401');
  const auditCount = runtime.auditTrail.length;

  const result = runtime.closeCashCut({ cutId: cut.id, receivedAmount: 1850, reason: '  Billete deteriorado documentado.  ' });

  assert.equal(result.id, cut.id);
  assert.deepEqual({ ...cut, paymentIds: [...cut.paymentIds] }, {
    id: 'COR-401', sellerId: '7001', sellerName: 'Diego Ventas', expectedAmount: 2000,
    receivedAmount: 1850, difference: -150, reason: 'Billete deteriorado documentado.',
    status: 'Cerrado', paymentIds: ['COB-302'],
  });
  assert.deepEqual([...cut.paymentIds.map((paymentId) => runtime.getPayment(paymentId).id)], ['COB-302']);
  assert.equal(runtime.getPayment('COB-302').sellerId, cut.sellerId);
  assert.equal(runtime.closeCashCut({ cutId: cut.id, receivedAmount: 2000, reason: 'Segundo intento' }), null);
  assert.equal(runtime.auditTrail.length, auditCount + 1);
  assert.deepEqual({ ...runtime.auditTrail.at(-1), timestamp: 'time' }, {
    action: 'corte_cerrado', cutId: 'COR-401', employeeId: '5204', employeeName: 'María López',
    expectedAmount: 2000, receivedAmount: 1850, difference: -150,
    reason: 'Billete deteriorado documentado.', timestamp: 'time',
  });
});

test('an equal cash cut closes without a reason and leaves a cash-cut audit entry', async () => {
  const runtime = await createAppRuntime();
  runtime.login('5204', '1947');
  const cut = runtime.getCashCut('COR-402');
  const auditCount = runtime.auditTrail.length;

  assert.equal(runtime.closeCashCut({ cutId: cut.id, receivedAmount: cut.expectedAmount, reason: '  ' }), cut);
  assert.equal(cut.receivedAmount, cut.expectedAmount);
  assert.equal(cut.difference, 0);
  assert.equal(cut.reason, null);
  assert.equal(cut.status, 'Cerrado');
  assert.equal(runtime.auditTrail.length, auditCount + 1);
  assert.equal(runtime.auditTrail.at(-1).action, 'corte_cerrado');
  assert.equal(runtime.auditTrail.at(-1).reason, null);
});

test('cash-cut mutations require an active Contabilidad session', async () => {
  const runtime = await createAppRuntime();
  const cut = runtime.getCashCut('COR-401');
  const before = { ...cut };

  assert.equal(runtime.closeCashCut({ cutId: cut.id, receivedAmount: cut.expectedAmount, reason: '' }), null);
  assert.deepEqual({ ...cut }, before);
});

test('cash-cut UI shows expected, received, difference, seller, linked payments, and prevents a duplicate close', async () => {
  const runtime = await createAppRuntime();
  runtime.login('5204', '1947');
  runtime.navigate('more');

  assert.match(runtime.app.innerHTML, /Cortes de efectivo/);
  assert.match(runtime.app.innerHTML, /Esperado/);
  assert.match(runtime.app.innerHTML, /Recibido/);
  assert.match(runtime.app.innerHTML, /Diferencia/);
  assert.match(runtime.app.innerHTML, /Diego Ventas/);
  assert.match(runtime.app.innerHTML, /COB-302/);
  assert.match(runtime.app.innerHTML, /data-form="close-cash-cut"/);

  runtime.listeners.submit({
    target: {
      matches: (selector) => selector === '[data-form="close-cash-cut"]',
      dataset: { cutId: 'COR-401' },
      elements: { receivedAmount: { value: '2000' }, reason: { value: '' } },
    },
    preventDefault() {},
  });

  assert.equal(runtime.getCashCut('COR-401').status, 'Cerrado');
  assert.equal(runtime.state.notice, 'Corte COR-401 cerrado.');
  assert.match(runtime.app.innerHTML, /Estado: Cerrado/);
  assert.doesNotMatch(runtime.app.innerHTML, /data-form="close-cash-cut" data-cut-id="COR-401"/);
});

test('associated cash-payment action navigates to Cobros, selects, and focuses that payment', async () => {
  const runtime = await createAppRuntime();
  runtime.login('5204', '1947');
  runtime.navigate('more');

  assert.match(runtime.app.innerHTML, /data-action="open-cash-payment" data-payment-id="COB-302"/);
  runtime.listeners.click({
    target: {
      closest: (selector) => (selector === '[data-action="open-cash-payment"]'
        ? { dataset: { paymentId: 'COB-302' } } : null),
    },
  });

  assert.equal(runtime.state.screen, 'collections');
  assert.equal(runtime.state.selectedPaymentId, 'COB-302');
  assert.match(runtime.app.innerHTML, /id="payment-COB-302" data-payment-selected="true"/);
  assert.equal(runtime.focusedSelectors.at(-1), '#payment-COB-302');
});

test('an unreasoned cash-cut difference preserves its draft, announces the specific error, and focuses motive', async () => {
  const runtime = await createAppRuntime();
  runtime.login('5204', '1947');
  runtime.navigate('more');

  runtime.listeners.submit({
    target: {
      matches: (selector) => selector === '[data-form="close-cash-cut"]',
      dataset: { cutId: 'COR-401' },
      elements: { receivedAmount: { value: '1850' }, reason: { value: '  ' } },
    },
    preventDefault() {},
  });

  assert.equal(runtime.getCashCut('COR-401').status, 'Pendiente');
  assert.deepEqual({ ...runtime.state.cashCutDrafts['COR-401'] }, { receivedAmount: '1850', reason: '  ' });
  assert.match(runtime.app.innerHTML, /role="alert"[^>]*>Registra un motivo para cerrar un corte con diferencia\./);
  assert.match(runtime.app.innerHTML, /name="receivedAmount"[^>]*value="1850"/);
  assert.match(runtime.app.innerHTML, /name="reason" value="  "/);
  assert.equal(runtime.focusedSelectors.at(-1), '#cash-cut-COR-401-reason');
});

test('a closed cash cut renders its own audit with actor, time, expected, received, difference, and reason', async () => {
  const runtime = await createAppRuntime();
  runtime.login('5204', '1947');
  runtime.navigate('more');

  runtime.listeners.submit({
    target: {
      matches: (selector) => selector === '[data-form="close-cash-cut"]',
      dataset: { cutId: 'COR-401' },
      elements: { receivedAmount: { value: '1850' }, reason: { value: 'Arqueo documentado.' } },
    },
    preventDefault() {},
  });

  assert.match(runtime.app.innerHTML, /Bitácora del corte/);
  assert.match(runtime.app.innerHTML, /María López \(5204\)/);
  assert.match(runtime.app.innerHTML, /Esperado: \$2,000\.00 · Recibido: \$1,850\.00 · Diferencia: -\$150\.00/);
  assert.match(runtime.app.innerHTML, /Motivo: Arqueo documentado\./);
  assert.match(runtime.app.innerHTML, /T\d{2}:\d{2}:/);
});

test('offline mode blocks every contabilidad mutation without changing its records', async () => {
  const runtime = await createAppRuntime();
  runtime.login('5204', '1947');
  runtime.state.connected = false;
  const payment = runtime.getPayment('COB-301');
  const document = runtime.documents.find((entry) => entry.id === 'DOC-418');
  const cut = runtime.getCashCut('COR-401');
  const snapshot = {
    payment: { ...payment }, document: { ...document }, cut: { ...cut },
    auditCount: runtime.auditTrail.length, overrideCount: runtime.fiscalOverrides.length,
    fiscalAuditCount: runtime.fiscalAuditTrail.length,
  };

  for (const result of [
    runtime.validatePayment('COB-301', { reference: 'SPEI-847291', proof: 'comprobante.pdf' }),
    runtime.returnPayment('COB-301', 'Comprobante ilegible'),
    runtime.applyPayment({ paymentId: 'COB-301', documentId: 'DOC-073' }),
    runtime.timbrarDocument('DOC-418'),
    runtime.correctFiscalEntity({ clientId: 'CLI-TAL-002', entityType: 'sociedad', entity: 'Grupo Vafri, S.A. de C.V.', reason: 'Corrección.' }),
  ]) {
    assert.equal(result.ok, false);
    assert.match(result.error, /Se requiere conexión a internet/);
  }
  assert.equal(runtime.closeCashCut({ cutId: 'COR-401', receivedAmount: 2000, reason: '' }), null);
  assert.deepEqual({ ...payment }, snapshot.payment);
  assert.deepEqual({ ...document }, snapshot.document);
  assert.deepEqual({ ...cut }, snapshot.cut);
  assert.equal(runtime.auditTrail.length, snapshot.auditCount);
  assert.equal(runtime.fiscalOverrides.length, snapshot.overrideCount);
  assert.equal(runtime.fiscalAuditTrail.length, snapshot.fiscalAuditCount);
});

test('offline delegated handlers keep the connection notice and do not stage mutations', async () => {
  const runtime = await createAppRuntime();
  runtime.login('5204', '1947');
  runtime.state.connected = false;
  runtime.navigate('collections');
  runtime.listeners.submit({
    target: {
      matches: (selector) => selector === '[data-form="validate-payment"]',
      dataset: { paymentId: 'COB-301' }, elements: { reference: { value: 'SPEI-847291' }, proof: { value: 'comprobante.pdf' } },
    },
    preventDefault() {},
  });
  assert.match(runtime.state.notice, /Se requiere conexión a internet/);
  assert.equal(runtime.getPayment('COB-301').status, 'Pendiente de validar');

  runtime.navigate('more');
  runtime.listeners.submit({
    target: {
      matches: (selector) => selector === '[data-form="close-cash-cut"]',
      dataset: { cutId: 'COR-401' }, elements: { receivedAmount: { value: '2000' }, reason: { value: '' } },
    },
    preventDefault() {},
  });
  assert.match(runtime.state.notice, /Se requiere conexión a internet/);
  assert.equal(runtime.getCashCut('COR-401').status, 'Pendiente');
  assert.equal(runtime.state.cashCutDrafts['COR-401'], undefined);
});

test('connection simulation is an accessible non-persistent 44px control', async () => {
  const html = await readFile(mockupPath, 'utf8');

  assert.match(html, /data-action="toggle-connection"[^>]*aria-pressed=/);
  assert.match(html, />Simular conexión</);
  assert.match(html, /\.connection-toggle \{[^}]*min-height: 44px/);
  for (const forbidden of ['localStorage', 'indexedDB', 'operationsQueue', 'queue', 'reconciliation', 'conciliación', 'banco', 'inventory', 'inventario', 'load', 'carga', 'driver', 'chofer', 'prices', 'precio', 'discounts', 'descuento']) {
    assert.equal(html.includes(forbidden), false, `must not add ${forbidden}`);
  }
});

test('home exposes five count-aware navigation cards with status color and empty states', async () => {
  const runtime = await createAppRuntime();
  runtime.login('5204', '1947');

  for (const label of ['Pagos pendientes', 'Documentos por timbrar', 'Cuentas vencidas', 'Excepciones fiscales', 'Cortes de caja pendientes']) {
    assert.match(runtime.app.innerHTML, new RegExp(label));
  }
  assert.match(runtime.app.innerHTML, /home-card-status--/);
  assert.match(runtime.app.innerHTML, /Sin correcciones fiscales registradas/);
  const homeCards = runtime.app.innerHTML.match(/<article class="home-card">[\s\S]*?<\/article>/g) || [];
  assert.equal(homeCards.length, 5);
  for (const card of homeCards) {
    assert.match(card, /<h2>[^<]+<\/h2>/);
    assert.match(card, /<p>[^<]+<\/p>/);
    assert.doesNotMatch(card, /<button[^>]*>[\s\S]*?<h2>/);
    assert.doesNotMatch(card, /<button[^>]*>[\s\S]*?<p>/);
  }
  runtime.listeners.click({
    target: { closest: (selector) => (selector === '[data-nav]' ? { dataset: { nav: 'collections' } } : null) },
  });
  assert.equal(runtime.state.screen, 'collections');
});

test('fiscal exception card counts recorded fiscal overrides instead of unresolved route assignments', async () => {
  const runtime = await createAppRuntime();
  runtime.login('5204', '1947');
  runtime.correctFiscalEntity({
    clientId: 'CLI-TAL-002', entityType: 'sociedad', entity: 'Grupo Vafri, S.A. de C.V.', reason: 'Constancia actualizada.',
  });
  runtime.navigate('home');

  assert.match(runtime.app.innerHTML, /1 corrección fiscal registrada/);
});

test('offline delegated return, application, fiscal correction, and timbrado preserve the connection notice', async () => {
  const runtime = await createAppRuntime();
  runtime.login('5204', '1947');
  runtime.state.connected = false;
  const payment = runtime.getPayment('COB-301');
  const document = runtime.documents.find((entry) => entry.id === 'DOC-418');
  const starting = {
    payment: { ...payment }, document: { ...document }, overrideCount: runtime.fiscalOverrides.length,
    fiscalAuditCount: runtime.fiscalAuditTrail.length, auditCount: runtime.auditTrail.length,
  };

  runtime.listeners.submit({
    target: {
      matches: (selector) => selector === '[data-form="return-payment"]',
      dataset: { paymentId: 'COB-301' }, elements: { observation: { value: 'Datos incompletos' } },
    },
    preventDefault() {},
  });
  assert.match(runtime.state.notice, /Se requiere conexión a internet/);

  runtime.listeners.click({
    target: { closest: (selector) => (selector === '[data-action="apply-payment"]' ? { dataset: { paymentId: 'COB-301', documentId: 'DOC-073' } } : null) },
  });
  assert.match(runtime.state.notice, /Se requiere conexión a internet/);

  runtime.listeners.submit({
    target: {
      matches: (selector) => selector === '[data-form="correct-fiscal"]',
      elements: {
        clientId: { value: 'CLI-TAL-002' }, entityType: { value: 'sociedad' },
        entity: { value: 'Grupo Vafri, S.A. de C.V.' }, reason: { value: 'Constancia actualizada.' },
      },
    },
    preventDefault() {},
  });
  assert.match(runtime.state.notice, /Se requiere conexión a internet/);

  runtime.listeners.click({
    target: { closest: (selector) => (selector === '[data-action="timbrar-document"]' ? { dataset: { documentId: 'DOC-418' } } : null) },
  });
  assert.match(runtime.state.notice, /Se requiere conexión a internet/);
  assert.deepEqual({ ...payment }, starting.payment);
  assert.deepEqual({ ...document }, starting.document);
  assert.equal(runtime.fiscalOverrides.length, starting.overrideCount);
  assert.equal(runtime.fiscalAuditTrail.length, starting.fiscalAuditCount);
  assert.equal(runtime.auditTrail.length, starting.auditCount);
});

test('cash cut reason input only describes an error when one is rendered', async () => {
  const runtime = await createAppRuntime();
  runtime.login('5204', '1947');
  runtime.navigate('more');

  assert.doesNotMatch(runtime.app.innerHTML, /id="cash-cut-COR-401-reason" aria-describedby=""/);
  assert.doesNotMatch(runtime.app.innerHTML, /id="cash-cut-COR-401-reason"[^>]*aria-describedby=/);
});

test('Más combines cash cuts with the signed-in employee profile and accounting help', async () => {
  const runtime = await createAppRuntime();
  runtime.login('5204', '1947');
  runtime.navigate('more');

  for (const content of ['Perfil de empleado', 'María López', 'Número de empleado: 5204', 'Rol: Contabilidad', 'Conectado', 'Ayuda', 'Cortes de efectivo']) {
    assert.match(runtime.app.innerHTML, new RegExp(content));
  }
  assert.match(runtime.app.innerHTML, /Consulta los cobros, documentos, cuentas y cortes de efectivo/);
});

test('home and operational screens render real primary trays with contextual desktop detail panels', async () => {
  const runtime = await createAppRuntime();
  runtime.login('5204', '1947');

  for (const screen of ['home', 'collections', 'documents', 'accounts']) {
    runtime.navigate(screen);
    assert.match(runtime.app.innerHTML, /<section class="workspace workspace-grid">/);
    assert.match(runtime.app.innerHTML, /<div class="workspace-primary">/);
    assert.match(runtime.app.innerHTML, /<aside class="workspace-detail"/);
  }

  const html = await readFile(mockupPath, 'utf8');
  assert.match(html, /\.workspace-grid \{ grid-template-columns: minmax\(0, 1fr\) minmax\(360px, \.8fr\);/);
  assert.match(html, /@media \(min-width: 900px\)/);
});
