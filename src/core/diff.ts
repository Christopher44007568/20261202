import type {
  AttachmentRecord,
  FieldChange,
  FilterState,
  ItemChange,
  PendingOperation,
  Snapshot,
  SnapshotDiff,
  WorkItem,
} from '../types';
import { SnapshotError } from './ports';

const FIELD_LABELS: Record<string, string> = {
  title: '标题',
  author: '作者',
  status: '状态',
  priority: '优先级',
  tags: '标签',
  notes: '备注',
  attachmentIds: '附件',
  updatedAt: '更新时间',
  text: '搜索文本',
  statuses: '状态筛选',
  priorities: '优先级筛选',
  tags_f: '标签筛选',
  sortBy: '排序字段',
  sortDir: '排序方向',
};

function label(field: string): string {
  return FIELD_LABELS[field] ?? field;
}

function describe(value: unknown): unknown {
  if (Array.isArray(value)) return value.length ? value : '（空）';
  if (value === '' || value === null || value === undefined) return '（空）';
  return value;
}

function diffFields(before: WorkItem, after: WorkItem): FieldChange[] {
  const changes: FieldChange[] = [];
  const keys: (keyof WorkItem)[] = [
    'title',
    'author',
    'status',
    'priority',
    'tags',
    'notes',
    'attachmentIds',
    'updatedAt',
  ];
  for (const field of keys) {
    const left = before[field];
    const right = after[field];
    if (JSON.stringify(left) !== JSON.stringify(right)) {
      changes.push({
        field,
        label: label(field),
        before: describe(left),
        after: describe(right),
      });
    }
  }
  return changes;
}

function diffFilters(before: FilterState, after: FilterState): FieldChange[] {
  const changes: FieldChange[] = [];
  const keys: (keyof FilterState)[] = [
    'text',
    'statuses',
    'priorities',
    'tags',
    'sortBy',
    'sortDir',
  ];
  for (const field of keys) {
    const left = before[field];
    const right = after[field];
    if (JSON.stringify(left) !== JSON.stringify(right)) {
      changes.push({
        field: field === 'tags' ? 'tags_f' : field,
        label: label(field),
        before: describe(left),
        after: describe(right),
      });
    }
  }
  return changes;
}

function diffById<T extends { id: string }>(
  before: T[],
  after: T[],
): { added: T[]; removed: T[]; beforeMap: Map<string, T>; afterMap: Map<string, T> } {
  const beforeMap = new Map(before.map((item) => [item.id, item]));
  const afterMap = new Map(after.map((item) => [item.id, item]));
  const added = after.filter((item) => !beforeMap.has(item.id));
  const removed = before.filter((item) => !afterMap.has(item.id));
  return { added, removed, beforeMap, afterMap };
}

export function compareSnapshots(a: Snapshot, b: Snapshot): SnapshotDiff {
  if (a.id === b.id) {
    throw new SnapshotError('请选择两个不同的快照进行比较', 'same-snapshot');
  }

  const itemResult = diffById(a.items, b.items);
  const itemsChanged: ItemChange[] = [];
  for (const [id, beforeItem] of itemResult.beforeMap) {
    const afterItem = itemResult.afterMap.get(id);
    if (!afterItem) continue;
    const fields = diffFields(beforeItem, afterItem);
    if (fields.length > 0) {
      itemsChanged.push({ itemId: id, title: afterItem.title, fields });
    }
  }

  const pendingResult = diffById(a.pendingOps, b.pendingOps);
  const attachmentResult = diffById(a.attachments, b.attachments);
  const filterChanges = diffFilters(a.filters, b.filters);

  return {
    a: a,
    b: b,
    itemsAdded: itemResult.added,
    itemsRemoved: itemResult.removed,
    itemsChanged,
    filtersChanged: filterChanges.length > 0,
    filterChanges,
    pendingAdded: pendingResult.added as PendingOperation[],
    pendingRemoved: pendingResult.removed as PendingOperation[],
    attachmentsAdded: attachmentResult.added as AttachmentRecord[],
    attachmentsRemoved: attachmentResult.removed as AttachmentRecord[],
  };
}
