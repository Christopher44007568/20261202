import type { WorkbenchEvent } from '../core/types';

export interface EventBus {
  post(event: WorkbenchEvent): void;
  subscribe(handler: (event: WorkbenchEvent) => void): () => void;
  destroy(): void;
}

const CHANNEL_NAME = 'hall-maintenance-events';
const STORAGE_KEY = 'hall-maintenance.event-bus';

interface StorageEnvelope {
  event: WorkbenchEvent;
  sentAt: number;
}

export function createEventBus(selfTabId: string): EventBus {
  const handlers = new Set<(event: WorkbenchEvent) => void>();

  let channel: BroadcastChannel | null = null;
  if (typeof BroadcastChannel !== 'undefined') {
    channel = new BroadcastChannel(CHANNEL_NAME);
    channel.onmessage = (message: MessageEvent<WorkbenchEvent>) => {
      handlers.forEach((handler) => handler(message.data));
    };
  }

  const onStorage = (storageEvent: StorageEvent) => {
    if (storageEvent.key !== STORAGE_KEY || !storageEvent.newValue) {
      return;
    }
    try {
      const envelope = JSON.parse(storageEvent.newValue) as StorageEnvelope;
      if (envelope.event.tabId === selfTabId) {
        return;
      }
      handlers.forEach((handler) => handler(envelope.event));
    } catch {
      // 忽略无法解析的历史写入
    }
  };

  if (typeof window !== 'undefined' && window.addEventListener) {
    window.addEventListener('storage', onStorage);
  }

  return {
    post(event) {
      channel?.postMessage(event);
      if (typeof localStorage !== 'undefined') {
        const envelope: StorageEnvelope = { event, sentAt: Date.now() };
        localStorage.setItem(STORAGE_KEY, JSON.stringify(envelope));
      }
    },
    subscribe(handler) {
      handlers.add(handler);
      return () => handlers.delete(handler);
    },
    destroy() {
      channel?.close();
      channel = null;
      if (typeof window !== 'undefined' && window.removeEventListener) {
        window.removeEventListener('storage', onStorage);
      }
      handlers.clear();
    }
  };
}
