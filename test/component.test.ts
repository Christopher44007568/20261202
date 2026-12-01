import assert from 'node:assert/strict';
import { afterEach, describe, it } from 'node:test';
import { Store } from '../src/core/store.ts';

// 轻量 DOM 桩：支持 innerHTML 解析、事件委托、closest / contains。
class StubElement {
  tagName = 'div';
  innerHTML = '';
  textContent = '';
  className = '';
  value = '';
  hidden = false;
  dataset: Record<string, string> = {};
  private listeners = new Map<string, EventListener>();
  children: StubElement[] = [];
  elements = { namedItem: () => null };

  constructor(tag = 'div') {
    this.tagName = tag;
  }
  setAttribute() {}
  getAttribute() { return null; }
  addEventListener(type: string, fn: EventListener) { this.listeners.set(type, fn); }
  removeEventListener() {}
  appendChild(child: StubElement) { this.children.push(child); return child; }
  focus() {}
  reset() {}
  click() { this.dispatch('click'); }
  dispatch(type: string, payload?: Event) { this.listeners.get(type)?.(payload ?? ({} as Event)); }
  closest(): StubElement | null { return this; }
  contains() { return true; }
  querySelector(): StubElement { return new StubElement(); }
  querySelectorAll(): StubElement[] { return []; }
}

const memory = new Map<string, string>();
(globalThis as Record<string, unknown>).localStorage = {
  getItem: (key: string) => memory.get(key) ?? null,
  setItem: (key: string, value: string) => void memory.set(key, value),
  removeItem: (key: string) => void memory.delete(key),
  clear: () => memory.clear(),
};
(globalThis as Record<string, unknown>).HTMLElement = StubElement;
(globalThis as Record<string, unknown>).customElements = {
  define: () => {},
  get: () => undefined,
};
(globalThis as Record<string, unknown>).document = {
  querySelector: () => new StubElement(),
  createElement: () => new StubElement('a'),
};
(globalThis as Record<string, unknown>).window = {
  dispatchEvent: () => true,
  addEventListener: () => {},
  confirm: () => true,
  setTimeout,
  clearTimeout,
};
(globalThis as Record<string, unknown>).Blob = class {};
(globalThis as Record<string, unknown>).FileReader = class {};
(globalThis as Record<string, unknown>).URL = {
  createObjectURL: () => 'blob:x',
  revokeObjectURL: () => {},
};

afterEach(() => memory.clear());

describe('组件渲染（DOM 桩）', () => {
  it('仪表盘随 Store 变更重新渲染并输出冲突标记', async () => {
    const [{ store }, { SummaryDashboard }] = await Promise.all([
      import('../src/store-instance.ts'),
      import('../src/components/summary-dashboard.ts'),
    ]);
    store.replaceDatabase({
      version: 1, regions: [], lines: [], facilities: [], investigations: [],
    });

    const dashboard = new SummaryDashboard() as unknown as StubElement & { render(): void };
    dashboard.connectedCallback();
    assert.match(dashboard.innerHTML, /当前没有冲突/);

    const region = store.addRegion({ name: '北塬村', note: '' });
    const line = store.addLine({ name: '北塬线', regionId: region.id, voltage: '10kV' });
    store.addInvestigation({
      code: 'BY-1', lineId: line.id, outageStart: '', outageEnd: '',
      cause: '', households: 10, action: '', recorder: '',
    });
    assert.match(dashboard.innerHTML, /北塬村/);

    // 软删除线路 → 仪表盘必须出现 line-deleted 冲突与“挂账”统计
    store.deleteLine(line.id);
    assert.match(dashboard.innerHTML, /线路已删除/);
    assert.match(dashboard.innerHTML, /调查记录仍保留/);
  });

  it('线路面板渲染归属下拉与删除挂账样式', async () => {
    const [{ store }, { LinesPanel }] = await Promise.all([
      import('../src/store-instance.ts'),
      import('../src/components/lines-panel.ts'),
    ]);
    store.replaceDatabase({
      version: 1, regions: [], lines: [], facilities: [], investigations: [],
    });
    const region = store.addRegion({ name: '东河村', note: '' });
    const line = store.addLine({ name: '东河一线', regionId: region.id, voltage: '10kV' });
    store.addInvestigation({
      code: 'DH-1', lineId: line.id, outageStart: '', outageEnd: '',
      cause: '', households: 5, action: '', recorder: '',
    });

    const panel = new LinesPanel() as unknown as StubElement & { render(): void; connectedCallback(): void };
    panel.connectedCallback();
    assert.match(panel.innerHTML, /东河一线/);
    assert.match(panel.innerHTML, /reassign-line/);
    assert.match(panel.innerHTML, /删除线路/);

    const before = store.state.lines.length;
    store.deleteLine(line.id);
    assert.equal(store.state.lines.length, before, '有调查挂账时软删除，线路仍在列表');
    assert.match(panel.innerHTML, /已删除（挂账）/);
  });
});
