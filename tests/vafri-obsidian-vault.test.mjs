import assert from 'node:assert/strict';
import { access, readFile } from 'node:fs/promises';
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
const entryNoteNames = new Set(entryNotes.map((note) => note.replace(/\.md$/, '')));
const futureExecutiveTargets = [
  '05 Proyecto comercial/Fases y entregables',
  '05 Proyecto comercial/Riesgos y pendientes',
  '06 Decisiones/Registro de decisiones',
  '05 Proyecto comercial/Cotización y pagos',
  '05 Proyecto comercial/Alcance, supuestos y exclusiones',
  '03 Portales/Ruta y vendedor',
  '03 Portales/Almacén',
  '03 Portales/Atención a clientes',
  '03 Portales/Contabilidad',
  '03 Portales/Gerencia',
  '03 Portales/Subgerencia',
  '03 Portales/Distribuidores',
];
const futureTechnicalTargets = [
  '04 Flujos y reglas/Ventas, crédito y cobranza',
  '04 Flujos y reglas/Inventario, almacenes y cargas',
  '04 Flujos y reglas/Fiscal y multiempresa',
  '04 Flujos y reglas/Autorizaciones y auditoría',
  '04 Flujos y reglas/Conectividad y aplicaciones',
  '03 Portales/Ruta y vendedor',
  '03 Portales/Almacén',
  '03 Portales/Atención a clientes',
  '03 Portales/Contabilidad',
  '03 Portales/Gerencia',
  '03 Portales/Subgerencia',
  '03 Portales/Distribuidores',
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

test('entry-source notes resolve their existing Markdown and wikilinks', async () => {
  for (const note of entryNotes) {
    const content = await readVault(note);
    const noteDirectory = path.dirname(path.join(vaultRoot, note));

    for (const target of markdownTargets(content)) {
      const fileTarget = target.split('#', 1)[0];
      const resolved = path.resolve(noteDirectory, fileTarget);
      await assert.doesNotReject(access(resolved), `${note} has broken Markdown link: ${target}`);
    }

    for (const target of wikiTargets(content)) {
      if (!entryNoteNames.has(target)) continue;
      const candidate = path.join(vaultRoot, `${target}.md`);
      await assert.doesNotReject(access(candidate), `${note} has broken entry-source wikilink: ${target}`);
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
    'Riesgos', 'Supuestos', 'Pendiente', 'Próximamente documentado',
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

test('executive map lists only labeled future destinations and approved portal statuses', async () => {
  const executive = await readVault('01 Mapa ejecutivo.md');
  const futureTargets = wikiTargets(executive)
    .filter((target) => target !== '99 Fuentes/Índice de fuentes');

  assert.deepEqual(futureTargets, futureExecutiveTargets);
  for (const target of futureExecutiveTargets) {
    const escapedTarget = target.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    assert.match(executive, new RegExp(`Próximamente documentado[^\\n]*\\[\\[${escapedTarget}(?:\\]\\]|\\|)`));
  }

  assert.match(executive, /Ruta y vendedor.*Mockup implementado.*diseño aprobado/i);
  assert.match(executive, /Almacén.*Mockup implementado.*diseño aprobado/i);
  assert.match(executive, /Atención a clientes.*Mockup implementado.*diseño aprobado/i);
  assert.match(executive, /Contabilidad.*Mockup implementado.*pendiente de revisión documental/i);
  assert.match(executive, /Gerencia.*Mockup implementado.*pendiente de revisión documental/i);
  assert.match(executive, /Subgerencia.*Mockup implementado.*diseño aprobado para implementación.*solo lectura/i);
  assert.match(executive, /Distribuidores.*alcance comercial definido.*mockup pendiente/i);
});

test('technical map lists only labeled future domain destinations', async () => {
  const technical = await readVault('02 Mapa técnico.md');
  const futureTargets = wikiTargets(technical)
    .filter((target) => target !== '99 Fuentes/Índice de fuentes');

  assert.deepEqual(futureTargets, futureTechnicalTargets);
  for (const target of futureTechnicalTargets) {
    const escapedTarget = target.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    assert.match(technical, new RegExp(`Próximamente documentado[^\\n]*\\[\\[${escapedTarget}(?:\\]\\]|\\|)`));
  }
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
});
