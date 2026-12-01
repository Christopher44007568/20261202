/**
 * 纯函数状态引擎：所有修改都基于传入的最新状态做 CAS 校验，
 * 不直接读写 localStorage，因此可以在浏览器与测试环境中复用。
 */
import { createId } from './ids';
import { countAssignedInStratum } from './quota';
import type {
  AppState,
  ConflictRecord,
  Investigator,
  PendingReason,
  Sample,
  Stratum,
} from './types';

/** 锁超过该毫秒数且会话不活跃时视为过期锁 */
export const STALE_LOCK_MS = 60_000;

export interface OpResult<T = undefined> {
  ok: boolean;
  error?: 'not_found' | 'locked' | 'conflict' | 'quota' | 'invalid';
  message?: string;
  data?: T;
  state: AppState;
}

function clone(state: AppState): AppState {
  return structuredClone(state);
}

function isStale(sample: Sample, now: number): boolean {
  return (
    sample.lockedBy !== null &&
    sample.lockedAt !== null &&
    now - sample.lockedAt > STALE_LOCK_MS
  );
}

function touch(sample: Sample, now: number): Sample {
  return { ...sample, version: sample.version + 1, updatedAt: now };
}

function pushConflict(
  state: AppState,
  fields: Omit<ConflictRecord, 'id' | 'createdAt' | 'resolved'>,
  now: number,
): void {
  state.conflicts.unshift({
    ...fields,
    id: createId('conflict'),
    createdAt: now,
    resolved: false,
  });
  if (state.conflicts.length > 200) state.conflicts.length = 200;
}

export interface AssignOptions {
  sampleId: string;
  investigatorId: string;
  sessionId: string;
  /** 配额已满时是否强制分配（仍会记录超额） */
  force?: boolean;
}

/**
 * 分配 / 重排样本。
 * 冲突规则（基于最新状态，绝不静默覆盖）：
 * 1. 被其他会话锁定 -> 拒绝
 * 2. 样本已归属其他调查员 -> 记录冲突并拒绝，原分配保持不变
 * 3. 分层配额已满且未强制 -> 拒绝
 */
export function assignSample(prev: AppState, options: AssignOptions, now = Date.now()): OpResult {
  const state = clone(prev);
  const sample = state.samples.find((item) => item.id === options.sampleId);
  if (!sample) return { ok: false, error: 'not_found', message: '样本不存在', state: prev };

  if (sample.lockedBy && sample.lockedBy !== options.sessionId && !isStale(sample, now)) {
    return {
      ok: false,
      error: 'locked',
      message: '样本已被其他调查员锁定，无法分配',
      state: prev,
    };
  }

  if (sample.investigatorId && sample.investigatorId !== options.investigatorId) {
    const message = `样本 ${sample.code} 已分配给其他调查员，并行分配构成冲突，已阻止覆盖`;
    pushConflict(
      state,
      {
        sampleId: sample.id,
        sampleCode: sample.code,
        stratumId: sample.stratumId,
        existingInvestigatorId: sample.investigatorId,
        competingInvestigatorId: options.investigatorId,
        sessionId: options.sessionId,
        message,
      },
      now,
    );
    return { ok: false, error: 'conflict', message, state };
  }

  const alreadyCounted = sample.investigatorId !== null && sample.status !== 'pending';
  if (!alreadyCounted) {
    const assigned = countAssignedInStratum(state.samples, sample.stratumId);
    const stratum = state.strata.find((item) => item.id === sample.stratumId);
    if (stratum && assigned >= stratum.quota && !options.force) {
      return {
        ok: false,
        error: 'quota',
        message: `分层「${stratum.name}」配额 ${stratum.quota} 已满`,
        state: prev,
      };
    }
  }

  Object.assign(sample, touch(sample, now), {
    investigatorId: options.investigatorId,
    status: sample.lockedBy === options.sessionId ? 'locked' : 'assigned',
    pendingReason: null,
    conflictNote: null,
  });
  return { ok: true, state };
}

/** 取消分配，样本回到未分配 */
export function unassignSample(
  prev: AppState,
  sampleId: string,
  sessionId: string,
  now = Date.now(),
): OpResult {
  const state = clone(prev);
  const sample = state.samples.find((item) => item.id === sampleId);
  if (!sample) return { ok: false, error: 'not_found', message: '样本不存在', state: prev };
  if (sample.lockedBy && sample.lockedBy !== sessionId && !isStale(sample, now)) {
    return { ok: false, error: 'locked', message: '样本已被锁定', state: prev };
  }
  Object.assign(sample, touch(sample, now), {
    investigatorId: null,
    status: 'unassigned',
    pendingReason: null,
    conflictNote: null,
  });
  return { ok: true, state };
}

/** 锁定样本：锁定后只有持有锁的会话能修改，其他会话的分配会被拒绝 */
export function lockSample(
  prev: AppState,
  sampleId: string,
  sessionId: string,
  now = Date.now(),
): OpResult {
  const state = clone(prev);
  const sample = state.samples.find((item) => item.id === sampleId);
  if (!sample) return { ok: false, error: 'not_found', message: '样本不存在', state: prev };
  if (sample.lockedBy && sample.lockedBy !== sessionId && !isStale(sample, now)) {
    return { ok: false, error: 'locked', message: '样本已被其他会话锁定', state: prev };
  }
  Object.assign(sample, touch(sample, now), {
    lockedBy: sessionId,
    lockedAt: now,
    status: 'locked',
  });
  return { ok: true, state };
}

/** 解锁；过期锁允许任何会话强制释放 */
export function unlockSample(
  prev: AppState,
  sampleId: string,
  sessionId: string,
  now = Date.now(),
): OpResult {
  const state = clone(prev);
  const sample = state.samples.find((item) => item.id === sampleId);
  if (!sample) return { ok: false, error: 'not_found', message: '样本不存在', state: prev };
  if (sample.lockedBy && sample.lockedBy !== sessionId && !isStale(sample, now)) {
    return { ok: false, error: 'locked', message: '只能解除自己持有的锁', state: prev };
  }
  Object.assign(sample, touch(sample, now), {
    lockedBy: null,
    lockedAt: null,
    status: sample.investigatorId ? 'assigned' : 'unassigned',
  });
  return { ok: true, state };
}

/** 移入待决队列 */
export function sendToPending(
  prev: AppState,
  sampleId: string,
  reason: PendingReason,
  note: string | null,
  sessionId: string,
  now = Date.now(),
): OpResult {
  const state = clone(prev);
  const sample = state.samples.find((item) => item.id === sampleId);
  if (!sample) return { ok: false, error: 'not_found', message: '样本不存在', state: prev };
  if (sample.lockedBy && sample.lockedBy !== sessionId && !isStale(sample, now)) {
    return { ok: false, error: 'locked', message: '样本已被锁定', state: prev };
  }
  Object.assign(sample, touch(sample, now), {
    investigatorId: null,
    status: 'pending',
    pendingReason: reason,
    conflictNote: note,
    lockedBy: null,
    lockedAt: null,
  });
  return { ok: true, state };
}

/** 处理待决样本：分给指定调查员或退回未分配 */
export function resolvePending(
  prev: AppState,
  sampleId: string,
  investigatorId: string | null,
  _sessionId: string,
  now = Date.now(),
): OpResult {
  const state = clone(prev);
  const sample = state.samples.find((item) => item.id === sampleId);
  if (!sample) return { ok: false, error: 'not_found', message: '样本不存在', state: prev };
  if (sample.status !== 'pending') {
    return { ok: false, error: 'invalid', message: '该样本不在待决队列', state: prev };
  }
  if (!investigatorId) {
    Object.assign(sample, touch(sample, now), {
      status: 'unassigned',
      pendingReason: null,
      conflictNote: null,
    });
    return { ok: true, state };
  }
  const assigned = countAssignedInStratum(state.samples, sample.stratumId);
  const stratum = state.strata.find((item) => item.id === sample.stratumId);
  if (stratum && assigned >= stratum.quota) {
    return {
      ok: false,
      error: 'quota',
      message: `分层「${stratum.name}」配额已满，无法从待决队列分配`,
      state: prev,
    };
  }
  Object.assign(sample, touch(sample, now), {
    investigatorId,
    status: 'assigned',
    pendingReason: null,
    conflictNote: null,
  });
  return { ok: true, state };
}

export function markConflictResolved(prev: AppState, conflictId: string): AppState {
  const state = clone(prev);
  const conflict = state.conflicts.find((item) => item.id === conflictId);
  if (conflict) conflict.resolved = true;
  return state;
}

/** 基础数据维护：调查员 / 分层 / 样本 */
export function addInvestigator(prev: AppState, name: string, now = Date.now()): OpResult<Investigator> {
  const trimmed = name.trim();
  if (!trimmed) return { ok: false, error: 'invalid', message: '姓名不能为空', state: prev };
  const state = clone(prev);
  if (state.investigators.some((item) => item.name === trimmed)) {
    return { ok: false, error: 'invalid', message: '调查员姓名重复', state: prev };
  }
  const investigator: Investigator = { id: createId('inv'), name: trimmed, active: true };
  state.investigators.push(investigator);
  void now;
  return { ok: true, data: investigator, state };
}

export function addStratum(prev: AppState, name: string, quota: number): OpResult<Stratum> {
  const trimmed = name.trim();
  if (!trimmed) return { ok: false, error: 'invalid', message: '分层名称不能为空', state: prev };
  if (!Number.isInteger(quota) || quota < 0) {
    return { ok: false, error: 'invalid', message: '配额必须是非负整数', state: prev };
  }
  const state = clone(prev);
  if (state.strata.some((item) => item.name === trimmed)) {
    return { ok: false, error: 'invalid', message: '分层名称重复', state: prev };
  }
  const stratum: Stratum = { id: createId('stratum'), name: trimmed, quota };
  state.strata.push(stratum);
  return { ok: true, data: stratum, state };
}

export interface NewSampleInput {
  code: string;
  stratumId: string;
}

/** 批量新增样本，自动跳过重复业务编号，返回实际新增数量 */
export function addSamples(
  prev: AppState,
  inputs: NewSampleInput[],
  now = Date.now(),
): OpResult<{ added: number; skipped: string[] }> {
  const state = clone(prev);
  const existing = new Set(state.samples.map((sample) => sample.code));
  const skipped: string[] = [];
  let added = 0;
  const batch = new Set<string>();
  for (const input of inputs) {
    const code = input.code.trim();
    if (!code || existing.has(code) || batch.has(code)) {
      if (code) skipped.push(code);
      continue;
    }
    if (!state.strata.some((stratum) => stratum.id === input.stratumId)) {
      skipped.push(code);
      continue;
    }
    batch.add(code);
    const sample: Sample = {
      id: createId('sample'),
      code,
      stratumId: input.stratumId,
      investigatorId: null,
      status: 'unassigned',
      version: 1,
      lockedBy: null,
      lockedAt: null,
      pendingReason: null,
      conflictNote: null,
      updatedAt: now,
    };
    state.samples.push(sample);
    added += 1;
  }
  return { ok: true, data: { added, skipped }, state };
}
