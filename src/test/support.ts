import type { WorkbenchEvent } from '../lib/core/types';
import type { EventBus } from '../lib/state/bus';
import type { StateStorage } from '../lib/state/storage';
import { createMemoryStorage } from '../lib/state/storage';

export class InMemoryBus implements EventBus {
  private static peers = new Set<InMemoryBus>();
  private handlers = new Set<(event: WorkbenchEvent) => void>();

  constructor() {
    InMemoryBus.peers.add(this);
  }

  post(event: WorkbenchEvent): void {
    for (const peer of InMemoryBus.peers) {
      if (peer !== this) {
        peer.deliver(event);
      }
    }
  }

  subscribe(handler: (event: WorkbenchEvent) => void): () => void {
    this.handlers.add(handler);
    return () => this.handlers.delete(handler);
  }

  destroy(): void {
    InMemoryBus.peers.delete(this);
    this.handlers.clear();
  }

  private deliver(event: WorkbenchEvent): void {
    this.handlers.forEach((handler) => handler(event));
  }

  static reset(): void {
    InMemoryBus.peers.clear();
  }
}

export function createSharedStorage(): StateStorage {
  return createMemoryStorage();
}
