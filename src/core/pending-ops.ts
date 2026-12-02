import type {
  LiveState,
  PendingOperation,
  PendingOpType,
  ReviewStatus,
} from '../types';
import { nowIso, randomId } from './ids';

const STATUS_LABEL: Record<ReviewStatus, string> = {
  pending: '待审阅',
  'in-review': '审阅中',
  approved: '已通过',
  rejected: '已拒绝',
  'changes-requested': '需修改',
};

export function operationSummary(op: PendingOperation): string {
  switch (op.type) {
    case 'approve':
      return `通过「${op.targetTitle}」`;
    case 'reject':
      return `拒绝「${op.targetTitle}」`;
    case 'request-changes':
      return `要求「${op.targetTitle}」修改`;
    case 'set-status':
      return `将「${op.targetTitle}」状态改为 ${
        STATUS_LABEL[(op.payload?.status as ReviewStatus) ?? 'pending']
      }`;
    case 'add-tag':
      return `为「${op.targetTitle}」添加标签 ${op.payload?.tag ?? ''}`;
    case 'remove-tag':
      return `移除「${op.targetTitle}」标签 ${op.payload?.tag ?? ''}`;
    case 'delete-item':
      return `删除「${op.targetTitle}」`;
  }
}

export function enqueueOperation(
  state: LiveState,
  type: PendingOpType,
  targetItemId: string,
  payload?: Record<string, string>,
): PendingOperation {
  const item = state.items.find((candidate) => candidate.id === targetItemId);
  if (!item) {
    throw new Error(`未找到工作项：${targetItemId}`);
  }
  const op: PendingOperation = {
    id: randomId(),
    type,
    targetItemId,
    targetTitle: item.title,
    payload,
    note: '',
    createdAt: nowIso(),
  };
  op.note = operationSummary(op);
  state.pendingOps.push(op);
  return op;
}

export function cancelOperation(state: LiveState, opId: string): boolean {
  const before = state.pendingOps.length;
  state.pendingOps = state.pendingOps.filter((op) => op.id !== opId);
  return state.pendingOps.length < before;
}

function applyOne(state: LiveState, op: PendingOperation): boolean {
  const item = state.items.find((candidate) => candidate.id === op.targetItemId);
  if (!item) return false;
  switch (op.type) {
    case 'approve':
      item.status = 'approved';
      break;
    case 'reject':
      item.status = 'rejected';
      break;
    case 'request-changes':
      item.status = 'changes-requested';
      break;
    case 'set-status':
      if (op.payload?.status) item.status = op.payload.status as ReviewStatus;
      break;
    case 'add-tag':
      if (op.payload?.tag && !item.tags.includes(op.payload.tag)) {
        item.tags.push(op.payload.tag);
      }
      break;
    case 'remove-tag':
      if (op.payload?.tag) {
        item.tags = item.tags.filter((tag) => tag !== op.payload!.tag);
      }
      break;
    case 'delete-item':
      state.items = state.items.filter((candidate) => candidate.id !== op.targetItemId);
      return true;
  }
  item.updatedAt = nowIso();
  return true;
}

export interface ApplyResult {
  applied: number;
  skipped: number;
  deleted: number;
}

export function applyPendingOperations(state: LiveState): ApplyResult {
  let applied = 0;
  let skipped = 0;
  let deleted = 0;
  for (const op of [...state.pendingOps]) {
    const ok = applyOne(state, op);
    if (!ok) {
      skipped += 1;
    } else {
      applied += 1;
      if (op.type === 'delete-item') deleted += 1;
    }
  }
  state.pendingOps = [];
  return { applied, skipped, deleted };
}
