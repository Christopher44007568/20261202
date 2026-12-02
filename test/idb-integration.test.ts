import 'fake-indexeddb/auto';
import { afterEach, describe, expect, it } from 'vitest';
import {
  IdbBlobStore,
  IdbSnapshotStore,
  IdbStateStore,
} from '../src/storage/adapters';
import { createSnapshot, restoreSnapshot } from '../src/core/snapshot-service';
import { DEFAULT_FILTERS } from '../src/core/filters';
import { resetDatabaseForTests } from '../src/storage/idb';
import type { LiveState } from '../src/types';

function state(): LiveState {
  return {
    items: [
      {
        id: 'i1',
        title: '集成测试项',
        author: '测试',
        status: 'pending',
        priority: 'medium',
        tags: [],
        notes: '',
        attachmentIds: ['blob-1'],
        updatedAt: '2026-12-01T00:00:00.000Z',
      },
    ],
    filters: { ...DEFAULT_FILTERS, text: '集成' },
    pendingOps: [],
    attachments: [
      {
        id: 'blob-1',
        name: 'proof.txt',
        mime: 'text/plain',
        size: 4,
        hash: 'blob-1',
        createdAt: '2026-12-01T00:00:00.000Z',
      },
    ],
  };
}

afterEach(() => {
  resetDatabaseForTests();
});

describe('IndexedDB 集成', () => {
  it('快照落盘后可从新的 store 实例读回', async () => {
    const writeStore = new IdbSnapshotStore();
    const live = state();
    const snapshot = await createSnapshot(writeStore, live, { name: '持久化快照' });

    const readStore = new IdbSnapshotStore();
    const loaded = await readStore.list();
    expect(loaded).toHaveLength(1);
    expect(loaded[0].id).toBe(snapshot.id);
    expect(loaded[0].filters.text).toBe('集成');
  });

  it('blob 被删除后恢复时单独报告失效引用，且后续快照保留', async () => {
    const snapshotStore = new IdbSnapshotStore();
    const blobStore = new IdbBlobStore();
    const stateStore = new IdbStateStore();

    const live = state();
    const blob = new Blob(['data'], { type: 'text/plain' });
    await blobStore.put('blob-1', blob);

    const first = await createSnapshot(snapshotStore, live, { name: '第一个' });
    live.items[0].title = '改动后的标题';
    await new Promise((resolve) => setTimeout(resolve, 5));
    const second = await createSnapshot(snapshotStore, live, { name: '第二个' });

    await blobStore.delete('blob-1');
    await stateStore.put(live);

    const { state: restored, report } = await restoreSnapshot(
      snapshotStore,
      blobStore,
      first.id,
    );
    await stateStore.put(restored);

    expect(restored.items[0].title).toBe('集成测试项');
    expect(restored.filters.text).toBe('集成');
    expect(report.laterSnapshotsPreserved).toBe(1);
    expect(report.invalidAttachments).toEqual([
      expect.objectContaining({
        attachmentId: 'blob-1',
        reason: 'blob-missing',
      }),
    ]);

    const remaining = await new IdbSnapshotStore().list();
    const remainingIds = remaining.map((s) => s.id);
    expect(remainingIds).toContain(first.id);
    expect(remainingIds).toContain(second.id);

    const persisted = await stateStore.get();
    expect(persisted?.items[0].title).toBe('集成测试项');
  });
});
