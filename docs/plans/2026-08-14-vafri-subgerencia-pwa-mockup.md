# Vafri Subgerencia PWA Mockup Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Build a navigable, desktop-first Vafri Subgerencia mockup with the full Gerencia consultation context, enforced read-only authorizations, and demo-only reporting actions.

**Architecture:** Add one self-contained HTML mockup plus one Node `node:test` suite, following the established Gerencia mockup's in-memory data/render/event-listener pattern. The new portal owns its own static demo state and only exposes read-only selection/filter APIs; reporting actions are the only domain-like interactions, remain online-only, and write demo audit state only.

**Tech Stack:** Semantic HTML, inline CSS, vanilla JavaScript, Node.js `node:test`, `vm` test runtime.

---

### Task 1: Establish Subgerencia shell and authenticated read-only role

**Files:**
- Create: `mockups/vafri-subgerencia.html`
- Create: `tests/vafri-subgerencia.test.mjs`
- Reference: `mockups/vafri-gerencia.html:1-28`
- Reference: `docs/superpowers/specs/2026-08-14-vafri-subgerencia-pwa-mockup-design.md`

- [ ] **Step 1: Write failing shell/login tests**

Create a VM helper that loads the new mockup's sole script and supplies an `#app` test double. Add assertions for the Vafri logo, employee/PIN labels with numeric input hints, the Subgerencia title, live connection chip, and five navigation destinations. Assert valid demo credentials create `{ role: 'Subgerencia' }`, render `home`, and invalid credentials retain the login error/focus.

```js
test('Subgerencia accepts only its demo employee session', async () => {
  const runtime = await createAppRuntime();
  assert.equal(runtime.login('7101', '4926'), true);
  assert.equal(runtime.state.employee.role, 'Subgerencia');
  assert.equal(runtime.state.screen, 'home');
  assert.equal(runtime.login('7101', '0000'), false);
});
```

- [ ] **Step 2: Run the focused test to verify it fails**

Run: `node --test tests/vafri-subgerencia.test.mjs`

Expected: FAIL because `mockups/vafri-subgerencia.html` does not exist.

- [ ] **Step 3: Implement the minimal static shell**

Create `mockups/vafri-subgerencia.html` with a single `#app` root, embedded shared Vafri logo data URL copied verbatim from `vafri-gerencia.html`, CSS variables shared with the executive portal, and one `main` landmark per rendered screen. Implement:

```js
const state = {
  connected: true, screen: 'login', employee: null, notice: '',
  filters: { period: 'Mes actual', cedis: 'Todos', route: 'Todas' },
  selectedAlertId: null, selectedAuthorizationId: null,
  reportResult: null, reportAudit: [],
};
function subgerencia() { return state.employee?.role === 'Subgerencia'; }
function login(number, pin) { /* accept only 7101 / 4926, then render home */ }
function navigate(screen) { /* allow only the five named destinations to Subgerencia */ }
```

Render the header with connection control, visible “Modo consulta · decisiones exclusivas de Gerencia” band, and an accessible five-item navigation. Keep controls at least 44 px and all dynamic content escaped through `esc()`.

- [ ] **Step 4: Run the focused test to verify it passes**

Run: `node --test tests/vafri-subgerencia.test.mjs`

Expected: PASS for shell/login tests.

- [ ] **Step 5: Commit**

```bash
git add mockups/vafri-subgerencia.html tests/vafri-subgerencia.test.mjs
git commit -m "feat: add subgerencia read-only portal shell"
```

### Task 2: Add filterable executive dashboard and alert consultation

**Files:**
- Modify: `mockups/vafri-subgerencia.html`
- Modify: `tests/vafri-subgerencia.test.mjs`
- Reference: `mockups/vafri-gerencia.html:8-25`

- [ ] **Step 1: Write failing data and interaction tests**

Add demo `metrics` and all five approved alert scenarios tied to period/CEDIS/route: `ALT-60` documentos 60+, `ALT-LOAD` diferencias de carga, `ALT-ROUTE` ruta atrasada, `ALT-PAY` cobro pendiente, and `ALT-AUTH` solicitud pendiente de autorización. Test each title/priority is represented; test that default and changed filters recalculate dashboard totals and limit alerts; opening a filtered alert moves focus to `#alert-details`; changing a filter that excludes an opened alert clears the selection.

```js
runtime.login('7101', '4926');
runtime.openAlert('ALT-60');
runtime.listeners.change({ target: filterTarget('cedis', 'CEDIS Uruapan') });
assert.equal(runtime.state.selectedAlertId, null);
assert.doesNotMatch(runtime.app.innerHTML, /Documento con antigüedad de 60\+ días/);
```

Also assert the Inicio desktop output contains textual statuses for sales/cobranza, crédito/vencido, cargas/inventario and rutas, plus the persistent read-only band.

- [ ] **Step 2: Run the focused tests to verify they fail**

Run: `node --test tests/vafri-subgerencia.test.mjs --test-name-pattern="dashboard|alert"`

Expected: FAIL because metrics, alert filtering, and `openAlert` have not been implemented.

- [ ] **Step 3: Implement dashboard, filters, and alert details**

Add `match`, `getDashboard`, `getFilteredAlerts`, `filters`, `dashboard`, `alertsMarkup`, `home`, `alertsScreen`, and delegated filter/click handlers. Ensure selected alert is always derived from `getFilteredAlerts()` rather than the unfiltered collection.

```js
if (!getFilteredAlerts().some((alert) => alert.id === state.selectedAlertId)) {
  state.selectedAlertId = null;
}
renderScreen(state.screen, `#filter-${target.dataset.filter}`);
```

Use `tabindex="-1"` for the opened detail target. Give each alert action a contextual label such as `aria-label="Ver detalle: Documento con antigüedad de 60+ días"`.

- [ ] **Step 4: Run focused and regression tests**

Run: `node --test tests/vafri-subgerencia.test.mjs`

Expected: PASS, including dashboard/alert behavior.

- [ ] **Step 5: Commit**

```bash
git add mockups/vafri-subgerencia.html tests/vafri-subgerencia.test.mjs
git commit -m "feat: add subgerencia dashboard and alert consultation"
```

### Task 3: Render complete authorization context without decision capabilities

**Files:**
- Modify: `mockups/vafri-subgerencia.html`
- Modify: `tests/vafri-subgerencia.test.mjs`
- Reference: `mockups/vafri-gerencia.html:25-28`

- [ ] **Step 1: Write failing read-only authorization tests**

Add four demo authorizations (Crédito, Ruta, Carga, Razón social fiscal) with the same minimum fields approved for Gerencia. Test each detail renders its `solicitante`, `motivo` (or `motivoFiscal`), type-specific context, evidence, status, and complete audit plus a locked “Decisión exclusiva de Gerencia” notice. Assert the rendered HTML has no `textarea`, `Aprobar`, `Rechazar`, `decideAuthorization`, or authorization mutation listener/API.

```js
for (const id of ['AUT-CR-01', 'AUT-RT-01', 'AUT-CA-01', 'AUT-FI-01']) {
  runtime.openAuthorization(id);
  assert.match(runtime.app.innerHTML, /Decisión exclusiva de Gerencia/);
  assert.match(runtime.app.innerHTML, /Evidencia:/);
}
assert.doesNotMatch(runtime.app.innerHTML, /Aprobar|Rechazar|textarea/);
assert.equal('decideAuthorization' in runtime, false);
```

- [ ] **Step 2: Run the focused tests to verify they fail**

Run: `node --test tests/vafri-subgerencia.test.mjs --test-name-pattern="authorization|solo lectura"`

Expected: FAIL because authorization trays and their read-only detail renderer do not exist.

- [ ] **Step 3: Implement the read-only trays and details**

Implement `getAuthorization`, `openAuthorization`, `authDetail`, `authScreen`, and escaped audit markup. Reuse only static demo data; do not copy `decideAuthorization` or a decision form. Render `Solicitante`, `Motivo`/`Motivo fiscal`, `Evidencia`, `Estatus`, and every audit field before the type-specific field list. Each selected record must render `id="authorization-selection" tabindex="-1"` so delegated tray selection has deterministic focus.

Include exact per-type labels:

```js
const labels = {
  credito: [['Cliente', c.cliente], ['Saldo', money(c.saldo)], ['Antigüedad', c.antiguedad], ['Historial de pago', c.historialPago]],
  ruta: [['Ruta', c.ruta], ['Día actual', c.diaActual], ['Día propuesto', c.diaPropuesto], ['Clientes impactados', c.clientesImpactados]],
  carga: [['Origen', c.origen], ['Destino', c.destino], ['Productos', c.productos], ['Cantidades', c.cantidades], ['Disponibilidad informativa', c.disponibilidadInformativa]],
  fiscal: [['Cliente', c.cliente], ['Asignación vigente', c.asignacionActual], ['Razón social propuesta', c.razonSocialPropuesta], ['Tipo fiscal', c.tipoFiscal], ['Motivo fiscal', c.motivoFiscal]],
};
```

Never write source operational state, inventory, fiscal assignment or route state from this portal.

- [ ] **Step 4: Run focused and full mockup tests**

Run: `node --test tests/vafri-subgerencia.test.mjs tests/vafri-gerencia.test.mjs`

Expected: PASS; Gerencia stays unchanged while Subgerencia exposes all four contexts only for consultation.

- [ ] **Step 5: Commit**

```bash
git add mockups/vafri-subgerencia.html tests/vafri-subgerencia.test.mjs
git commit -m "feat: add read-only subgerencia authorizations"
```

### Task 4: Add online-only demo reports, profile, and responsive/a11y coverage

**Files:**
- Modify: `mockups/vafri-subgerencia.html`
- Modify: `tests/vafri-subgerencia.test.mjs`

- [ ] **Step 1: Write failing report, connection, and layout tests**

Test that Reportes renders four filtered summaries, export/share produce no browser/network/storage API use, and each demo action logs `{ action, actor, fechaHora, filters, name, summary }`. Assert `name` is a normalized `.csv` label containing period, CEDIS, **and route**, e.g. `subgerencia-mes-actual-cedis-morelia-ruta-norte.csv`, while the audit retains an independent structured filter snapshot. After export/share, assert the visible Reportes bitácora renders the action, actor, ISO timestamp, all three filters, normalized filename, and summary. Test offline report actions leave audit/result unchanged and display a connection notice. Test the connection toggle’s `aria-pressed` state and focus. Add static assertions for 320/600/900 px responsive rules, 44 px controls, one `main` landmark per screen, and a More view with profile/permissions/online-only help.

```js
runtime.login('7101', '4926');
const before = JSON.stringify(runtime.state.reportAudit);
runtime.state.connected = false;
assert.deepEqual(runtime.exportReport(), { ok: false, error: 'Se requiere conexión a internet.' });
assert.equal(JSON.stringify(runtime.state.reportAudit), before);
assert.match(runtime.app.innerHTML, /Se requiere conexión a internet\./);
```

- [ ] **Step 2: Run the focused tests to verify they fail**

Run: `node --test tests/vafri-subgerencia.test.mjs --test-name-pattern="report|connection|responsive|Más"`

Expected: FAIL because report and More renderers do not exist.

- [ ] **Step 3: Implement report and More flows**

Implement `requireConnection`, `buildReport`, `reportName`, `reportSummary`, `reportAuditMarkup`, `reportAction`, `exportReport`, `shareReport`, `report`, and `more`. `report()` must visibly render the complete `reportAuditMarkup()` history with action, actor, timestamp, filters, filename and summary. `reportAction` must be the sole write-style function and only append a local, explicitly labeled **demonstrative** report audit record after passing the connection guard.

```js
function reportName(report) {
  const slug = (value) => value.toLowerCase().replaceAll(' ', '-');
  return `subgerencia-${slug(report.filters.period)}-${slug(report.filters.cedis)}-${slug(report.filters.route)}.csv`;
}
function reportAction(action, message) {
  if (!subgerencia()) return { ok: false, error: 'Se requiere una sesión activa de Subgerencia.' };
  const connection = requireConnection();
  if (!connection.ok) { renderScreen('reports', '#report-actions'); return connection; }
  const report = buildReport();
  const result = { action, name: reportName(report), summary: reportSummary(report), actor: `${state.employee.name} · Subgerencia`, fechaHora: new Date().toISOString(), filters: { ...report.filters } };
  state.reportResult = result;
  state.reportAudit.push(result);
  state.notice = message;
  renderScreen('reports', '#report-actions');
  return { ok: true, message, report };
}
```

Do not use `Blob`, `URL.createObjectURL`, `fetch`, local/session storage, service workers, queues, timers, or external sharing APIs. Finish CSS with desktop tray/detail layout at 900 px, two-column cards at 600 px, one column below 600 px, and 1440 px max workspace width.

- [ ] **Step 4: Run complete verification**

Run: `node --test tests/*.test.mjs && git diff --check`

Expected: all existing portal tests plus Subgerencia tests pass; diff check prints no whitespace errors.

- [ ] **Step 5: Commit**

```bash
git add mockups/vafri-subgerencia.html tests/vafri-subgerencia.test.mjs
git commit -m "feat: add subgerencia reports and access safeguards"
```

### Task 5: Review and handoff

**Files:**
- Verify: `mockups/vafri-subgerencia.html`
- Verify: `tests/vafri-subgerencia.test.mjs`
- Verify: `docs/superpowers/specs/2026-08-14-vafri-subgerencia-pwa-mockup-design.md`

- [ ] **Step 1: Run a requirement review**

Confirm the implementation meets the approved spec: same consultation context, no authorization writes/comments/decisions, transparent demo reports only, online-only behavior, and no forbidden operational domains.

- [ ] **Step 2: Run a quality review**

Check keyboard focus, HTML semantics, escaped dynamic content, stale filtered selection, layout breakpoints, explicit status text, and regression test coverage.

- [ ] **Step 3: Run final verification**

Run: `node --test tests/*.test.mjs && git diff --check HEAD~4..HEAD`

Expected: PASS with no diff whitespace errors.

- [ ] **Step 4: Prepare integration handoff**

Summarize the mockup, the demo credentials, verification evidence, and the option to merge the local branch into `main`.
