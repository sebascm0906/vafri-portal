import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import test from 'node:test';
import vm from 'node:vm';

const mockupPath = new URL('../mockups/vafri-almacen.html', import.meta.url);

async function createAppRuntime() {
  const html = await readFile(mockupPath, 'utf8');
  const script = html.match(/<script>([\s\S]*)<\/script>/)[1];
  const embeddedLogo = html.match(/<template data-screen="login">[\s\S]*?<img src="([^"]+)"/)[1];
  const listeners = {};
  const app = {
    dataset: {},
    innerHTML: '',
    addEventListener(type, listener) { listeners[type] = listener; },
    querySelector() { return { focus() {} }; },
  };
  const context = {
    app,
    document: {
      querySelector(selector) {
        if (selector === '#app') return app;
        if (selector === 'template[data-screen="login"]') {
          return { content: { querySelector: () => ({ getAttribute: () => embeddedLogo }) } };
        }
        return null;
      },
    },
  };
  vm.runInNewContext(`${script}\nglobalThis.__test = { state, renderScreen };`, context);
  return { app, listeners, ...context.__test };
}

function eventFor(dataset) {
  return { target: { closest: () => ({ dataset }) } };
}

test('Vafri Almacén mockup provides employee entry and application shell screens', async () => {
  const html = await readFile(mockupPath, 'utf8');

  for (const expectedMarkup of [
    'Número de empleado',
    'PIN',
    'Ingresar al almacén',
    'data-screen="login"',
    'data-screen="home"',
    'data-screen="receipts"',
    'data-screen="transfers"',
    'data-screen="inventory"',
    'renderScreen',
  ]) {
    assert.ok(html.includes(expectedMarkup), `expected ${expectedMarkup}`);
  }
});

test('employee login opens Carlos warehouse home', async () => {
  const runtime = await createAppRuntime();

  runtime.listeners.click(eventFor({ action: 'login' }));

  assert.equal(runtime.state.screen, 'home');
  assert.match(runtime.app.innerHTML, /Buen día, Carlos/);
});
