// Minimal DOM stubs: enough surface to instantiate the custom elements and
// exercise setData/render and event bubbling without a real browser.
import test from 'node:test';
import assert from 'node:assert/strict';
import { analyze } from '../src/model.js';
import { createSeedState } from '../src/seed.js';

class StubElement {
  constructor() {
    this.children = [];
    this.dataset = {};
    this.style = {};
    this._listeners = new Map();
  }
  attachShadow() {
    this.shadowRoot = new ShadowStub();
    return this.shadowRoot;
  }
  addEventListener(type, handler) {
    if (!this._listeners.has(type)) this._listeners.set(type, []);
    this._listeners.get(type).push(handler);
  }
  removeEventListener() {}
  dispatchEvent(event) {
    for (const handler of this._listeners.get(event.type) || []) handler(event);
    return true;
  }
  setPointerCapture() {}
  getBoundingClientRect() {
    return { left: 0, top: 0, width: 960, height: 560 };
  }
  closest() {
    return null;
  }
  querySelectorAll() {
    return [];
  }
  querySelector() {
    return null;
  }
}

class ShadowStub extends StubElement {
  set innerHTML(value) {
    this._html = value;
    assert.ok(typeof value === 'string' && value.length > 0);
  }
  get innerHTML() {
    return this._html || '';
  }
  getElementById(id) {
    const element = new StubElement();
    element.id = id;
    if (id === 'canvas') {
      element.viewBox = { baseVal: { width: 960, height: 560 } };
    }
    return element;
  }
}

class StubCustomEvent {
  constructor(type, init = {}) {
    this.type = type;
    this.detail = init.detail;
    this.bubbles = init.bubbles;
    this.composed = init.composed;
  }
}

globalThis.HTMLElement = StubElement;
globalThis.customElements = {
  registry: new Map(),
  define(name, ctor) {
    this.registry.set(name, ctor);
  },
  get(name) {
    return this.registry.get(name);
  },
};
globalThis.CustomEvent = StubCustomEvent;

const { GraphView } = await import('../src/components/graph-view.js');
const { Timeline } = await import('../src/components/timeline.js');
const { Inspector } = await import('../src/components/inspector.js');
const { ConflictPanel } = await import('../src/components/conflict-panel.js');

const state = createSeedState();
const analysis = analyze(state);

test('四个自定义元素全部注册', () => {
  for (const name of ['rcg-graph-view', 'rcg-timeline', 'rcg-inspector', 'rcg-conflict-panel']) {
    assert.ok(customElements.get(name), `${name} 未注册`);
  }
});

test('图视图渲染并高亮冲突路径', () => {
  const view = new GraphView();
  view.attachShadow();
  view.connectKind = 'mutex';
  view.setData(state, analysis, { type: null, id: null });
  assert.ok(view.shadowRoot.innerHTML.includes('data-node-id="T1"'));
  const conflict = analysis.conflicts.find((item) => item.type === 'mutex');
  view.setData(state, analysis, { type: 'conflict', id: conflict.id });
  assert.ok(view.shadowRoot.innerHTML.includes('edge hot')
    || view.shadowRoot.innerHTML.includes('hot'));
  view.highlightPath(conflict.path);
  assert.deepEqual(view.highlightedPath, conflict.path);
});

test('时间线渲染期望窗口与排程窗口', () => {
  const timeline = new Timeline();
  timeline.attachShadow();
  timeline.setData(state, analysis, { type: null, id: null });
  const html = timeline.shadowRoot.innerHTML;
  assert.ok(html.includes('scheduled'));
  assert.ok(html.includes('desired'));
  assert.ok(html.includes('data-task-id="T1"'));
});

test('检查器根据选中对象渲染对应表单', () => {
  const inspector = new Inspector();
  inspector.attachShadow();
  inspector.setData(state, { type: 'node', id: 'T1' });
  assert.ok(inspector.shadowRoot.innerHTML.includes('duration'));
  inspector.setData(state, { type: 'edge', id: 'E1' });
  assert.ok(inspector.shadowRoot.innerHTML.includes('edge-form'));
});

test('冲突面板渲染每条冲突及其定位路径', () => {
  const panel = new ConflictPanel();
  panel.attachShadow();
  panel.setData(state, analysis, { type: null, id: null });
  const html = panel.shadowRoot.innerHTML;
  assert.ok(html.includes('定位路径'));
  assert.ok(html.includes('T5 → T6'));
  assert.ok(html.includes(`总工期 ${analysis.schedule.makespan}`));
});
