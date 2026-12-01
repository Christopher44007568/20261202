import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

// 极简浏览器环境桩，仅覆盖应用实际用到的 DOM API。
class El {
  tagName = 'div';
  children: El[] = [];
  attributes = new Map<string, string>();
  listeners = new Map<string, EventListener>();
  innerHTML = '';
  textContent = '';
  className = '';
  value = '';
  hidden = false;
  constructor(tag = 'div') { this.tagName = tag; }
  setAttribute(k: string, v: string) { this.attributes.set(k, v); }
  getAttribute(k: string) { return this.attributes.get(k) ?? null; }
  addEventListener(t: string, fn: EventListener) { this.listeners.set(t, fn); }
  removeEventListener() {}
  appendChild(child: El) { this.children.push(child); return child; }
  querySelector() { return new El(); }
  querySelectorAll(): El[] { return []; }
  closest() { return null; }
  contains() { return false; }
  focus() {}
  reset() {}
  click() { this.listeners.get('click')?.({} as Event); }
  get elements() { return { namedItem: () => new El('input') }; }
}

describe('浏览器环境冒烟（构建产物可被模块系统加载）', () => {
  it('customElements 注册全部组件且不报错', async () => {
    const registry = new Map<string, CustomElementConstructor>();
    (globalThis as Record<string, unknown>).customElements = {
      define: (name: string, ctor: CustomElementConstructor) => registry.set(name, ctor),
      get: (name: string) => registry.get(name),
    };
    (globalThis as Record<string, unknown>).HTMLElement = class {};
    (globalThis as Record<string, unknown>).document = {
      querySelector: () => new El(),
      createElement: () => new El('a'),
    };
    const memory = new Map<string, string>();
    (globalThis as Record<string, unknown>).localStorage = {
      getItem: (k: string) => memory.get(k) ?? null,
      setItem: (k: string, v: string) => memory.set(k, v),
      removeItem: (k: string) => memory.delete(k),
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
    (globalThis as Record<string, unknown>).URL = { createObjectURL: () => 'blob:x', revokeObjectURL: () => {} };

    await import('../dist/main.js');
    for (const name of [
      'app-shell', 'regions-panel', 'lines-panel', 'facilities-panel',
      'investigations-panel', 'summary-dashboard',
    ]) {
      assert.ok(registry.has(name), `缺少组件 ${name}`);
    }
  });
});
