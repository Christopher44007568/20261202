import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';

const require = createRequire(import.meta.url);
const here = dirname(fileURLToPath(import.meta.url));
const root = join(here, '..');

const candidates = [
  '/tmp/ui-check/node_modules/jsdom',
  '/tmp/agenttrace-jsdom/node_modules/jsdom',
  '/tmp/qg-ui-test/node_modules/jsdom'
];
const jsdomPath = candidates.find((candidate) => {
  try {
    require.resolve(candidate);
    return true;
  } catch {
    return false;
  }
});

const pageTest = jsdomPath ? test : test.skip;
pageTest('页面级冒烟：app.js 注册组件并渲染样例', async () => {
  const { JSDOM } = require(jsdomPath);
  const dom = new JSDOM(readFileSync(join(root, 'index.html'), 'utf8'), {
    url: 'http://127.0.0.1:8123/',
    runScripts: 'outside-only',
    pretendToBeVisual: true
  });
  const { window } = dom;
  window.fetch = () => Promise.resolve({
    ok: true,
    json: () => Promise.resolve(
      JSON.parse(readFileSync(join(root, 'data/sample.json'), 'utf8'))
    )
  });

  globalThis.window = window;
  globalThis.document = window.document;
  globalThis.customElements = window.customElements;
  globalThis.HTMLElement = window.HTMLElement;
  globalThis.Event = window.Event;
  globalThis.CustomEvent = window.CustomEvent;
  globalThis.EventTarget = window.EventTarget;
  globalThis.structuredClone ??= (value) => JSON.parse(JSON.stringify(value));

  const originalFetch = globalThis.fetch;
  globalThis.fetch = window.fetch;
  await import('../src/app.js');
  await new Promise((resolve) => setTimeout(resolve, 200));
  globalThis.fetch = originalFetch;

  const canvas = window.document.querySelector('topology-canvas');
  const svg = canvas.shadowRoot.querySelector('svg');
  assert.equal(svg.querySelectorAll('.node').length, 11);
  assert.equal(svg.querySelectorAll('[data-link-id]').length, 10);

  const list = window.document.querySelector('diagnostic-list');
  assert.equal(list.shadowRoot.querySelectorAll('.item').length, 3);
  assert.equal(
    typeof window.customElements.get('topology-toolbar'),
    'function'
  );

  delete globalThis.window;
  delete globalThis.document;
  delete globalThis.customElements;
  delete globalThis.HTMLElement;
  delete globalThis.Event;
  delete globalThis.CustomEvent;
  delete globalThis.EventTarget;
});
