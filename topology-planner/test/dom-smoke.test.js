import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { existsSync } from 'node:fs';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';

const require = createRequire(import.meta.url);

const JSOM_CANDIDATES = [
  'jsdom',
  '/tmp/ui-check/node_modules/jsdom',
  '/tmp/agenttrace-jsdom/node_modules/jsdom',
  '/tmp/qg-ui-test/node_modules/jsdom'
];
const jsdomPath = JSOM_CANDIDATES.find((candidate) => {
  try {
    require.resolve(candidate);
    return true;
  } catch {
    return existsSync(join('/', candidate));
  }
});

const domTest = jsdomPath ? test : test.skip;
if (!jsdomPath) {
  domTest('DOM 冒烟测试（未安装 jsdom，自动跳过）', () => {});
}
const { JSDOM } = jsdomPath ? require(jsdomPath) : { JSDOM: null };

const here = dirname(fileURLToPath(import.meta.url));
const sample = JSON.parse(readFileSync(join(here, '../data/sample.json'), 'utf8'));

let dom;
let window;

before(async () => {
  dom = new JSDOM('<!doctype html><body><div id="host"></div></body>', {
    url: 'http://localhost/',
    runScripts: 'outside-only',
    pretendToBeVisual: true
  });
  window = dom.window;
  globalThis.window = window;
  globalThis.document = window.document;
  globalThis.customElements = window.customElements;
  globalThis.Event = window.Event;
  globalThis.CustomEvent = window.CustomEvent;
  globalThis.EventTarget = window.EventTarget;
  globalThis.HTMLElement = window.HTMLElement;
  globalThis.structuredClone ??= (value) => JSON.parse(JSON.stringify(value));
});

after(() => {
  delete globalThis.window;
  delete globalThis.document;
  delete globalThis.customElements;
  delete globalThis.Event;
  delete globalThis.CustomEvent;
  delete globalThis.EventTarget;
  delete globalThis.HTMLElement;
});

domTest('画布渲染全部节点、连线与非法连接标记', async () => {
  const [{ TopologyCanvas }, { TopologyModel }] = await Promise.all([
    import('../src/components/topology-canvas.js'),
    import('../src/model.js')
  ]);
  window.customElements.define('smoke-canvas', TopologyCanvas);

  const model = new TopologyModel(sample);
  const canvas = document.createElement('smoke-canvas');
  document.getElementById('host').append(canvas);
  canvas.setModel(model);

  const svg = canvas.shadowRoot.querySelector('svg');
  assert.equal(svg.querySelectorAll('.node').length, sample.nodes.length);
  assert.equal(svg.querySelectorAll('[data-link-id]').length, sample.links.length);
  assert.ok(svg.querySelectorAll('.link.illegal').length >= 1);

  const targetNode = svg.querySelector('[data-node-id="h-iso"]');
  assert.ok(targetNode.querySelector('circle'), '无出口子网节点应显示诊断角标');

  const beforeCount = model.diagnostics.length;
  canvas._toSvgPoint = () => ({ x: 160, y: 170 });
  canvas._zoneAt = () => model.getZone('untrust');
  const down = new window.Event('pointerdown', { bubbles: true });
  targetNode.dispatchEvent(down);
  window.dispatchEvent(new window.Event('pointermove'));
  window.dispatchEvent(new window.Event('pointerup'));
  assert.equal(model.getNode('h-iso').zone, 'untrust');
  assert.notEqual(model.diagnostics.length, beforeCount);
  assert.ok(
    model.diagnostics.some((item) => item.rule === 'illegal-zone'),
    '拖入未放通分区后应出现跨分区非法连接诊断'
  );
});

domTest('检查器与诊断列表随分区移动重算', async () => {
  const [{ InspectorPanel }, { DiagnosticList }] = await Promise.all([
    import('../src/components/inspector-panel.js'),
    import('../src/components/diagnostic-list.js')
  ]);
  const { TopologyModel } = await import('../src/model.js');
  window.customElements.define('smoke-inspector', InspectorPanel);
  window.customElements.define('smoke-diag-list', DiagnosticList);

  const model = new TopologyModel(sample);
  const inspector = document.createElement('smoke-inspector');
  const list = document.createElement('smoke-diag-list');
  document.getElementById('host').append(inspector, list);
  inspector.setModel(model);
  list.setModel(model);

  inspector.showNode('h-db');
  assert.ok(inspector.shadowRoot.getElementById('zone-select'));
  const initialItems = list.shadowRoot.querySelectorAll('.item').length;

  model.moveNodeToZone('h-db', 'untrust');
  const movedItems = list.shadowRoot.querySelectorAll('.item').length;
  assert.notEqual(movedItems, initialItems);
  assert.ok(list.shadowRoot.textContent.includes('跨分区非法连接'));
});
