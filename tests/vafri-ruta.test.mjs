import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import test from 'node:test';

const mockupPath = new URL('../mockups/vafri-ruta.html', import.meta.url);

test('Vafri Ruta mockup provides the application shell screens', async () => {
  const html = await readFile(mockupPath, 'utf8');

  for (const expectedMarkup of [
    'id="app"',
    'data-screen="login"',
    'data-screen="home"',
    'data-screen="route"',
    'data-screen="client"',
    'data-screen="sale"',
    'data-screen="collections"',
    'data-screen="inventory"',
    'data-screen="new-client"',
    'renderScreen',
  ]) {
    assert.ok(html.includes(expectedMarkup), `expected ${expectedMarkup}`);
  }
});

test('Vafri Ruta exposes the route workflow labels', async () => {
  const html = await readFile(mockupPath, 'utf8');

  for (const label of [
    'Número de vendedor',
    'PIN',
    'Iniciar ruta',
    'Siguiente parada',
    'Inicio',
    'Ruta',
    'Inventario',
    'Clientes',
    'Más',
    'Pendientes por sincronizar',
  ]) {
    assert.ok(html.includes(label), `expected workflow label: ${label}`);
  }
});

test('Vafri Ruta exposes credit-aware sales controls', async () => {
  const html = await readFile(mockupPath, 'utf8');

  for (const label of [
    'Al corriente',
    'Atención',
    'Venta bloqueada',
    '19%',
    'Nueva venta',
    'Cobrar saldo',
    'Sin existencias suficientes',
    'data-credit-status',
  ]) {
    assert.ok(html.includes(label), `expected credit or sale control: ${label}`);
  }
});
