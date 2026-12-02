import { describe, expect, it } from 'vitest';
import { DEFAULT_FILTERS } from '../src/core/filters';
import {
  createSnapshot,
  restoreSnapshot,
} from '../src/core/snapshot-service';
import { SnapshotError } from '../src/core/ports';
import type { LiveState } from '../src/types';
import { MemoryBlobStore, MemorySnapshotStore } from './in-memory-ports';

function baseState(): LiveState {
  return {
    items: [
      {
        id: 'i1',
        title: '审阅项 A',
        author: '张三',
        status: 'pending',
        priority: 'high',
        tags: ['安全'],
        notes: '',
        attachmentIds: ['att-1'],
        updatedAt: '2026-12-01T00:00:00.000Z',
      },
    ],
    filters: { ...DEFAULT_FILTERS },
    pendingOps: [],
    attachments: [
      {
        id: 'att-1',
        name: 'a.txt',
        mime: 'text/plain',
        size: 10,
        hash: 'att-1',
        createdAt: '2026-12-01T00:00:00.000Z',
      },
    ],
  };
}

describe('createSnapshot', () => {
  it('深拷贝工作区，后续修改不影响快照', async () => {
    const store = new MemorySnapshotStore();
    const state = baseState();
    const snapshot = await createSnapshot(store, state, { name: 's1' });
    state.items[0].title = '被改动';
    state.items.push({ ...state.items[0], id: 'i2' });

    const stored = await store.get(snapshot.id);
    expect(stored?.items).toHaveLength(1);
    expect(stored?.items[0].title).toBe('审阅项 A');
  });

  it('拒绝空名称和重复名称', async () => {
    const store = new MemorySnapshotStore();
    const state = baseState();
    await createSnapshot(store, state, { name: '同名' });
    await expect(
      createSnapshot(store, state, { name: '  ' }),
    ).rejects.toMatchObject({ code: 'invalid-input' });
    await expect(
      createSnapshot(store, state, { name: '同名' }),
    ).rejects.toBeInstanceOf(SnapshotError);
  });
});

describe('restoreSnapshot', () => {
  it('恢复后独立于快照对象，且不删除后续快照', async () => {
    const snapshotStore = new MemorySnapshotStore();
    const blobStore = new MemoryBlobStore();
    const state = baseState();
    const first = await createSnapshot(snapshotStore, state, { name: 'first' });

    state.items[0].title = '新工作区内容';
    await new Promise((resolve) => setTimeout(resolve, 5));
    const second = await createSnapshot(snapshotStore, state, { name: 'second' });

    const result = await restoreSnapshot(snapshotStore, blobStore, first.id);
    expect(result.state.items[0].title).toBe('审阅项 A');
    expect(result.report.laterSnapshotsPreserved).toBe(1);

    const remaining = await snapshotStore.list();
    expect(remaining.map((s) => s.id).sort()).toEqual([first.id, second.id].sort());

    result.state.items[0].title = '再次改动';
    const untouched = await snapshotStore.get(first.id);
    expect(untouched?.items[0].title).toBe('审阅项 A');
  });

  it('单独提示 blob 缺失和元数据缺失的失效附件引用', async () => {
    const snapshotStore = new MemorySnapshotStore();
    const blobStore = new MemoryBlobStore();
    const state = baseState();
    state.items[0].attachmentIds = ['att-1', 'att-ghost'];
    const snapshot = await createSnapshot(snapshotStore, state, { name: 's' });

    const report1 = (await restoreSnapshot(snapshotStore, blobStore, snapshot.id))
      .report;
    expect(report1.invalidAttachments).toHaveLength(2);
    expect(report1.invalidAttachments.map((item) => item.reason).sort()).toEqual([
      'blob-missing',
      'record-missing',
    ]);

    const blob = new Blob(['x'], { type: 'text/plain' });
    await blobStore.put('att-1', blob);
    const report2 = (await restoreSnapshot(snapshotStore, blobStore, snapshot.id))
      .report;
    expect(report2.invalidAttachments).toHaveLength(1);
    expect(report2.invalidAttachments[0].attachmentId).toBe('att-ghost');
    expect(report2.invalidAttachments[0].referencedBy).toContain('审阅项 A');
  });

  it('恢复不存在的快照时抛出 not-found', async () => {
    await expect(
      restoreSnapshot(new MemorySnapshotStore(), new MemoryBlobStore(), 'nope'),
    ).rejects.toMatchObject({ code: 'not-found' });
  });
});
