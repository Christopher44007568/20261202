import type { PersistedState } from './types';

const KEY = 'review-queue:v1';
export const TAB_ID = `tab-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`;

export function loadState(): PersistedState | null {
  try {
    const raw = localStorage.getItem(KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as PersistedState;
    if (!Array.isArray(parsed.docs) || !Array.isArray(parsed.items)) return null;
    return parsed;
  } catch {
    return null;
  }
}

export function saveState(state: PersistedState): void {
  localStorage.setItem(KEY, JSON.stringify(state));
}

export function clearState(): void {
  localStorage.removeItem(KEY);
}

export type StorageListener = (state: PersistedState) => void;

/** 监听其他标签页写入的状态（同一标签页的 setItem 不会触发 storage 事件）。 */
export function onExternalState(listener: StorageListener): () => void {
  const handler = (e: StorageEvent) => {
    if (e.key !== KEY || !e.newValue) return;
    try {
      listener(JSON.parse(e.newValue) as PersistedState);
    } catch {
      /* 忽略损坏的载荷 */
    }
  };
  window.addEventListener('storage', handler);
  return () => window.removeEventListener('storage', handler);
}
