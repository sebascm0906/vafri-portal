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
  return { app, listeners, ...window.__atencionTestApi };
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

test('client search finds refaccionarias by name, phone, and code', async () => {
  const runtime = await createAppRuntime();

  assert.deepEqual(
    Array.from(runtime.searchClients('frenos'), (client) => client.name),
    ['Refaccionaria Frenos del Centro'],
  );
  assert.deepEqual(
    Array.from(runtime.searchClients('443 201 4488'), (client) => client.id),
    ['CLI-101'],
  );
  assert.deepEqual(
    Array.from(runtime.searchClients('RC-014'), (client) => client.id),
    ['CLI-101'],
  );
});

test('opening CLI-101 renders its customer profile and schedule', async () => {
  const runtime = await createAppRuntime();

  runtime.openClient('CLI-101');

  assert.equal(runtime.state.selectedClientId, 'CLI-101');
  for (const expectedContent of [
    'Refaccionaria Frenos del Centro',
    '443 201 4488',
    'Ruta Centro 14',
    'Martes',
    'Secuencia 3',
    '19 ago · 10:30',
    '$1,240',
    '$1,680',
    'Al corriente',
    'Bloqueado hasta la 3.ª compra',
    'Preventas',
    'Urgencias',
  ]) {
    assert.match(runtime.app.innerHTML, new RegExp(expectedContent.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')));
  }
});

test('client search renders HTML-like text as escaped content', async () => {
  const runtime = await createAppRuntime();

  runtime.searchClients('<img src=x onerror=alert(1)>');

  assert.match(runtime.app.innerHTML, /&lt;img src=x onerror=alert\(1\)&gt;/);
  assert.doesNotMatch(runtime.app.innerHTML, /<img src=x onerror=alert\(1\)>/);
});

test('contact corrections remain in memory and are visible in the audit trail', async () => {
  const runtime = await createAppRuntime();

  runtime.updateClientContact('CLI-101', { phone: '443 555 0198' }, 'Teléfono confirmado con recepción');
  runtime.openClient('CLI-101');

  assert.match(runtime.app.innerHTML, /443 555 0198/);
  assert.match(runtime.app.innerHTML, /Andrea Ruiz/);
  assert.match(runtime.app.innerHTML, /Contacto/);
  assert.match(runtime.app.innerHTML, /443 201 4488 → 443 555 0198/);
  assert.match(runtime.app.innerHTML, /Teléfono confirmado con recepción/);
});

test('an address-only fiscal correction records the address prior and new state', async () => {
  const runtime = await createAppRuntime();
  const previousAddress = 'Av. Madero 214, Centro, Morelia, Mich.';
  const newAddress = 'Av. Madero 216, Centro, Morelia, Mich.';

  runtime.updateClientFiscal('CLI-101', { address: newAddress }, 'Domicilio confirmado por titular');
  runtime.openClient('CLI-101');

  const [entry] = runtime.state.auditTrail;
  assert.equal(entry.clientId, 'CLI-101');
  assert.equal(entry.field, 'Domicilio fiscal');
  assert.equal(entry.previousValue, previousAddress);
  assert.equal(entry.newValue, newAddress);
  assert.match(runtime.app.innerHTML, /Domicilio fiscal: Av\. Madero 214, Centro, Morelia, Mich\. → Av\. Madero 216, Centro, Morelia, Mich\./);
  assert.doesNotMatch(runtime.app.innerHTML, /RFC010203AB1 → RFC010203AB1/);
});

test('a contact-name correction records the changed field and values', async () => {
  const runtime = await createAppRuntime();

  runtime.updateClientContact('CLI-101', { name: 'Mariana Torres Vega' }, 'Nombre confirmado con la encargada');
  runtime.openClient('CLI-101');

  const [entry] = runtime.state.auditTrail;
  assert.equal(entry.field, 'Nombre de contacto');
  assert.equal(entry.previousValue, 'Mariana Torres');
  assert.equal(entry.newValue, 'Mariana Torres Vega');
  assert.match(runtime.app.innerHTML, /Nombre de contacto: Mariana Torres → Mariana Torres Vega/);
});

test('client activity does not show another client audit entries', async () => {
  const runtime = await createAppRuntime();

  runtime.updateClientContact('CLI-101', { phone: '443 555 0198' }, 'Confirmación exclusiva CLI-101');
  runtime.openClient('CLI-102');

  assert.equal(runtime.state.auditTrail[0].clientId, 'CLI-101');
  assert.doesNotMatch(runtime.app.innerHTML, /Confirmación exclusiva CLI-101/);
  assert.doesNotMatch(runtime.app.innerHTML, /443 201 4488 → 443 555 0198/);
});

test('createPreSale creates a pending mobile-route request without changing the informational catalog', async () => {
  const runtime = await createAppRuntime();
  const catalogSnapshot = JSON.stringify(runtime.productCatalog);

  const preSale = runtime.createPreSale({
    clientId: 'CLI-101',
    lines: [{ productCode: '10026 / 11016', quantity: 2 }],
    deliveryType: 'Ruta móvil',
  });

  assert.equal(preSale.id, 'PRE-001');
  assert.equal(preSale.clientId, 'CLI-101');
  assert.deepEqual(JSON.parse(JSON.stringify(preSale.lines)), [{ productCode: '10026 / 11016', quantity: 2 }]);
  assert.equal(preSale.deliveryType, 'Ruta móvil');
  assert.equal(preSale.requestedVisit, '19 ago · 10:30');
  assert.equal(preSale.status, 'Solicitud pendiente');
  assert.equal(JSON.stringify(runtime.productCatalog), catalogSnapshot);
  assert.equal(runtime.state.preSales.length, 1);
  assert.equal(runtime.state.auditTrail[0].field, 'preventa_creada');
  assert.equal(runtime.state.auditTrail[0].clientId, 'CLI-101');
});

test('createPreSale accepts only an existing client, valid product lines, quantities, and delivery type', async () => {
  const runtime = await createAppRuntime();

  assert.equal(runtime.createPreSale({ clientId: 'CLI-404', lines: [{ productCode: '1005A', quantity: 1 }], deliveryType: 'Ruta móvil' }), false);
  assert.equal(runtime.createPreSale({ clientId: 'CLI-101', lines: [], deliveryType: 'Ruta móvil' }), false);
  assert.equal(runtime.createPreSale({ clientId: 'CLI-101', lines: [{ productCode: '1005A', quantity: 0 }], deliveryType: 'Ruta móvil' }), false);
  assert.equal(runtime.createPreSale({ clientId: 'CLI-101', lines: [{ productCode: 'NO-EXISTE', quantity: 1 }], deliveryType: 'Ruta móvil' }), false);
  assert.equal(runtime.createPreSale({ clientId: 'CLI-101', lines: [{ productCode: '1005A', quantity: 1 }], deliveryType: 'Entrega urgente' }), false);
  assert.equal(runtime.state.preSales.length, 0);
});

test('client profile derives open presales from state after a request is created', async () => {
  const runtime = await createAppRuntime();

  const preSale = runtime.createPreSale({
    clientId: 'CLI-102', lines: [{ productCode: '1005P', quantity: 3 }], deliveryType: 'Paquetería',
  });
  runtime.openClient('CLI-102');

  assert.match(runtime.app.innerHTML, new RegExp(`${preSale.id} · Solicitud pendiente`));
});

test('client profile preserves seeded presales and combines a new request without duplicates', async () => {
  const runtime = await createAppRuntime();

  runtime.openClient('CLI-101');
  assert.match(runtime.app.innerHTML, /PV-8821 · En seguimiento/);

  const preSale = runtime.createPreSale({
    clientId: 'CLI-101', lines: [{ productCode: '1005A', quantity: 1 }], deliveryType: 'Ruta móvil',
  });
  runtime.openClient('CLI-101');

  assert.match(runtime.app.innerHTML, /PV-8821 · En seguimiento/);
  assert.match(runtime.app.innerHTML, new RegExp(`${preSale.id} · Solicitud pendiente`));
  assert.equal((runtime.app.innerHTML.match(/PV-8821 · En seguimiento/g) || []).length, 1);
  assert.equal((runtime.app.innerHTML.match(new RegExp(`${preSale.id} · Solicitud pendiente`, 'g')) || []).length, 1);
});

test('presales screen exposes the informational catalog and no price or discount controls', async () => {
  const runtime = await createAppRuntime();

  runtime.navigate('presales');

  for (const productCode of ['10026 / 11016', '1005A', '1005B', '1005P']) {
    assert.match(runtime.app.innerHTML, new RegExp(productCode.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')));
  }
  assert.match(runtime.app.innerHTML, /Sin reserva ni descuento de inventario/);
  assert.match(runtime.app.innerHTML, /Carga sugerida para Almacén/);
  assert.doesNotMatch(runtime.app.innerHTML, /data-presale-(?:price|discount)|name="(?:price|discount)"|<label[^>]*>[^<]*(?:Precio|Descuento)/i);
});

test('fiscal decisions require customer confirmation and preserve the applicable fiscal entity', async () => {
  const runtime = await createAppRuntime();
  const invoicePreSale = runtime.createPreSale({
    clientId: 'CLI-101', lines: [{ productCode: '1005A', quantity: 1 }], deliveryType: 'Directo desde CEDIS',
  });
  const noInvoicePreSale = runtime.createPreSale({
    clientId: 'CLI-102', lines: [{ productCode: '1005B', quantity: 1 }], deliveryType: 'Paquetería',
  });

  assert.equal(invoicePreSale.fiscalStatus, 'Pendiente de confirmación del cliente');
  assert.equal(invoicePreSale.fiscalEntity, null);
  assert.equal(runtime.recordFiscalDecision(invoicePreSale.id, 'con-factura', 'Vafri Comercial, S.A. de C.V.'), false);
  assert.equal(runtime.recordFiscalDecision(invoicePreSale.id, 'sin-factura'), false);
  assert.equal(runtime.confirmFiscalDecision('PRE-404'), false);
  assert.equal(runtime.confirmFiscalDecision(invoicePreSale.id), true);
  assert.equal(runtime.confirmFiscalDecision(invoicePreSale.id), false);
  assert.equal(runtime.recordFiscalDecision(invoicePreSale.id, 'con-factura', ''), false);
  assert.equal(runtime.recordFiscalDecision(invoicePreSale.id, 'con-factura', 'Otra razón social'), false);
  assert.equal(runtime.recordFiscalDecision(invoicePreSale.id, 'con-factura', 'Vafri Comercial, S.A. de C.V.'), true);
  assert.equal(invoicePreSale.fiscalStatus, 'Con factura');
  assert.equal(invoicePreSale.fiscalEntity, 'Vafri Comercial, S.A. de C.V.');

  assert.equal(runtime.confirmFiscalDecision(noInvoicePreSale.id), true);
  assert.equal(runtime.recordFiscalDecision(noInvoicePreSale.id, 'sin-factura', 'Debe ignorarse'), true);
  assert.equal(noInvoicePreSale.fiscalStatus, 'Sin factura');
  assert.equal(noInvoicePreSale.fiscalEntity, null);
});

test('requestRouteChange requires a reason and traces the previous and next schedule', async () => {
  const runtime = await createAppRuntime();
  const client = runtime.clients.find((candidate) => candidate.id === 'CLI-101');
  const originalSchedule = { visitDay: client.visitDay, sequence: client.sequence };

  assert.equal(typeof runtime.requestRouteChange, 'function');
  assert.equal(runtime.requestRouteChange({
    clientId: client.id, visitDay: 'Miércoles', sequence: 1, reason: '   ',
  }), null);
  assert.equal(runtime.requestRouteChange({
    clientId: client.id, visitDay: 'Miércoles', sequence: 0, reason: 'La secuencia debe ser positiva',
  }), null);
  assert.deepEqual({ visitDay: client.visitDay, sequence: client.sequence }, originalSchedule);
  assert.equal(runtime.state.auditTrail.length, 0);

  const entry = runtime.requestRouteChange({
    clientId: client.id, visitDay: 'Miércoles', sequence: '1', reason: 'Cierre temporal del local el martes',
  });

  assert.equal(client.visitDay, 'Miércoles');
  assert.equal(client.sequence, 1);
  assert.equal(entry.clientId, client.id);
  assert.equal(entry.employee, 'Andrea Ruiz');
  assert.equal(entry.field, 'cambio_ruta');
  assert.equal(entry.previousValue, 'Martes · Secuencia 3');
  assert.equal(entry.newValue, 'Miércoles · Secuencia 1');
  assert.equal(entry.reason, 'Cierre temporal del local el martes');
});

test('createUrgency creates a courier dispatch without changing the regular client schedule', async () => {
  const runtime = await createAppRuntime();
  const client = runtime.clients.find((candidate) => candidate.id === 'CLI-102');
  const scheduleSnapshot = { visitDay: client.visitDay, sequence: client.sequence };

  assert.equal(typeof runtime.createUrgency, 'function');
  const urgency = runtime.createUrgency({
    clientId: client.id,
    lines: [{ productCode: '1005P', quantity: 2 }],
  });

  assert.equal(urgency.id, 'URG-001');
  assert.equal(urgency.clientId, client.id);
  assert.equal(urgency.channel, 'Directo desde CEDIS · Paquetería');
  assert.equal(urgency.collectionVisit, '21 ago · 09:15');
  assert.deepEqual(JSON.parse(JSON.stringify(urgency.routeSnapshot)), scheduleSnapshot);
  assert.deepEqual(JSON.parse(JSON.stringify(urgency.lines)), [{ productCode: '1005P', quantity: 2 }]);
  assert.deepEqual({ visitDay: client.visitDay, sequence: client.sequence }, scheduleSnapshot);
  assert.equal(runtime.state.urgencies.length, 1);
  assert.equal(runtime.state.auditTrail[0].clientId, client.id);
  assert.equal(runtime.state.auditTrail[0].field, 'urgencia_creada');
  assert.equal(runtime.state.auditTrail[0].newValue, 'Directo desde CEDIS · Paquetería');
  assert.equal(runtime.state.auditTrail[0].reason, 'Cobro en próxima visita: 21 ago · 09:15');
});

test('profile route-change errors render an accessible alert and its reason textarea has a 44px control style', async () => {
  const runtime = await createAppRuntime();
  const html = await readFile(mockupPath, 'utf8');
  const profileForm = {
    matches: (selector) => selector === 'form[data-route-change-form]',
    elements: {
      'visit-day': { value: 'Miércoles' },
      sequence: { value: '0' },
      reason: { value: 'Secuencia inválida' },
    },
  };

  runtime.openClient('CLI-101');
  runtime.listeners.submit({ target: profileForm, preventDefault() {} });

  assert.equal(runtime.state.routeChangeNotice, 'Indica un día, una secuencia entera y un motivo para guardar la excepción.');
  assert.match(runtime.app.innerHTML, /role="alert">Indica un día, una secuencia entera y un motivo para guardar la excepción\./);
  assert.match(html, /button, input, select, textarea \{ min-height: 44px; font: inherit; \}/);
  assert.match(runtime.app.innerHTML, /<textarea name="reason" required><\/textarea>/);
});

test('the profile urgency action opens Urgencias with the selected client preselected', async () => {
  const runtime = await createAppRuntime();

  runtime.openClient('CLI-102');
  runtime.listeners.click({
    target: {
      closest: () => ({ dataset: { nav: 'urgencies', urgencyClientId: 'CLI-102' } }),
    },
  });

  assert.equal(runtime.state.screen, 'urgencies');
  assert.equal(runtime.state.urgencyClientId, 'CLI-102');
  assert.match(runtime.app.innerHTML, /<option value="CLI-102" selected>Taller Mecánico La Bujía<\/option>/);
});

test('ALT-203 sent by a salesperson activates its customer immediately when approved', async () => {
  const runtime = await createAppRuntime();
  const application = runtime.applications.find((candidate) => candidate.id === 'ALT-203');

  assert.equal(application.status, 'Enviada por vendedor');
  assert.equal(application.client.active, false);
  assert.equal(runtime.approveApplication('ALT-203'), true);
  assert.equal(application.status, 'Aprobada');
  assert.equal(application.client.active, true);
  assert.equal(application.client.credit.status, 'Bloqueado hasta la 3.ª compra');
  assert.equal(runtime.state.auditTrail[0].field, 'alta_aprobada');
});

test('an application can only be returned with written observations and the decision is audited', async () => {
  const runtime = await createAppRuntime();
  const application = runtime.applications.find((candidate) => candidate.id === 'ALT-203');

  assert.equal(runtime.returnApplication('ALT-203', ''), false);
  assert.equal(application.status, 'Enviada por vendedor');
  assert.equal(runtime.returnApplication('ALT-203', 'Falta confirmar el teléfono del titular'), true);
  assert.equal(application.status, 'Devuelta con observaciones');
  assert.equal(application.observations, 'Falta confirmar el teléfono del titular');
  assert.equal(runtime.state.auditTrail[0].field, 'alta_devuelta');
  assert.equal(runtime.state.auditTrail[0].reason, 'Falta confirmar el teléfono del titular');
});

test('creditProposal is unavailable before three purchases and proposes the average for a current account', async () => {
  const runtime = await createAppRuntime();
  const client = runtime.clients.find((candidate) => candidate.id === 'CLI-101');

  assert.equal(runtime.creditProposal(client), null);
  client.purchases.push(2080);
  client.paymentHistory = 'Al corriente';

  assert.deepEqual(
    JSON.parse(JSON.stringify(runtime.creditProposal(client))),
    {
      averageTicket: 1667,
      proposedLimit: 1667,
      reason: 'Promedio de 3 compras e historial al corriente',
    },
  );
});

test('Altas shows application decisions and a read-only system credit proposal', async () => {
  const runtime = await createAppRuntime();
  const client = runtime.clients.find((candidate) => candidate.id === 'CLI-101');
  client.purchases.push(2080);
  runtime.navigate('signups');

  assert.match(runtime.app.innerHTML, /ALT-203/);
  assert.match(runtime.app.innerHTML, /Enviada por vendedor/);
  assert.match(runtime.app.innerHTML, /Aprobar alta/);
  assert.match(runtime.app.innerHTML, /Devolver con observaciones/);
  assert.match(runtime.app.innerHTML, /Propuesta del sistema/);
  assert.match(runtime.app.innerHTML, /\$1,667/);
  assert.doesNotMatch(runtime.app.innerHTML, /data-credit-(?:adjust|limit)|name="(?:credit|limit|proposed-limit)"|(?:Ajustar|Modificar) (?:l[ií]mite|monto)/i);
});

test('ALT-203 detail exposes the information needed to validate it before approval', async () => {
  const runtime = await createAppRuntime();

  runtime.navigate('signups');

  for (const expectedContent of [
    'Sofía Navarro',
    'Propietaria',
    'sofia@laherradura.mx',
    '443 555 0203',
    'Pendiente de confirmación',
    'Ruta Centro 14',
    'Martes',
    'Secuencia 6',
    '19 ago · 11:15',
    'Solicitud de alta firmada',
    'Lista de precios inicial LP-203',
  ]) {
    assert.match(runtime.app.innerHTML, new RegExp(expectedContent.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')));
  }
  assert.doesNotMatch(runtime.app.innerHTML, /Decisi[oó]n fiscal|Con factura|Sin factura|inventario/i);
});

test('approving ALT-203 through the screen makes the active client searchable and traces it in its profile', async () => {
  const runtime = await createAppRuntime();

  runtime.navigate('signups');
  runtime.listeners.click({
    target: { closest: () => ({ dataset: { applicationApproveId: 'ALT-203' } }) },
  });

  assert.deepEqual(
    Array.from(runtime.searchClients('herradura'), (client) => client.id),
    ['CLI-203'],
  );
  runtime.openClient('CLI-203');
  assert.match(runtime.app.innerHTML, /Refaccionaria La Herradura/);
  assert.match(runtime.app.innerHTML, /Alta · alta_aprobada: Enviada por vendedor → Aprobada/);
});

test('creditProposal requires an account to be current even after three purchases', async () => {
  const runtime = await createAppRuntime();
  const client = runtime.clients.find((candidate) => candidate.id === 'CLI-101');

  client.purchases.push(2080);
  client.paymentHistory = 'Pago pendiente de confirmar';

  assert.equal(runtime.creditProposal(client), null);
});

test('CLI-102 stays credit-blocked until its third purchase and has no proposal', async () => {
  const runtime = await createAppRuntime();
  const client = runtime.clients.find((candidate) => candidate.id === 'CLI-102');

  assert.equal(client.purchases.length, 2);
  assert.equal(client.creditStatus, 'Bloqueado hasta la 3.ª compra');
  assert.equal(runtime.creditProposal(client), null);

  client.creditStatus = 'Disponible';
  runtime.openClient(client.id);
  assert.match(runtime.app.innerHTML, /Estado de crédito<\/h3><p class="status-blocked">Bloqueado hasta la 3\.ª compra<\/p>/);
});

test('offline mutation attempts are blocked without changing operational data', async () => {
  const runtime = await createAppRuntime();
  const client = runtime.clients.find((candidate) => candidate.id === 'CLI-101');
  const application = runtime.applications.find((candidate) => candidate.id === 'ALT-203');
  const preSale = runtime.createPreSale({
    clientId: 'CLI-101', lines: [{ productCode: '1005A', quantity: 1 }], deliveryType: 'Ruta móvil',
  });
  assert.equal(runtime.confirmFiscalDecision(preSale.id), true);
  const snapshot = JSON.stringify({
    preSales: runtime.state.preSales,
    routeExceptions: runtime.state.routeExceptions,
    urgencies: runtime.state.urgencies,
    auditTrail: runtime.state.auditTrail,
    nextIds: runtime.state.nextIds,
    contact: client.contact,
    fiscal: client.fiscal,
    visitDay: client.visitDay,
    sequence: client.sequence,
    applicationStatus: application.status,
    applicationActive: application.client.active,
  });

  runtime.state.connected = false;

  assert.equal(runtime.createPreSale({
    clientId: 'CLI-101', lines: [{ productCode: '1005A', quantity: 1 }], deliveryType: 'Ruta móvil',
  }), false);
  assert.equal(runtime.recordFiscalDecision(preSale.id, 'con-factura', 'Vafri Comercial, S.A. de C.V.'), false);
  assert.equal(runtime.requestRouteChange({
    clientId: 'CLI-101', visitDay: 'Miércoles', sequence: 1, reason: 'Sin conexión',
  }), null);
  assert.equal(runtime.createUrgency({
    clientId: 'CLI-101', lines: [{ productCode: '1005A', quantity: 1 }],
  }), null);
  assert.equal(runtime.approveApplication('ALT-203'), false);
  assert.equal(runtime.returnApplication('ALT-203', 'Sin conexión'), false);
  assert.equal(runtime.updateClientContact('CLI-101', {
    name: 'Contacto sin conexión', phone: '443 555 0101',
  }, 'Prueba offline'), false);
  assert.equal(runtime.updateClientFiscal('CLI-101', {
    rfc: 'RFC999999AAA', address: 'Calle sin conexión',
  }, 'Prueba offline'), false);

  assert.equal(JSON.stringify({
    preSales: runtime.state.preSales,
    routeExceptions: runtime.state.routeExceptions,
    urgencies: runtime.state.urgencies,
    auditTrail: runtime.state.auditTrail,
    nextIds: runtime.state.nextIds,
    contact: client.contact,
    fiscal: client.fiscal,
    visitDay: client.visitDay,
    sequence: client.sequence,
    applicationStatus: application.status,
    applicationActive: application.client.active,
  }), snapshot);
  assert.match(runtime.app.innerHTML, /Se requiere conexión a internet/);
});

test('connection tool is accessible, toggles the live state, and no local queue is exposed', async () => {
  const runtime = await createAppRuntime();
  const html = await readFile(mockupPath, 'utf8');

  runtime.renderScreen('home');
  assert.match(runtime.app.innerHTML, /data-action="toggle-connection"/);
  assert.match(runtime.app.innerHTML, /aria-label="Simular conexión"/);
  assert.match(html, /\.connection-toggle\s*\{[^}]*min-height:\s*44px/);
  assert.match(runtime.app.innerHTML, /Conectado/);

  runtime.listeners.click({
    target: { closest: () => ({ dataset: { action: 'toggle-connection' } }) },
  });

  assert.equal(runtime.state.connected, false);
  assert.match(runtime.app.innerHTML, /Sin conexión/);
  assert.match(runtime.app.innerHTML, /Se requiere conexión a internet/);
  assert.doesNotMatch(html, /localStorage|indexedDB|operationsQueue|cola local/i);
  assert.doesNotMatch(html, /acept(?:ar|ación) (?:de )?chofer|carga f[ií]sica|data-(?:inventory|load|driver-accept)/i);
});

test('home exposes navigable operational cards with explicit empty states', async () => {
  const runtime = await createAppRuntime();

  runtime.renderScreen('home');

  for (const [label, screen] of [
    ['Altas pendientes', 'signups'],
    ['Preventas', 'presales'],
    ['Agenda excepcional', 'schedule'],
    ['Urgencias', 'urgencies'],
    ['Fiscal pendiente', 'presales'],
  ]) {
    assert.match(runtime.app.innerHTML, new RegExp(`${label}[\\s\\S]*?data-nav="${screen}"`));
  }
  assert.match(runtime.app.innerHTML, /Sin solicitudes pendientes\.|Sin excepciones de agenda registradas\.|Sin urgencias pendientes\.|Sin decisiones fiscales pendientes\./);
});

test('offline capture handlers retain the connection notice instead of replacing it with validation errors', async () => {
  const runtime = await createAppRuntime();
  const client = runtime.clients.find((candidate) => candidate.id === 'CLI-101');
  const preSale = runtime.createPreSale({
    clientId: client.id, lines: [{ productCode: '1005A', quantity: 1 }], deliveryType: 'Ruta móvil',
  });
  assert.equal(runtime.confirmFiscalDecision(preSale.id), true);
  const snapshot = JSON.stringify({
    preSales: runtime.state.preSales,
    routeExceptions: runtime.state.routeExceptions,
    urgencies: runtime.state.urgencies,
    auditTrail: runtime.state.auditTrail,
    contact: client.contact,
    fiscal: client.fiscal,
    visitDay: client.visitDay,
    sequence: client.sequence,
  });
  runtime.state.connected = false;

  const submit = (selector, elements, dataset = {}) => runtime.listeners.submit({
    preventDefault() {},
    target: { matches: (candidate) => candidate === selector, elements, dataset },
  });
  const quantities = {
    'quantity-10026 / 11016': { value: '0' },
    'quantity-1005A': { value: '1' },
    'quantity-1005B': { value: '0' },
    'quantity-1005P': { value: '0' },
  };

  runtime.navigate('presales');
  submit('form[data-presale-form]', { ...quantities, 'client-id': { value: client.id }, 'delivery-type': { value: 'Ruta móvil' } });
  assert.match(runtime.state.connectionNotice, /Se requiere conexión a internet/);
  assert.notEqual(runtime.state.preSaleNotice, 'Agrega al menos una cantidad válida para crear la solicitud.');

  runtime.navigate('clients');
  submit('form[data-contact-form]', { name: { value: 'Contacto sin conexión' }, phone: { value: '443 555 0101' }, reason: { value: 'Prueba' } });
  submit('form[data-fiscal-form]', { rfc: { value: 'RFC999999AAA' }, address: { value: 'Calle sin conexión' }, reason: { value: 'Prueba' } });
  submit('form[data-route-change-form]', { 'visit-day': { value: 'Miércoles' }, sequence: { value: '1' }, reason: { value: 'Prueba' } });

  runtime.navigate('urgencies');
  submit('form[data-urgency-form]', { ...quantities, 'client-id': { value: client.id } });

  runtime.navigate('presales');
  submit('form[data-fiscal-decision-form]', {
    'fiscal-decision': { value: 'con-factura' },
    'fiscal-entity': { value: 'Vafri Comercial, S.A. de C.V.' },
  }, { presaleId: preSale.id });

  assert.equal(JSON.stringify({
    preSales: runtime.state.preSales,
    routeExceptions: runtime.state.routeExceptions,
    urgencies: runtime.state.urgencies,
    auditTrail: runtime.state.auditTrail,
    contact: client.contact,
    fiscal: client.fiscal,
    visitDay: client.visitDay,
    sequence: client.sequence,
  }), snapshot);
  assert.match(runtime.app.innerHTML, /Se requiere conexión a internet/);
});

test('offline fiscal and application click handlers preserve the connection notice and state', async () => {
  const runtime = await createAppRuntime();
  const preSale = runtime.createPreSale({
    clientId: 'CLI-101', lines: [{ productCode: '1005A', quantity: 1 }], deliveryType: 'Ruta móvil',
  });
  const application = runtime.applications.find((candidate) => candidate.id === 'ALT-203');
  const snapshot = JSON.stringify({ preSale, application, auditTrail: runtime.state.auditTrail });
  runtime.state.connected = false;

  runtime.listeners.click({
    target: { closest: () => ({ dataset: { fiscalConfirmId: preSale.id } }) },
  });
  assert.match(runtime.state.connectionNotice, /Se requiere conexión a internet/);
  assert.notEqual(runtime.state.preSaleNotice, 'No fue posible confirmar la decisión fiscal.');

  runtime.listeners.click({
    target: { closest: () => ({ dataset: { applicationApproveId: application.id } }) },
  });
  assert.match(runtime.state.connectionNotice, /Se requiere conexión a internet/);
  assert.notEqual(runtime.state.applicationNotice, 'La solicitud ya no está disponible para aprobación.');

  runtime.listeners.submit({
    preventDefault() {},
    target: {
      matches: (selector) => selector === 'form[data-application-return-form]',
      elements: { observations: { value: 'Observación válida' } },
      dataset: { applicationId: application.id },
    },
  });
  assert.match(runtime.state.connectionNotice, /Se requiere conexión a internet/);
  assert.notEqual(runtime.state.applicationNotice, 'Escribe observaciones para devolver la solicitud.');
  assert.equal(JSON.stringify({ preSale, application, auditTrail: runtime.state.auditTrail }), snapshot);
});

test('connection toggle exposes pressed state and dashboard cards keep headings outside controls', async () => {
  const runtime = await createAppRuntime();

  runtime.renderScreen('home');
  assert.match(runtime.app.innerHTML, /data-action="toggle-connection"[^>]*aria-pressed="true"/);
  assert.doesNotMatch(runtime.app.innerHTML, /<button[^>]*class="dashboard-card"[^>]*><h2/);
  assert.match(runtime.app.innerHTML, /<article class="dashboard-card">[\s\S]*?<h2>Altas pendientes<\/h2>[\s\S]*?<button[^>]*data-nav="signups"/);

  runtime.listeners.click({ target: { closest: () => ({ dataset: { action: 'toggle-connection' } }) } });

  assert.match(runtime.app.innerHTML, /data-action="toggle-connection"[^>]*aria-pressed="false"/);
});
