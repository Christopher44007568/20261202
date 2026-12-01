import { sameValue, type FieldValue } from './model.js';

export type VersionVector = Record<string, number>;

export interface FieldState {
  value: FieldValue;
  vv: VersionVector;
  updatedAt: number;
}

export interface FieldConflict {
  field: string;
  local: FieldState;
  remote: FieldState;
}

export type Ordering = 'lt' | 'gt' | 'eq' | 'concurrent';

export function compareVV(a: VersionVector, b: VersionVector): Ordering {
  let aGreater = false;
  let bGreater = false;
  for (const k of new Set([...Object.keys(a), ...Object.keys(b)])) {
    const av = a[k] ?? 0;
    const bv = b[k] ?? 0;
    if (av > bv) aGreater = true;
    else if (bv > av) bGreater = true;
  }
  if (aGreater && bGreater) return 'concurrent';
  if (aGreater) return 'gt';
  if (bGreater) return 'lt';
  return 'eq';
}

export function mergeVV(a: VersionVector, b: VersionVector): VersionVector {
  const out: VersionVector = { ...a };
  for (const [k, v] of Object.entries(b)) out[k] = Math.max(out[k] ?? 0, v);
  return out;
}

/** 本地写入：递增本标签页在版本向量中的序号 */
export function stampLocal(prev: FieldState | undefined, value: FieldValue, tabId: string): FieldState {
  const vv = { ...(prev?.vv ?? {}) };
  vv[tabId] = (vv[tabId] ?? 0) + 1;
  return { value, vv, updatedAt: Date.now() };
}

export type MergeResult =
  | { kind: 'keep-local' }
  | { kind: 'take-remote'; state: FieldState }
  | { kind: 'merged'; state: FieldState }
  | { kind: 'conflict'; conflict: FieldConflict };

/**
 * 字段级合并：不同字段天然互不干扰；同字段并发且值不同则保留双方值。
 */
export function mergeField(
  field: string,
  local: FieldState | undefined,
  remote: FieldState,
): MergeResult {
  if (!local) return { kind: 'take-remote', state: remote };
  const ord = compareVV(local.vv, remote.vv);
  if (ord === 'lt') return { kind: 'take-remote', state: remote };
  if (ord === 'gt' || ord === 'eq') return { kind: 'keep-local' };
  if (sameValue(local.value, remote.value)) {
    return {
      kind: 'merged',
      state: {
        value: local.value,
        vv: mergeVV(local.vv, remote.vv),
        updatedAt: Math.max(local.updatedAt, remote.updatedAt),
      },
    };
  }
  return { kind: 'conflict', conflict: { field, local, remote } };
}

/** 冲突解决：新值的版本向量覆盖冲突双方，广播后双方都会接受 */
export function resolveConflict(
  conflict: FieldConflict,
  chosen: FieldValue,
  tabId: string,
): FieldState {
  const vv = mergeVV(conflict.local.vv, conflict.remote.vv);
  vv[tabId] = (vv[tabId] ?? 0) + 1;
  return { value: chosen, vv, updatedAt: Date.now() };
}
