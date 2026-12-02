import { describe, expect, it } from 'vitest';
import { compareSnapshots } from '../src/core/diff';
import { SnapshotError } from '../src/core/ports';
import { DEFAULT_FILTERS } from '../src/core/filters';
import type { LiveState, Snapshot } from '../src/types';

function snapshotOf(name: string, state: LiveState, at: string): Snapshot {
  return {
    id: `snap-${name}`,
    name,
    description: '',
    createdAt: at,
    baseSnapshotId: null,
    itemCount: state.items.length,
    pendingOpCount: state.pendingOps.length,
    attachmentCount: state.attachments.length,
    ...structuredClone(state),
  };
}

function stateWith(title: string): LiveState {
  return {
    items: [
      {
        id: 'i1',
        title,
        author: '张三',
        status: 'pending',
        priority: 'medium',
        tags: [],
        notes: '',
        attachmentIds: [],
        updatedAt: '2026-12-01T00:00:00.000Z',
      },
    ],
    filters: { ...DEFAULT_FILTERS },
    pendingOps: [],
    attachments: [],
  };
}

describe('compareSnapshots', () => {
  it('识别新增、删除与字段变更', () => {
    const a = snapshotOf('a', stateWith('旧标题'), '2026-12-01T00:00:00.000Z');
    const bState = stateWith('新标题');
    bState.items.push({
      ...bState.items[0],
      id: 'i2',
      title: '新增项',
    });
    const b = snapshotOf('b', bState, '2026-12-02T00:00:00.000Z');

    const diff = compareSnapshots(a, b);
    expect(diff.itemsAdded.map((item) => item.id)).toEqual(['i2']);
    expect(diff.itemsChanged).toHaveLength(1);
    expect(diff.itemsChanged[0].fields[0]).toMatchObject({
      field: 'title',
      before: '旧标题',
      after: '新标题',
    });
    expect(diff.itemsRemoved).toHaveLength(0);
  });

  it('识别筛选条件与待办操作变化', () => {
    const aState = stateWith('标题');
    const bState = stateWith('标题');
    bState.filters = { ...DEFAULT_FILTERS, text: '安全', sortDir: 'asc' };
    bState.pendingOps = [
      {
        id: 'op1',
        type: 'approve',
        targetItemId: 'i1',
        targetTitle: '标题',
        note: '通过「标题」',
        createdAt: '2026-12-02T00:00:00.000Z',
      },
    ];
    const a = snapshotOf('a', aState, '2026-12-01T00:00:00.000Z');
    const b = snapshotOf('b', bState, '2026-12-02T00:00:00.000Z');

    const diff = compareSnapshots(a, b);
    expect(diff.filtersChanged).toBe(true);
    expect(diff.filterChanges.map((change) => change.field).sort()).toEqual(
      ['sortDir', 'text'].sort(),
    );
    expect(diff.pendingAdded).toHaveLength(1);
  });

  it('拒绝与自身比较', () => {
    const snapshot = snapshotOf('a', stateWith('x'), '2026-12-01T00:00:00.000Z');
    expect(() => compareSnapshots(snapshot, snapshot)).toThrow(SnapshotError);
  });
});
