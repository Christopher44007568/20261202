import { JSDOM } from 'jsdom';

/**
 * 为 Lit 组件测试安装 jsdom 全局环境。
 * 必须在导入任何 Lit 组件之前调用。
 * @returns {import('jsdom').JSDOM}
 */
export function installDom() {
  const dom = new JSDOM('<!doctype html><html><body></body></html>', {
    url: 'http://localhost/',
    pretendToBeVisual: true,
  });
  const { window } = dom;

  const keys = [
    'window',
    'document',
    'HTMLElement',
    'customElements',
    'Event',
    'CustomEvent',
    'MouseEvent',
    'PointerEvent',
    'Node',
    'Element',
    'SVGElement',
    'getComputedStyle',
    'requestAnimationFrame',
    'cancelAnimationFrame',
    'localStorage',
    'navigator',
    'NodeFilter',
    'DocumentFragment',
    'MutationObserver',
  ];
  for (const key of keys) {
    if (window[key] === undefined) continue;
    try {
      globalThis[key] = window[key];
    } catch {
      Object.defineProperty(globalThis, key, {
        value: window[key],
        configurable: true,
        writable: true,
      });
    }
  }
  globalThis.window = window;
  globalThis.document = window.document;
  return dom;
}

/**
 * 等待 Lit 完成多层嵌套组件的渲染队列。
 * @param {number} rounds
 * @returns {Promise<void>}
 */
export async function flushUpdates(rounds = 4) {
  for (let i = 0; i < rounds; i += 1) {
    await new Promise((resolve) => setTimeout(resolve, 5));
  }
}
