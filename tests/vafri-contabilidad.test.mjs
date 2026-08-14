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

  assert.equal(payment.status, 'Pendiente');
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

  assert.deepEqual({ ...runtime.validatePayment('COB-301') }, {
    ok: false, error: 'La transferencia requiere referencia y comprobante.',
  });
  assert.equal(payment.status, 'Pendiente');
  assert.deepEqual({ ...runtime.validatePayment('COB-301', {
    reference: 'SPEI-847291', proof: 'comprobante-cob-301.pdf',
  }) }, { ok: true, payment });
  assert.equal(payment.status, 'Validado');
  assert.equal(client.balance, initialBalance);
  assert.equal(document.balance, initialDocumentBalance);
});

test('returning a pending payment requires an observation and never changes balances', async () => {
  const runtime = await createAppRuntime();
  runtime.login('5204', '1947');
  const payment = runtime.getPayment('COB-301');
  const client = runtime.clients.find((entry) => entry.id === payment.clientId);
  const document = runtime.documents.find((entry) => entry.id === 'DOC-073');
  const initialBalance = client.balance;
  const initialDocumentBalance = document.balance;

  assert.deepEqual({ ...runtime.returnPayment('COB-301') }, {
    ok: false, error: 'Registra una observación para devolver el pago.',
  });
  assert.deepEqual({ ...runtime.returnPayment('COB-301', 'Comprobante ilegible') }, { ok: true, payment });
  assert.equal(payment.status, 'Devuelto');
  assert.equal(payment.observation, 'Comprobante ilegible');
  assert.equal(client.balance, initialBalance);
  assert.equal(document.balance, initialDocumentBalance);
});

test('payment application rejects pending, cross-client, closed, and overpaid documents', async () => {
  const runtime = await createAppRuntime();
  runtime.login('5204', '1947');
  const payment = runtime.getPayment('COB-301');
  const document = runtime.documents.find((entry) => entry.id === 'DOC-073');
  const initialBalance = document.balance;

  assert.deepEqual({ ...runtime.applyPayment('COB-301', 'DOC-073') }, {
    ok: false, error: 'Solo se pueden aplicar pagos validados.',
  });
  runtime.validatePayment('COB-301', { reference: 'SPEI-847291', proof: 'comprobante-cob-301.pdf' });
  assert.deepEqual({ ...runtime.applyPayment('COB-301', 'DOC-391') }, {
    ok: false, error: 'El documento no corresponde al cliente del pago.',
  });
  document.open = false;
  assert.deepEqual({ ...runtime.applyPayment('COB-301', 'DOC-073') }, {
    ok: false, error: 'Solo se pueden aplicar documentos abiertos.',
  });
  document.open = true;
  payment.amount = initialBalance + 1;
  assert.deepEqual({ ...runtime.applyPayment('COB-301', 'DOC-073') }, {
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
  assert.deepEqual({ ...runtime.applyPayment('COB-301', 'DOC-073') }, { ok: true, payment, document });

  assert.equal(payment.status, 'Aplicado');
  assert.equal(document.balance, 0);
  assert.equal(document.status, 'Aplicado');
  assert.equal(document.open, false);
  assert.equal(client.balance, previousClientBalance - previousDocumentBalance);
  assert.deepEqual([...runtime.getOpenDocuments(client.id).map((entry) => entry.id)], ['DOC-418']);
  assert.equal(runtime.auditTrail.length, previousAuditCount + 1);
  assert.deepEqual({ ...runtime.auditTrail.at(-1) }, {
    clientId: client.id,
    employee: '5204',
    documentId: document.id,
    previousBalance: previousDocumentBalance,
    nextBalance: 0,
    amount: payment.amount,
    motive: 'Aplicación de COB-301 a NTA-2026-00073',
  });
  runtime.openClient(client.id);
  runtime.navigate('accounts');
  assert.match(runtime.app.innerHTML, /Empleado 5204/);
  assert.match(runtime.app.innerHTML, /Aplicación de COB-301 a NTA-2026-00073/);
  assert.match(runtime.app.innerHTML, /NTA-2026-00073 · \$6,350\.00 → \$0\.00/);
  assert.deepEqual({ ...runtime.applyPayment('COB-301', 'DOC-073') }, {
    ok: false, error: 'Solo se pueden aplicar pagos validados.',
  });
  assert.equal(runtime.auditTrail.length, previousAuditCount + 1);
});

test('a validated payment preserves an open document with its remaining balance', async () => {
  const runtime = await createAppRuntime();
  runtime.login('5204', '1947');
  const payment = runtime.getPayment('COB-301');
  const client = runtime.clients.find((entry) => entry.id === payment.clientId);
  const document = runtime.documents.find((entry) => entry.id === 'DOC-073');
  payment.amount = 2500;

  runtime.validatePayment('COB-301', { reference: 'SPEI-847291', proof: 'comprobante-cob-301.pdf' });
  assert.equal(runtime.applyPayment('COB-301', 'DOC-073').ok, true);

  assert.equal(payment.status, 'Aplicado');
  assert.equal(document.balance, 3850);
  assert.equal(document.status, 'Parcial');
  assert.equal(document.open, true);
  assert.equal(client.balance, 25950);
});

test('Cobros shows pending payment actions and the unclosed cash demo payment', async () => {
  const runtime = await createAppRuntime();
  runtime.login('5204', '1947');
  runtime.navigate('collections');

  assert.equal(runtime.getPayment('COB-302').method, 'Efectivo');
  assert.equal(runtime.getPayment('COB-302').status, 'Pendiente');
  assert.match(runtime.app.innerHTML, /COB-301/);
  assert.match(runtime.app.innerHTML, /COB-302/);
  assert.match(runtime.app.innerHTML, /Validar/);
  assert.match(runtime.app.innerHTML, /Devolver/);
});
