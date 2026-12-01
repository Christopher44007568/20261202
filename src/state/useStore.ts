import { useSyncExternalStore } from 'react';
import { store, type Toast } from './store';
import type { AppState } from '../core/types';

/** 订阅全局应用状态，跨标签页 storage 事件会自动触发重渲染 */
export function useAppState(): AppState {
  return useSyncExternalStore(store.subscribe, store.getState.bind(store));
}

export function useToasts(): Toast[] {
  return useSyncExternalStore(store.subscribeToasts, store.getToasts.bind(store));
}

export { store };
