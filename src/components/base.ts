import { store } from '../store-instance.ts';

/**
 * 组件基类：订阅全局 Store，数据任意变更后统一重新渲染，
 * 从而保证“修改区域归属 → 所有冲突摘要即时更新”。
 */
export abstract class ReactiveElement extends HTMLElement {
  private unsubscribe: (() => void) | null = null;

  connectedCallback(): void {
    this.unsubscribe = store.subscribe(() => this.render());
    this.render();
  }

  disconnectedCallback(): void {
    this.unsubscribe?.();
    this.unsubscribe = null;
  }

  abstract render(): void;

  /** 事件委托辅助：按 data-action 分发。 */
  on(selector: string, eventName: string, handler: (target: HTMLElement, event: Event) => void): void {
    const root = this.querySelector(selector);
    if (!root || (root as HTMLElement & { bound?: boolean }).bound) return;
    (root as HTMLElement & { bound?: boolean }).bound = true;
    root.addEventListener(eventName, (event) => {
      const target = (event.target as HTMLElement).closest<HTMLElement>('[data-action]');
      if (target && root.contains(target)) handler(target, event);
    });
  }
}

/** HTML 转义，所有用户输入都经此输出，防止注入破坏本地界面。 */
export function esc(value: unknown): string {
  return String(value ?? '')
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;')
    .replaceAll("'", '&#39;');
}

/** 简易格式化时间戳。 */
export function formatTime(iso: string): string {
  if (!iso) return '—';
  return iso.replace('T', ' ');
}

/** 触发顶层提示条。 */
export function notify(message: string, tone: 'info' | 'warn' | 'error' = 'info'): void {
  window.dispatchEvent(new CustomEvent('app-notify', { detail: { message, tone } }));
}
