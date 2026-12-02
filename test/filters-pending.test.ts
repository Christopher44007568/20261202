import { describe, expect, it } from 'vitest';
import { DEFAULT_FILTERS, collectTags, filterItems } from '../src/core/filters';
import {
  applyPendingOperations,
  enqueueOperation,
  operationSummary,
} from '../src/core/pending-ops';
import type { LiveState, WorkItem } from '../src/types';

function item(overrides: Partial<WorkItem>): WorkItem {
  return {
    id: overrides.id ?? 'i',
    title: overrides.title ?? '标题',
    author: '作者',
    status: 'pending',
    priority: 'medium',
    tags: [],
    notes: '',
    attachmentIds: [],
    updatedAt: '2026-12-01T00:00:00.000Z',
    ...overrides,
  };
}

function state(items: WorkItem[]): LiveState {
  return {
    items,
    filters: { ...DEFAULT_FILTERS },
    pendingOps: [],
    attachments: [],
  };
}

describe('filterItems', () => {
  it('按文本、状态、优先级和标签筛选并排序', () => {
    const items = [
      item({ id: '1', title: '安全审计', status: 'pending', priority: 'low', tags: ['安全'] }),
      item({ id: '2', title: '升级方案', status: 'approved', priority: 'high', tags: ['升级'] }),
      item({ id: '3', title: '数据核对', status: 'approved', priority: 'medium', tags: ['数据'] }),
    ];

    expect(
      filterItems(items, { ...DEFAULT_FILTERS, statuses: ['approved'] }).map((i) => i.id),
    ).toEqual(['2', '3']);

    const textResult = filterItems(items, { ...DEFAULT_FILTERS, text: '安全' });
    expect(textResult.map((i) => i.id)).toEqual(['1']);

    const tagResult = filterItems(items, { ...DEFAULT_FILTERS, tags: ['升级', '数据'] });
    expect(tagResult).toHaveLength(2);

    const sorted = filterItems(items, {
      ...DEFAULT_FILTERS,
      priorities: ['high'],
      sortBy: 'priority',
    });
    expect(sorted[0].id).toBe('2');
  });

  it('收集去重标签', () => {
    expect(
      collectTags([
        item({ tags: ['安全', '审计'] }),
        item({ tags: ['安全'] }),
      ]),
    ).toEqual(['安全', '审计']);
  });
});

describe('pending operations', () => {
  it('入队、汇总并一次性应用操作', () => {
    const live = state([item({ id: 'i1', title: '报告' })]);
    const op = enqueueOperation(live, 'approve', 'i1');
    expect(operationSummary(op)).toContain('通过');
    expect(live.pendingOps).toHaveLength(1);

    const result = applyPendingOperations(live);
    expect(result.applied).toBe(1);
    expect(live.pendingOps).toHaveLength(0);
    expect(live.items[0].status).toBe('approved');
  });

  it('删除操作在应用时移除工作项，失效目标计入跳过', () => {
    const live = state([
      item({ id: 'i1', title: '甲' }),
      item({ id: 'i2', title: '乙' }),
    ]);
    enqueueOperation(live, 'delete-item', 'i1');
    enqueueOperation(live, 'reject', 'i2');
    live.pendingOps.push({
      id: 'ghost',
      type: 'approve',
      targetItemId: 'missing',
      targetTitle: '消失项',
      note: '',
      createdAt: '2026-12-01T00:00:00.000Z',
    });

    const result = applyPendingOperations(live);
    expect(result).toMatchObject({ applied: 2, skipped: 1, deleted: 1 });
    expect(live.items.map((i) => i.id)).toEqual(['i2']);
    expect(live.items[0].status).toBe('rejected');
  });
});
