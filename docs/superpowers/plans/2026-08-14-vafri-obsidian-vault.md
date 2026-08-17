# Vafri Obsidian Vault Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Create a versioned Obsidian vault that keeps Vafri's commercial, operational and technical context current through two navigable Markdown maps.

**Architecture:** `docs/obsidian/` is a plugin-free, portable vault made of small domain notes linked by Obsidian wikilinks. `Inicio.md` provides entry points to an executive map and a technical map; source-index and decision-register notes prevent summaries from becoming competing sources of truth. A Node test validates required notes, links, titles and agreed rules without adding a documentation framework.

**Tech Stack:** Obsidian-compatible Markdown, Mermaid, Git, Node.js `node:test` and `node:fs/promises`.

---

### Task 1: Create vault shell, two maps, source index and structural test

**Files:**
- Create: `docs/obsidian/Inicio.md`
- Create: `docs/obsidian/01 Mapa ejecutivo.md`
- Create: `docs/obsidian/02 Mapa técnico.md`
- Create: `docs/obsidian/99 Fuentes/Índice de fuentes.md`
- Create: `docs/obsidian/99 Fuentes/propuesta_vafri_odoo.tex`
- Create: `tests/vafri-obsidian-vault.test.mjs`
- Reference: `docs/superpowers/specs/2026-08-14-vafri-obsidian-vault-design.md`
- Reference: `/Users/sebis/Documents/vafri/propuesta_vafri_odoo.tex:158-604` (untracked local quote source to preserve verbatim)

- [ ] **Step 1: Write failing vault-entry tests**

Create a test that discovers `docs/obsidian/` and requires these four entry notes (not only these notes). Assert `Inicio.md` links to both map notes and source index, both maps include a Mermaid block, and source index links to the versioned `99 Fuentes/propuesta_vafri_odoo.tex`. Require an exact current source inventory: six portal specifications, six portal plans, six portal mockups, this vault design/spec and this vault plan. Do not invent a Distribuidores spec, plan or mockup.

```js
test('Obsidian vault has executable entry maps and source references', async () => {
  const inicio = await readVault('Inicio.md');
  assert.match(inicio, /\[\[01 Mapa ejecutivo\]\]/);
  assert.match(inicio, /\[\[02 Mapa técnico\]\]/);
  assert.match(await readVault('01 Mapa ejecutivo.md'), /```mermaid/);
  assert.match(await readVault('02 Mapa técnico.md'), /```mermaid/);
});
```

Implement a resolver in the test file for each Markdown link and Obsidian wikilink. Markdown targets resolve relative to the note; wikilinks resolve within `docs/obsidian/` by exact `note.md` name. In Task 1, resolve only links whose targets exist in the entry-source set. Defer complete map-to-detail link assertions until Tasks 2–3 create the targets.

- [ ] **Step 2: Run the test to verify it fails**

Run: `node --test tests/vafri-obsidian-vault.test.mjs`

Expected: FAIL because `docs/obsidian/` and its entry notes do not exist.

- [ ] **Step 3: Create entry notes and source index**

Build a plugin-free vault shell. Use `apply_patch` to add `99 Fuentes/propuesta_vafri_odoo.tex` as a verbatim versioned copy of `/Users/sebis/Documents/vafri/propuesta_vafri_odoo.tex`; it becomes the canonical preserved commercial source for the vault. `Inicio.md` should explain that the vault summarizes and links to sources rather than replacing them. The two map notes should have a short status line, a Mermaid graph with wikilink names in node labels, a “Cómo navegar” section, and links to their detail notes.

Use these map boundaries:

```mermaid
flowchart TD
  V[Vafri] --> E[Mapa ejecutivo]
  V --> T[Mapa técnico]
  E --> C[Cotización y pagos]
  E --> P[Portales]
  T --> O[Odoo.sh y módulos]
  T --> F[Flujos y reglas]
```

The source index must state that its versioned `propuesta_vafri_odoo.tex` is the commercial source, specs are UX/rules sources, plans are implementation breakdowns, and mockups are interactive references. Link every source with repository-relative Markdown links and explicitly list only the currently existing six portal source sets plus the vault source set. Add `Última revisión: 2026-08-14`; assert it in the test.

The executive map must visibly state $178,000 MXN / 190 hours / 90 days; 40% / 30% / 30% payment split; Odoo.sh and Finkok as external costs; portal/mockup status; phases/priorities; risks/assumptions; and pending decisions. It should link only its future detail destinations as visually marked `Próximamente documentado` stubs in Task 1, then Task 3 makes them actual resolved links. The technical map Mermaid itself—not only prose—must connect `Odoo Enterprise / Odoo.sh` to standard/custom modules, multiempresa, warehouses, sales/cobranza, fiscal, PWA internal portals, Distribuidores, and Android Ruta. The test must assert those node labels are present inside its Mermaid block. The technical prose must also state neutral technical warehouse preserving `stock.warehouse`, online PWA vs Android route queue, and demo-only management report actions.

- [ ] **Step 4: Run the entry test to verify it passes**

Run: `cmp /Users/sebis/Documents/vafri/propuesta_vafri_odoo.tex "docs/obsidian/99 Fuentes/propuesta_vafri_odoo.tex" && node --test tests/vafri-obsidian-vault.test.mjs`

Expected: the comparison prints nothing and tests PASS for entry notes/maps/index.

- [ ] **Step 5: Commit**

```bash
git add docs/obsidian tests/vafri-obsidian-vault.test.mjs
git commit -m "docs: add vafri obsidian vault maps"
```

### Task 2: Document portal and operational-flow context

**Files:**
- Create: `docs/obsidian/03 Portales/Ruta y vendedor.md`
- Create: `docs/obsidian/03 Portales/Almacén.md`
- Create: `docs/obsidian/03 Portales/Atención a clientes.md`
- Create: `docs/obsidian/03 Portales/Contabilidad.md`
- Create: `docs/obsidian/03 Portales/Gerencia.md`
- Create: `docs/obsidian/03 Portales/Subgerencia.md`
- Create: `docs/obsidian/03 Portales/Distribuidores.md`
- Create: `docs/obsidian/04 Flujos y reglas/Ventas, crédito y cobranza.md`
- Create: `docs/obsidian/04 Flujos y reglas/Inventario, almacenes y cargas.md`
- Create: `docs/obsidian/04 Flujos y reglas/Fiscal y multiempresa.md`
- Create: `docs/obsidian/04 Flujos y reglas/Autorizaciones y auditoría.md`
- Create: `docs/obsidian/04 Flujos y reglas/Conectividad y aplicaciones.md`
- Modify: `docs/obsidian/01 Mapa ejecutivo.md`
- Modify: `docs/obsidian/02 Mapa técnico.md`
- Modify: `tests/vafri-obsidian-vault.test.mjs`
- Reference: `docs/superpowers/specs/2026-08-11-vafri-ruta-mockup-design.md`
- Reference: `docs/superpowers/specs/2026-08-12-vafri-almacenista-pwa-mockup-design.md`
- Reference: `docs/superpowers/specs/2026-08-12-vafri-atencion-clientes-pwa-mockup-design.md`
- Reference: `docs/superpowers/specs/2026-08-14-vafri-contabilidad-pwa-mockup-design.md`
- Reference: `docs/superpowers/specs/2026-08-14-vafri-gerencia-pwa-mockup-design.md`
- Reference: `docs/superpowers/specs/2026-08-14-vafri-subgerencia-pwa-mockup-design.md`

- [ ] **Step 1: Write failing portal/flow coverage tests**

Require the seven portal notes and five flow notes. Assert every portal includes headings `Propósito`, `Usuario`, `Acciones permitidas`, `Permisos y límites`, `Reglas relevantes`, `Conectividad`, `Estado y mockup`, `Especificación fuente`, `Dependencias` and `Referencia`. Assert each of the six implemented portals has its accurate design-source status and valid relative links to its specification, plan and mockup; assert Distribuidores says mockup pending and links to the versioned commercial quote without inventing a portal spec/plan/mockup. Assert the required operational rules are unambiguous: double 10% = 19%, green 0–29/yellow 30–59/red 60+, three-purchase credit gate, neutral technical warehouse without removing `stock.warehouse` company, and invoice-requested fiscal selection.

```js
const credit = await readVault('04 Flujos y reglas/Ventas, crédito y cobranza.md');
assert.match(credit, /0–29.*verde/);
assert.match(credit, /30–59.*amarillo/);
assert.match(credit, /60\+.*rojo/);
assert.match(credit, /tercera compra/);
```

- [ ] **Step 2: Run the test to verify it fails**

Run: `node --test tests/vafri-obsidian-vault.test.mjs`

Expected: FAIL because the portal and flow notes do not exist.

- [ ] **Step 3: Add small linked notes for portals and flows**

Each portal note must use the same stable template:

```markdown
# [Portal]

## Propósito
## Usuario
## Acciones permitidas
## Permisos y límites
## Reglas relevantes
## Conectividad
## Estado y mockup
## Especificación fuente
## Dependencias
## Referencia
```

Use actual agreed boundaries: route/driver Android has a local queue; the internal PWA portals require online connection and do not queue work. Almacén prepares suggested and extra product loads based on availability; driver accepts/rejects, rejection triggers recount. Atención captures presales and activates approved customer applications but credit stays blocked until eligibility. Contabilidad fixes fiscal exception with motive/audit but no approval, and does not perform bank reconciliation. Gerencia decides authorized exceptions; Subgerencia has equal visibility without writing; Distribuidores own fiscal-queue selection/FIFO context but no mockup exists.

The five flow notes must cross-link portals and distinguish confirmed rules from `Pendiente de confirmar` items in the commercial proposal. Update the technical map with actual resolved links to every added domain note. Do not yet create unresolved commercial/detail links in the executive map; Task 3 adds them after targets exist.

- [ ] **Step 4: Run the coverage tests to verify they pass**

Run: `node --test tests/vafri-obsidian-vault.test.mjs`

Expected: PASS with all portal, flow and non-ambiguous-rule assertions.

- [ ] **Step 5: Commit**

```bash
git add docs/obsidian tests/vafri-obsidian-vault.test.mjs
git commit -m "docs: map vafri portals and operational rules"
```

### Task 3: Add commercial context, decision register and validation pass

**Files:**
- Create: `docs/obsidian/05 Proyecto comercial/Cotización y pagos.md`
- Create: `docs/obsidian/05 Proyecto comercial/Fases y entregables.md`
- Create: `docs/obsidian/05 Proyecto comercial/Alcance, supuestos y exclusiones.md`
- Create: `docs/obsidian/05 Proyecto comercial/Riesgos y pendientes.md`
- Create: `docs/obsidian/06 Decisiones/Registro de decisiones.md`
- Modify: `docs/obsidian/01 Mapa ejecutivo.md`
- Modify: `docs/obsidian/99 Fuentes/Índice de fuentes.md`
- Modify: `tests/vafri-obsidian-vault.test.mjs`
- Reference: `propuesta_vafri_odoo.tex:190-604`

- [ ] **Step 1: Write failing commercial/decision tests**

Assert commercial notes preserve the known figures without rounding away source values: $178,000 implementation fee, 190 hours, 90 days, 40/30/30 payments, annual Odoo.sh $32,600.64 including IVA and provisional Finkok $2,088. Assert commercial/external exclusions and a decision table with date/status/impact/source columns. Require each confirmed decision listed in the design spec, including the invoice-requested Sociedad/no-invoice route RESICO rule, and a dedicated `Pendiente de confirmar` section. For 19% double-10 and 0–29/30–59/60+ credit thresholds, assert the note labels them as confirmed, implementation-level decisions that supersede the older/less precise commercial proposal wording while preserving the proposal as historical source.

```js
const quote = await readVault('05 Proyecto comercial/Cotización y pagos.md');
assert.match(quote, /\$178,000 MXN/);
assert.match(quote, /\$32,600\.64 MXN/);
assert.match(quote, /no incluye licencias Odoo/i);
```

- [ ] **Step 2: Run the test to verify it fails**

Run: `node --test tests/vafri-obsidian-vault.test.mjs`

Expected: FAIL because commercial and decision notes do not exist.

- [ ] **Step 3: Create commercial and decision notes**

Summarize the proposal faithfully and link the detail source instead of copying it. `Cotización y pagos.md` separates project honoraria from provider costs and labels Finkok as approximate/confirmation pending. `Fases y entregables.md` maps days 1–10 through 81–90. `Alcance, supuestos y exclusiones.md` distinguishes included, excluded and pending scope. `Riesgos y pendientes.md` includes scope creep, source data, fiscal/Finkok confirmation, warehouse/configuration, report and maintenance decisions.

`Registro de decisiones.md` uses this exact table shape and adds a separate open-questions heading. Any rule whose current implementation decision supersedes a less precise proposal phrase explicitly says so and links to both the decision/domain note and commercial source:

```markdown
| Fecha | Decisión | Estado | Impacto | Fuente |
| --- | --- | --- | --- | --- |
| 2026-08-14 | Doble 10% se limita a 19%. | Confirmada | Ventas/Ruta | [[Ventas, crédito y cobranza]] |

## Pendiente de confirmar
```

Update the executive map and source index links to these notes.

Extend the vault test so that, after all notes exist, it resolves every non-HTTP Markdown link and every Obsidian wikilink across `docs/obsidian/`. Assert the executive map links to Cotización y pagos, Fases y entregables, all seven portal notes, all five flow notes, Riesgos y pendientes, and Registro de decisiones; assert the technical map links to all five flow notes and the portal group.

- [ ] **Step 4: Run complete documentation and project verification**

Run: `node --test tests/vafri-obsidian-vault.test.mjs && node --test tests/*.test.mjs && git diff --check`

Expected: the vault checks pass, all existing mockup tests pass, and Git reports no whitespace errors.

- [ ] **Step 5: Commit**

```bash
git add docs/obsidian tests/vafri-obsidian-vault.test.mjs
git commit -m "docs: add vafri commercial context and decisions"
```

### Task 4: Configure the portable Obsidian + Codex workspace

**Files:**
- Create: `docs/obsidian/.obsidian/app.json`
- Create: `docs/obsidian/.obsidian/templates.json`
- Create: `docs/obsidian/.gitignore`
- Create: `docs/obsidian/00 Inbox/.gitkeep`
- Create: `docs/obsidian/98 Plantillas/Decisión.md`
- Create: `docs/obsidian/98 Plantillas/Sesión.md`
- Create: `docs/obsidian/99 Fuentes/Adjuntos/.gitkeep`
- Create: `docs/obsidian/Guía Codex.md`
- Modify: `tests/vafri-obsidian-vault.test.mjs`

- [ ] **Step 1: Write failing configuration tests**

Extend the vault test to parse both `.obsidian` JSON files and assert a plugin-free shared configuration. Require Wiki links (`useMarkdownLinks: false`), new notes in `00 Inbox`, attachments in `99 Fuentes/Adjuntos`, and the templates folder `98 Plantillas`. Assert the vault `.gitignore` ignores only local workspace/cache files and does not ignore `.obsidian/app.json` or templates. Assert both templates and `Guía Codex.md` exist with the maintenance protocol.

- [ ] **Step 2: Run the configuration test to verify it fails**

Run: `node --test --test-name-pattern="configuración|Codex" tests/vafri-obsidian-vault.test.mjs`

Expected: FAIL because configuration, templates and guide do not exist.

- [ ] **Step 3: Create shared configuration and maintenance assets**

Use only stable, shared configuration. Do not add `workspace.json`, themes, Sync data or community plugins.

```json
// .obsidian/app.json
{
  "newFileLocation": "folder",
  "newFileFolderPath": "00 Inbox",
  "attachmentFolderPath": "99 Fuentes/Adjuntos",
  "useMarkdownLinks": false
}
```

```json
// .obsidian/templates.json
{ "folder": "98 Plantillas" }
```

`Decisión.md` must include Fecha/Decisión/Estado/Impacto/Fuente; `Sesión.md` must capture source, confirmed findings, pending items and follow-up. `Guía Codex.md` must provide concise, safe prompts plus the update protocol: update the affected domain first, then the decision register; preserve confirmed/pending distinction; link sources; run `node --test tests/vafri-obsidian-vault.test.mjs`.

Write this exact vault `.gitignore` content and assert the three entries plus non-ignored shared assets in the test:

```gitignore
.obsidian/workspace*.json
.obsidian/.trash/
.DS_Store
```

`Guía Codex.md` must additionally state its edit boundary: for this workflow Codex edits only `docs/obsidian/`; the versioned proposal, portal specs/plans and mockups are read-only sources. It must require `git diff` plus vault tests before proposing completion.

- [ ] **Step 4: Run configuration and full vault verification**

Run: `node --test tests/vafri-obsidian-vault.test.mjs && node --test tests/*.test.mjs && git diff --check`

Expected: all vault and existing project tests pass with no whitespace errors.

- [ ] **Step 5: Commit**

```bash
git add docs/obsidian tests/vafri-obsidian-vault.test.mjs
git commit -m "docs: configure vafri obsidian workspace"
```

### Task 5: Review and integration handoff

**Files:**
- Verify: `docs/obsidian/`
- Verify: `tests/vafri-obsidian-vault.test.mjs`
- Verify: `docs/superpowers/specs/2026-08-14-vafri-obsidian-vault-design.md`

- [ ] **Step 1: Run specification review**

Check links, scope boundaries, commercial figures, source labels, portal status and rule boundaries against the design spec and `propuesta_vafri_odoo.tex`.

- [ ] **Step 2: Run documentation quality review**

Check Obsidian link navigation, note duplication, Markdown readability, distinguish confirmed/pending language, exact financial values, and test coverage.

- [ ] **Step 3: Run final verification**

Run: `node --test tests/vafri-obsidian-vault.test.mjs && node --test tests/*.test.mjs && git diff --check HEAD~3..HEAD`

Expected: all checks pass without whitespace errors.

- [ ] **Step 4: Prepare integration handoff**

Summarize the vault entrypoint, maps, sources, test evidence and the option to merge locally into `main`.
