import assert from 'node:assert/strict';
import { access, readFile, readdir } from 'node:fs/promises';
import path from 'node:path';
import test from 'node:test';
import { fileURLToPath } from 'node:url';

const repositoryRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const vaultRoot = path.join(repositoryRoot, 'docs', 'obsidian');

const entryNotes = [
  'Inicio.md',
  '01 Mapa ejecutivo.md',
  '02 Mapa técnico.md',
  '99 Fuentes/Índice de fuentes.md',
];
const commercialNotes = [
  '05 Proyecto comercial/Cotización y pagos.md',
  '05 Proyecto comercial/Fases y entregables.md',
  '05 Proyecto comercial/Alcance, supuestos y exclusiones.md',
  '05 Proyecto comercial/Riesgos y pendientes.md',
];
const decisionNotes = [
  '06 Decisiones/Registro de decisiones.md',
];
const decisionColumns = [
  'Fecha', 'Decisión', 'Estado', 'Impacto', 'Fuente',
];
const portalNotes = [
  '03 Portales/Ruta y vendedor.md',
  '03 Portales/Almacén.md',
  '03 Portales/Atención a clientes.md',
  '03 Portales/Contabilidad.md',
  '03 Portales/Gerencia.md',
  '03 Portales/Subgerencia.md',
  '03 Portales/Distribuidores.md',
];
const flowNotes = [
  '04 Flujos y reglas/Ventas, crédito y cobranza.md',
  '04 Flujos y reglas/Inventario, almacenes y cargas.md',
  '04 Flujos y reglas/Fiscal y multiempresa.md',
  '04 Flujos y reglas/Autorizaciones y auditoría.md',
  '04 Flujos y reglas/Conectividad y aplicaciones.md',
];
const executiveTargets = [
  '05 Proyecto comercial/Cotización y pagos',
  '05 Proyecto comercial/Fases y entregables',
  '05 Proyecto comercial/Alcance, supuestos y exclusiones',
  ...portalNotes,
  ...flowNotes,
  '05 Proyecto comercial/Riesgos y pendientes',
  '06 Decisiones/Registro de decisiones',
].map((note) => note.replace(/\.md$/, ''));
const technicalDomainTargets = [...flowNotes, ...portalNotes]
  .map((note) => note.replace(/\.md$/, ''));
const portalHeadings = [
  'Propósito', 'Usuario', 'Acciones permitidas', 'Permisos y límites',
  'Reglas relevantes', 'Conectividad', 'Estado y mockup',
  'Especificación fuente', 'Dependencias', 'Referencia',
];
const implementedPortals = [
  {
    note: '03 Portales/Ruta y vendedor.md',
    status: /Mockup implementado.*diseño aprobado/i,
    spec: '../../superpowers/specs/2026-08-11-vafri-ruta-mockup-design.md',
    plan: '../../superpowers/plans/2026-08-11-vafri-ruta-mockup.md',
    mockup: '../../../mockups/vafri-ruta.html',
  },
  {
    note: '03 Portales/Almacén.md',
    status: /Mockup implementado.*diseño aprobado/i,
    spec: '../../superpowers/specs/2026-08-12-vafri-almacenista-pwa-mockup-design.md',
    plan: '../../superpowers/plans/2026-08-12-vafri-almacenista-pwa-mockup.md',
    mockup: '../../../mockups/vafri-almacen.html',
  },
  {
    note: '03 Portales/Atención a clientes.md',
    status: /Mockup implementado.*diseño aprobado/i,
    spec: '../../superpowers/specs/2026-08-12-vafri-atencion-clientes-pwa-mockup-design.md',
    plan: '../../superpowers/plans/2026-08-12-vafri-atencion-clientes-pwa-mockup.md',
    mockup: '../../../mockups/vafri-atencion-clientes.html',
  },
  {
    note: '03 Portales/Contabilidad.md',
    status: /Mockup implementado.*pendiente de revisión documental/i,
    spec: '../../superpowers/specs/2026-08-14-vafri-contabilidad-pwa-mockup-design.md',
    plan: '../../superpowers/plans/2026-08-14-vafri-contabilidad-pwa-mockup.md',
    mockup: '../../../mockups/vafri-contabilidad.html',
  },
  {
    note: '03 Portales/Gerencia.md',
    status: /Mockup implementado.*pendiente de revisión documental/i,
    spec: '../../superpowers/specs/2026-08-14-vafri-gerencia-pwa-mockup-design.md',
    plan: '../../superpowers/plans/2026-08-14-vafri-gerencia-pwa-mockup.md',
    mockup: '../../../mockups/vafri-gerencia.html',
  },
  {
    note: '03 Portales/Subgerencia.md',
    status: /Mockup implementado.*diseño aprobado para implementación.*solo lectura/i,
    spec: '../../superpowers/specs/2026-08-14-vafri-subgerencia-pwa-mockup-design.md',
    plan: '../../superpowers/plans/2026-08-14-vafri-subgerencia-pwa-mockup.md',
    mockup: '../../../mockups/vafri-subgerencia.html',
  },
];

const sourceInventory = [
  'propuesta_vafri_odoo.tex',
  '../../superpowers/specs/2026-08-11-vafri-ruta-mockup-design.md',
  '../../superpowers/specs/2026-08-12-vafri-almacenista-pwa-mockup-design.md',
  '../../superpowers/specs/2026-08-12-vafri-atencion-clientes-pwa-mockup-design.md',
  '../../superpowers/specs/2026-08-14-vafri-contabilidad-pwa-mockup-design.md',
  '../../superpowers/specs/2026-08-14-vafri-gerencia-pwa-mockup-design.md',
  '../../superpowers/specs/2026-08-14-vafri-subgerencia-pwa-mockup-design.md',
  '../../superpowers/plans/2026-08-11-vafri-ruta-mockup.md',
  '../../superpowers/plans/2026-08-12-vafri-almacenista-pwa-mockup.md',
  '../../superpowers/plans/2026-08-12-vafri-atencion-clientes-pwa-mockup.md',
  '../../superpowers/plans/2026-08-14-vafri-contabilidad-pwa-mockup.md',
  '../../superpowers/plans/2026-08-14-vafri-gerencia-pwa-mockup.md',
  '../../superpowers/plans/2026-08-14-vafri-subgerencia-pwa-mockup.md',
  '../../../mockups/vafri-ruta.html',
  '../../../mockups/vafri-almacen.html',
  '../../../mockups/vafri-atencion-clientes.html',
  '../../../mockups/vafri-contabilidad.html',
  '../../../mockups/vafri-gerencia.html',
  '../../../mockups/vafri-subgerencia.html',
  '../../superpowers/specs/2026-08-14-vafri-obsidian-vault-design.md',
  '../../superpowers/plans/2026-08-14-vafri-obsidian-vault.md',
];

async function readVault(note) {
  return readFile(path.join(vaultRoot, note), 'utf8');
}

async function vaultMarkdownNotes(directory = vaultRoot, prefix = '') {
  const entries = await readdir(directory, { withFileTypes: true });
  const notes = [];
  for (const entry of entries) {
    const relative = path.join(prefix, entry.name);
    if (entry.isDirectory()) notes.push(...await vaultMarkdownNotes(path.join(directory, entry.name), relative));
    else if (entry.isFile() && entry.name.endsWith('.md')) notes.push(relative);
  }
  return notes;
}

function markdownTargets(content) {
  return [...content.matchAll(/(?<!!)\[[^\]]*\]\(([^)]+)\)/g)]
    .map((match) => match[1].trim().replace(/^<|>$/g, ''))
    .filter((target) => target && !target.startsWith('#') && !/^[a-z]+:\/\//i.test(target));
}

function wikiTargets(content) {
  return [...content.matchAll(/\[\[([^\]|#]+)(?:#[^\]|]+)?(?:\|[^\]]*)?\]\]/g)]
    .map((match) => match[1].trim());
}

function mermaidBlock(content) {
  const match = content.match(/```mermaid\n([\s\S]*?)```/);
  assert.ok(match, 'expected a Mermaid block');
  return match[1];
}

test('Obsidian vault has executable entry maps and source references', async () => {
  const [inicio, executive, technical, sourceIndex] = await Promise.all(entryNotes.map(readVault));

  assert.match(inicio, /\[\[01 Mapa ejecutivo\]\]/);
  assert.match(inicio, /\[\[02 Mapa técnico\]\]/);
  assert.match(inicio, /\[\[99 Fuentes\/Índice de fuentes\]\]/);
  assert.match(inicio, /no sustituyen las fuentes/i);
  assert.match(executive, /```mermaid/);
  assert.match(technical, /```mermaid/);
  assert.match(sourceIndex, /\[propuesta_vafri_odoo\.tex\]\(propuesta_vafri_odoo\.tex\)/);
  assert.match(sourceIndex, /Última revisión: 2026-08-14/);
});

test('every Markdown and wikilink in the vault resolves', async () => {
  const notes = await vaultMarkdownNotes();
  for (const note of notes) {
    const content = await readVault(note);
    const noteDirectory = path.dirname(path.join(vaultRoot, note));

    for (const target of markdownTargets(content)) {
      const fileTarget = target.split('#', 1)[0];
      const resolved = path.resolve(noteDirectory, fileTarget);
      await assert.doesNotReject(access(resolved), `${note} has broken Markdown link: ${target}`);
    }

    for (const target of wikiTargets(content)) {
      const candidate = path.join(vaultRoot, `${target}.md`);
      await assert.doesNotReject(access(candidate), `${note} has broken wikilink: ${target}`);
    }
  }
});

test('maps preserve required executive and technical context', async () => {
  const executive = await readVault('01 Mapa ejecutivo.md');
  const technical = await readVault('02 Mapa técnico.md');
  const technicalMermaid = mermaidBlock(technical);

  for (const required of [
    '$178,000 MXN', '190 horas', '90 días', '40% / 30% / 30%',
    'Odoo.sh', 'Finkok', 'mockup', 'Fases', 'Prioridades',
    'Riesgos', 'Supuestos', 'Pendiente',
  ]) assert.match(executive, new RegExp(required.replace(/[.$]/g, '\\$&'), 'i'));

  for (const required of [
    'Odoo Enterprise / Odoo.sh', 'Módulos estándar', 'Módulos personalizados',
    'Multiempresa', 'Almacenes', 'Ventas / cobranza', 'Fiscal',
    'PWA internos', 'Distribuidores', 'Android Ruta',
  ]) assert.match(technicalMermaid, new RegExp(required));

  assert.match(technical, /neutral.*stock\.warehouse|stock\.warehouse.*neutral/i);
  assert.match(technical, /PWA.*en línea.*Android.*cola local|Android.*cola local.*PWA.*en línea/i);
  assert.match(technical, /acciones.*reporte.*demostrativas|reporte.*solo.*demostraci[oó]n/i);
  assert.match(technical, /3 S\.A\. de C\.V\. y 6 RESICO.*a confirmar\/configurar/i);
});

test('executive map links to commercial details, every portal, every flow, risks, and decisions', async () => {
  const executive = await readVault('01 Mapa ejecutivo.md');
  assert.deepEqual(wikiTargets(executive)
    .filter((target) => executiveTargets.includes(target)).sort(), [...executiveTargets].sort());
  assert.doesNotMatch(executive, /Próximamente documentado/);

  assert.match(executive, /Ruta y vendedor.*Mockup implementado.*diseño aprobado/i);
  assert.match(executive, /Almacén.*Mockup implementado.*diseño aprobado/i);
  assert.match(executive, /Atención a clientes.*Mockup implementado.*diseño aprobado/i);
  assert.match(executive, /Contabilidad.*Mockup implementado.*pendiente de revisión documental/i);
  assert.match(executive, /Gerencia.*Mockup implementado.*pendiente de revisión documental/i);
  assert.match(executive, /Subgerencia.*Mockup implementado.*diseño aprobado para implementación.*solo lectura/i);
  assert.match(executive, /Distribuidores.*alcance comercial definido.*mockup pendiente/i);
});

test('commercial notes preserve proposal values, scope boundaries, phases, and open items', async () => {
  const [quote, phases, scope, risks] = await Promise.all(commercialNotes.map(readVault));

  for (const required of [
    '$178,000 MXN', '190 horas', '90 días', '40% / 30% / 30%',
    '$32,600.64 MXN', 'IVA incluido', '$2,088 MXN', 'aproximad', 'confirm',
  ]) assert.match(quote, new RegExp(required.replace(/[.$]/g, '\\$&'), 'i'));
  assert.match(quote, /no incluye licencias Odoo.*Odoo\.sh.*timbres Finkok.*proveedores externos/i);

  for (const range of ['Días 1–10', 'Días 11–25', 'Días 26–40', 'Días 41–55', 'Días 56–70', 'Días 71–80', 'Días 81–90']) {
    assert.match(phases, new RegExp(range));
  }
  assert.match(phases, /preliminar.*confirm.*levantamiento.*SRS/i);
  assert.match(scope, /Incluye/i);
  assert.match(scope, /Excluye/i);
  assert.match(scope, /Pendiente de confirmar/i);
  for (const risk of ['alcance', 'datos fuente', 'fiscal', 'configur', 'report', 'mantenimiento']) {
    assert.match(risks, new RegExp(risk, 'i'));
  }
});

test('decision register records every confirmed design rule and preserves open questions', async () => {
  const decisions = await readVault('06 Decisiones/Registro de decisiones.md');
  assert.match(decisions, /^\| Fecha \| Decisión \| Estado \| Impacto \| Fuente \|$/m);
  assert.match(decisions, /^\| --- \| --- \| --- \| --- \| --- \|$/m);
  assert.deepEqual(decisionColumns, ['Fecha', 'Decisión', 'Estado', 'Impacto', 'Fuente']);
  assert.match(decisions, /Odoo\.sh.*módulos personalizados/i);
  assert.match(decisions, /entidad operativa.*neutral.*stock\.warehouse/i);
  assert.match(decisions, /solicita factura.*Sociedad.*sin factura.*RESICO/i);
  assert.match(decisions, /corrección.*motivo.*bitácora.*sin aprobación/i);
  assert.match(decisions, /doble 10%.*19%.*vendedor/i);
  assert.match(decisions, /tercera compra.*promedio/i);
  assert.match(decisions, /0–29.*verde.*30–59.*amarillo.*60\+.*rojo.*bloquea/i);
  assert.match(decisions, /acepta.*rechaza.*reconteo/i);
  assert.match(decisions, /Subgerencia.*solo lectura.*demostrativ/i);
  assert.match(decisions, /Android Ruta.*cola local.*PWA internos.*en línea.*sin cola local/i);
  assert.match(decisions, /decisión.*implementación.*19%.*sustituye.*propuesta/i);
  assert.match(decisions, /decisiones.*implementación.*0–29.*30–59.*60\+.*sustituyen.*propuesta/i);
  assert.doesNotMatch(decisions, /supersede/i);
  assert.match(decisions, /## Pendiente de confirmar/);
});

test('technical map links to every resolved portal and operational-flow note', async () => {
  const technical = await readVault('02 Mapa técnico.md');
  assert.deepEqual(wikiTargets(technical)
    .filter((target) => target !== '99 Fuentes/Índice de fuentes'), technicalDomainTargets);
  assert.doesNotMatch(technical, /Próximamente documentado/);
  for (const target of technicalDomainTargets) {
    await assert.doesNotReject(access(path.join(vaultRoot, `${target}.md`)));
  }
});

test('portal notes use the standard template and trace implemented references', async () => {
  for (const note of portalNotes) {
    const content = await readVault(note);
    for (const heading of portalHeadings) {
      assert.match(content, new RegExp(`^## ${heading}$`, 'm'), `${note} lacks ${heading}`);
    }
  }

  for (const portal of implementedPortals) {
    const content = await readVault(portal.note);
    assert.match(content, portal.status);
    for (const target of [portal.spec, portal.plan, portal.mockup]) {
      assert.ok(markdownTargets(content).includes(target), `${portal.note} lacks ${target}`);
      await assert.doesNotReject(access(path.resolve(path.dirname(path.join(vaultRoot, portal.note)), target)));
    }
  }

  const distributors = await readVault('03 Portales/Distribuidores.md');
  assert.match(distributors, /mockup pendiente/i);
  assert.ok(markdownTargets(distributors).includes('../99 Fuentes/propuesta_vafri_odoo.tex'));
  assert.doesNotMatch(distributors, /distribuidores-(?:pwa-)?mockup|distribuidores.*design/i);
});

test('flow notes crosslink portals and record agreed rules separately from proposal open items', async () => {
  for (const note of flowNotes) {
    const content = await readVault(note);
    assert.match(content, /Confirmad[oa]/i, `${note} must name confirmed rules`);
    assert.match(content, /Pendiente de confirmar/i, `${note} must preserve open questions`);
    assert.ok(wikiTargets(content).some((target) => target.startsWith('03 Portales/')),
      `${note} must crosslink a portal`);
  }

  const sales = await readVault('04 Flujos y reglas/Ventas, crédito y cobranza.md');
  assert.match(sales, /doble 10%.*19%/i);
  assert.match(sales, /0–29.*verde/i);
  assert.match(sales, /30–59.*amarillo/i);
  assert.match(sales, /60\+.*rojo.*bloquea/i);
  assert.match(sales, /tercera compra.*promedio.*cuenta/i);

  const inventory = await readVault('04 Flujos y reglas/Inventario, almacenes y cargas.md');
  assert.match(inventory, /neutral.*stock\.warehouse.*compañía|stock\.warehouse.*compañía.*neutral/i);
  assert.match(inventory, /carga sugerida.*producto adicional.*disponib/i);
  assert.match(inventory, /acepta.*rechaza.*reconteo/i);

  const fiscal = await readVault('04 Flujos y reglas/Fiscal y multiempresa.md');
  assert.match(fiscal, /solicita factura.*Sociedad/i);
  assert.match(fiscal, /sin factura.*RESICO/i);

  const authorization = await readVault('04 Flujos y reglas/Autorizaciones y auditoría.md');
  assert.match(authorization, /corrección.*motivo.*bitácora.*sin aprobación/i);
  assert.match(authorization, /no.*conciliación bancaria/i);
  assert.match(authorization, /Gerencia.*decide.*excepci/i);
  assert.match(authorization, /Subgerencia.*solo lectura.*reporte.*demostrativ/i);

  const connectivity = await readVault('04 Flujos y reglas/Conectividad y aplicaciones.md');
  assert.match(connectivity, /Android Ruta.*cola local/i);
  assert.match(connectivity, /PWA internos.*en línea.*sin cola local/i);
  assert.match(connectivity, /Distribuidores.*cola fiscal.*FIFO/i);
});

test('source index lists the exact current source inventory', async () => {
  const sourceIndex = await readVault('99 Fuentes/Índice de fuentes.md');

  for (const source of sourceInventory) {
    assert.match(sourceIndex, new RegExp(source.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')));
  }
  assert.deepEqual(markdownTargets(sourceIndex).sort(), sourceInventory.sort());

  assert.match(sourceIndex, /seis especificaciones de portal/i);
  assert.match(sourceIndex, /seis planes de portal/i);
  assert.match(sourceIndex, /seis mockups de portal/i);
  assert.match(sourceIndex, /Distribuidores.*no.*(especificación|plan|mockup)/i);
  for (const target of [...commercialNotes, ...decisionNotes].map((note) => note.replace(/\.md$/, ''))) {
    assert.ok(wikiTargets(sourceIndex).includes(target), `source index lacks ${target}`);
  }
});

test('configuración compartida y Guía Codex mantienen la bóveda portable', async () => {
  const obsidianRoot = path.join(vaultRoot, '.obsidian');
  const [app, templates, gitignore, decisionTemplate, sessionTemplate, guide, configEntries] = await Promise.all([
    readFile(path.join(obsidianRoot, 'app.json'), 'utf8'),
    readFile(path.join(obsidianRoot, 'templates.json'), 'utf8'),
    readFile(path.join(vaultRoot, '.gitignore'), 'utf8'),
    readVault('98 Plantillas/Decisión.md'),
    readVault('98 Plantillas/Sesión.md'),
    readVault('Guía Codex.md'),
    readdir(obsidianRoot),
  ]);

  assert.deepEqual(JSON.parse(app), {
    newFileLocation: 'folder',
    newFileFolderPath: '00 Inbox',
    attachmentFolderPath: '99 Fuentes/Adjuntos',
    useMarkdownLinks: false,
  });
  assert.deepEqual(JSON.parse(templates), { folder: '98 Plantillas' });
  assert.deepEqual(configEntries.sort(), ['app.json', 'templates.json']);
  assert.equal(gitignore, '.obsidian/workspace*.json\n.obsidian/.trash/\n.DS_Store\n');

  for (const sharedAsset of ['.obsidian/app.json', '.obsidian/templates.json', '98 Plantillas/Decisión.md', '98 Plantillas/Sesión.md']) {
    assert.doesNotMatch(gitignore, new RegExp(sharedAsset.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')));
  }
  for (const folder of ['00 Inbox/.gitkeep', '99 Fuentes/Adjuntos/.gitkeep']) {
    await assert.doesNotReject(access(path.join(vaultRoot, folder)));
  }

  for (const field of ['Fecha', 'Decisión', 'Estado', 'Impacto', 'Fuente']) {
    assert.match(decisionTemplate, new RegExp(field));
  }
  for (const field of ['Fuente', 'Confirmado', 'Pendiente', 'Seguimiento']) {
    assert.match(sessionTemplate, new RegExp(field, 'i'));
  }

  assert.match(guide, /Codex.*solo.*docs\/obsidian|docs\/obsidian.*solo.*Codex/i);
  assert.match(guide, /propuesta.*especificaciones.*planes.*mockups.*solo lectura/i);
  assert.match(guide, /dominio.*primero.*registro de decisiones/i);
  assert.match(guide, /confirmad[oa].*pendiente.*distint|pendiente.*confirmad[oa].*distint/i);
  assert.match(guide, /enlace.*fuente|fuente.*enlace/i);
  assert.match(guide, /node --test tests\/vafri-obsidian-vault\.test\.mjs/);
  assert.match(guide, /git diff/);
});
