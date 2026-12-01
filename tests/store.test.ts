// @vitest-environment happy-dom

import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { ExecutionStore, TAB_ID_KEY } from '../src/store';

class MemoryBroadcastChannel extends EventTarget {
  static channels = new Set<MemoryBroadcastChannel>();
  readonly name: string;

  constructor(name: string) {
    super();
    this.name = name;
    MemoryBroadcastChannel.channels.add(this);
  }

  postMessage(data: unknown): void {
    for (const channel of MemoryBroadcastChannel.channels) {
      if (channel !== this && channel.name === this.name) {
        queueMicrotask(() => {
          channel.dispatchEvent(new MessageEvent('message', { data }));
        });
      }
    }
  }

  close(): void {
    MemoryBroadcastChannel.channels.delete(this);
  }
}

function createTab(tabId: string): ExecutionStore {
  sessionStorage.setItem(TAB_ID_KEY, tabId);
  return new ExecutionStore();
}

async function waitUntil(predicate: () => boolean): Promise<void> {
  for (let attempt = 0; attempt < 50; attempt += 1) {
    if (predicate()) return;
    await new Promise((resolve) => setTimeout(resolve, 10));
  }
  throw new Error('Timed out waiting for cross-tab state');
}

beforeEach(() => {
  localStorage.clear();
  sessionStorage.clear();
  MemoryBroadcastChannel.channels.clear();
  Object.defineProperty(window, 'BroadcastChannel', {
    value: MemoryBroadcastChannel,
    configurable: true,
  });
});

afterEach(() => {
  for (const channel of MemoryBroadcastChannel.channels) channel.close();
});

describe('two-tab execution store', () => {
  it('reflects a completed step immediately and preserves the other tab draft', async () => {
    const tabA = createTab('tab-aaaa');
    const tabB = createTab('tab-bbbb');

    tabB.setDraft('baseline', '标签页 B 尚未保存的本地备注');
    await tabA.actionStep('baseline', 'complete');

    await waitUntil(
      () => tabB.getState().steps.baseline.status === 'completed',
    );
    expect(tabB.getState().steps.baseline.status).toBe('completed');
    expect(tabB.getDraft('baseline')?.text).toBe(
      '标签页 B 尚未保存的本地备注',
    );
  });

  it('enters a persistent conflict when two tabs save the same stale note', async () => {
    const tabA = createTab('tab-aaaa');
    const tabB = createTab('tab-bbbb');

    tabA.setDraft('prepare', '标签页 A 的备注版本');
    tabB.setDraft('prepare', '标签页 B 的备注版本');

    const saved = await tabA.saveDraft('prepare');
    expect(saved.outcome).toBe('saved');

    await waitUntil(() => tabB.getState().conflicts.length === 1);
    const conflict = tabB.getState().conflicts[0];
    expect(conflict.stepId).toBe('prepare');
    expect(conflict.draft.text).toBe('标签页 B 的备注版本');
    expect(conflict.saved.text).toBe('标签页 A 的备注版本');
    expect(tabB.getDraft('prepare')?.text).toBe('标签页 B 的备注版本');
    expect(tabB.getState().notes.prepare.text).toBe('标签页 A 的备注版本');

    const staleSave = await tabB.saveDraft('prepare');
    expect(staleSave.outcome).toBe('conflict');
    expect(tabB.getState().notes.prepare.text).toBe('标签页 A 的备注版本');

    const refreshedTab = createTab('tab-cccc');
    expect(refreshedTab.getState().conflicts).toHaveLength(1);
    expect(refreshedTab.getState().conflicts[0].status).toBe('unresolved');

    const resolution = await refreshedTab.resolveNoteConflict(
      refreshedTab.getState().conflicts[0].id,
      'draft',
    );
    expect(resolution.ok).toBe(true);
    await waitUntil(() => tabB.getState().conflicts.length === 0);
    expect(tabB.getState().notes.prepare.text).toBe('标签页 B 的备注版本');
  });
});
