import type {
  ConflictResolution,
  ExecutionEvent,
  ExecutionEventKind,
  NoteConflict,
  NoteRecord,
  ProtocolMeta,
  ResolutionResult,
  SaveNoteResult,
  SharedState,
  StepActionKind,
  StepActionResult,
  StepDefinition,
  StepExecution,
  StepStatus,
} from './types';

const MINUTE = 60_000;

export const PROTOCOL_STEPS: StepDefinition[] = [
  {
    id: 'prepare',
    index: 1,
    code: 'P-01',
    title: '准备样品与标签',
    description: '核对培养皿编号、批次与样品状态，按随机化表完成分组。',
    plannedMinutes: 5,
    completionCriteria: '全部样品编号可追溯，分组表已双人核对。',
  },
  {
    id: 'setup',
    index: 2,
    code: 'P-02',
    title: '设置光照参数',
    description: '预热光源，确认光强、温湿度与计时器参数达到实验方案要求。',
    plannedMinutes: 8,
    completionCriteria: '三项环境参数连续稳定 5 分钟。',
  },
  {
    id: 'baseline',
    index: 3,
    code: 'P-03',
    title: '采集基线数据',
    description: '在施加处理前记录各组叶温、气孔导度与初始荧光值。',
    plannedMinutes: 12,
    completionCriteria: '每组至少 3 个有效读数，异常值已标记。',
  },
  {
    id: 'treatment',
    index: 4,
    code: 'P-04',
    title: '施加处理并记录环境',
    description: '按分组施加处理，记录开始时刻及处理期间的环境波动。',
    plannedMinutes: 10,
    completionCriteria: '处理记录完整，环境偏离均已附说明。',
  },
  {
    id: 'observe',
    index: 5,
    code: 'P-05',
    title: '观察响应与收尾',
    description: '完成终点读数，关闭光源并整理样品、耗材与原始记录。',
    plannedMinutes: 15,
    completionCriteria: '终点数据已导出，台面与设备恢复待用状态。',
  },
];

export function createId(prefix: string): string {
  const suffix =
    globalThis.crypto?.randomUUID?.().slice(0, 8) ??
    Math.random().toString(36).slice(2, 10);
  return `${prefix}-${suffix}`;
}

function isoAt(now: Date): string {
  return now.toISOString();
}

function earlier(now: Date, minutes: number): string {
  return new Date(now.getTime() - minutes * MINUTE).toISOString();
}

function seedEvent(
  stepId: string,
  kind: ExecutionEventKind,
  at: string,
  note?: string,
): ExecutionEvent {
  return {
    id: createId('evt'),
    stepId,
    kind,
    at,
    actor: '实验台初始化',
    ...(note ? { note } : {}),
  };
}

function seedStep(
  status: StepStatus,
  events: ExecutionEvent[],
): StepExecution {
  return { status, events };
}

function seedNote(
  stepId: string,
  text: string,
  updatedAt: string,
): NoteRecord {
  return {
    stepId,
    text,
    revision: 1,
    updatedAt,
    updatedBy: '实验台初始化',
  };
}

export function createSeedState(now = new Date()): SharedState {
  const protocol: ProtocolMeta = {
    id: 'protocol-light-response-03',
    code: 'RUN-20261202-03',
    title: '植物光照响应观察',
    objective: '验证 450 µmol·m⁻²·s⁻¹ 持续光照对叶温与气孔导度的影响。',
    owner: '林岚 / 植物生理组',
    location: 'B2 人工气候室 · 台位 04',
    startedAt: earlier(now, 35),
    plannedMinutes: PROTOCOL_STEPS.reduce(
      (total, step) => total + step.plannedMinutes,
      0,
    ),
  };

  return {
    schemaVersion: 1,
    revision: 1,
    updatedAt: isoAt(now),
    protocol,
    steps: {
      prepare: seedStep('completed', [
        seedEvent('prepare', 'started', earlier(now, 35)),
        seedEvent('prepare', 'completed', earlier(now, 30)),
      ]),
      setup: seedStep('completed', [
        seedEvent('setup', 'started', earlier(now, 30)),
        seedEvent(
          'setup',
          'deviation',
          earlier(now, 24),
          '原定光源预热不足，改用备用光源并延长 2 分钟稳定时间。',
        ),
        seedEvent('setup', 'completed', earlier(now, 20)),
      ]),
      baseline: seedStep('paused', [
        seedEvent('baseline', 'started', earlier(now, 18)),
        seedEvent('baseline', 'paused', earlier(now, 9)),
        seedEvent(
          'baseline',
          'deviation',
          earlier(now, 9),
          '分光仪读数漂移，暂停并等待设备重新预热。',
        ),
      ]),
      treatment: seedStep('pending', []),
      observe: seedStep('pending', []),
    },
    notes: {
      prepare: seedNote(
        'prepare',
        '培养皿 01–03 号标签清晰，分组表已双人核对。',
        earlier(now, 32),
      ),
      setup: seedNote(
        'setup',
        '光强 450 µmol·m⁻²·s⁻¹，温度 22.6°C，湿度 61%。',
        earlier(now, 20),
      ),
      baseline: seedNote(
        'baseline',
        '已采集 2/3 组，暂停等待分光仪恢复稳定。',
        earlier(now, 9),
      ),
      treatment: seedNote(
        'treatment',
        '待基线恢复后开始处理。',
        earlier(now, 35),
      ),
      observe: seedNote(
        'observe',
        '待处理完成后记录终点数据。',
        earlier(now, 35),
      ),
    },
    conflicts: [],
  };
}

function nextState(state: SharedState, at: string): SharedState {
  return {
    ...state,
    revision: state.revision + 1,
    updatedAt: at,
  };
}

function statusAfterAction(
  current: StepStatus,
  action: StepActionKind,
): { status: StepStatus; kind: ExecutionEventKind } | null {
  if (action === 'start') {
    if (current === 'pending') {
      return { status: 'running', kind: 'started' };
    }
    if (current === 'paused') {
      return { status: 'running', kind: 'resumed' };
    }
  }

  if (action === 'pause' && current === 'running') {
    return { status: 'paused', kind: 'paused' };
  }

  if (action === 'complete' && (current === 'running' || current === 'paused')) {
    return { status: 'completed', kind: 'completed' };
  }

  return null;
}

export function applyStepAction(
  state: SharedState,
  stepId: string,
  action: StepActionKind,
  actor: string,
  note = '',
  at = new Date().toISOString(),
): { state?: SharedState; result: StepActionResult } {
  const execution = state.steps[stepId];
  if (!execution) {
    return { result: { ok: false, error: '未找到该实验步骤。' } };
  }

  if (action === 'deviation') {
    const deviation = note.trim();
    if (!deviation) {
      return { result: { ok: false, error: '请填写偏离说明后再记录。' } };
    }

    const next = nextState(clone(state), at);
    const event: ExecutionEvent = {
      id: createId('evt'),
      stepId,
      kind: 'deviation',
      at,
      actor,
      note: deviation,
    };
    next.steps[stepId] = {
      ...execution,
      events: [...execution.events, event],
    };
    return { state: next, result: { ok: true } };
  }

  const transition = statusAfterAction(execution.status, action);
  if (!transition) {
    const messages: Record<StepActionKind, string> = {
      start: '只有未开始或已暂停的步骤可以开始。',
      pause: '只有进行中的步骤可以暂停。',
      complete: '请先开始步骤，再标记完成。',
      deviation: '偏离说明不能为空。',
    };
    return { result: { ok: false, error: messages[action] } };
  }

  const next = nextState(clone(state), at);
  const event: ExecutionEvent = {
    id: createId('evt'),
    stepId,
    kind: transition.kind,
    at,
    actor,
    ...(note.trim() ? { note: note.trim() } : {}),
  };
  next.steps[stepId] = {
    status: transition.status,
    events: [...execution.events, event],
  };
  return { state: next, result: { ok: true } };
}

function versionFromNote(note: NoteRecord) {
  return {
    text: note.text,
    revision: note.revision,
    updatedAt: note.updatedAt,
    updatedBy: note.updatedBy,
  };
}

function findUnresolvedConflict(
  state: SharedState,
  stepId: string,
): NoteConflict | undefined {
  return state.conflicts.find(
    (conflict) => conflict.stepId === stepId && conflict.status === 'unresolved',
  );
}

function addConflict(
  state: SharedState,
  stepId: string,
  draftText: string,
  baseRevision: number,
  actor: string,
  at: string,
): { state: SharedState; conflictId: string } {
  const existing = findUnresolvedConflict(state, stepId);
  if (existing) {
    return { state, conflictId: existing.id };
  }

  const note = state.notes[stepId];
  const next = nextState(clone(state), at);
  const conflict: NoteConflict = {
    id: createId('conflict'),
    stepId,
    status: 'unresolved',
    detectedAt: at,
    detectedBy: actor,
    baseRevision,
    draft: {
      text: draftText,
      revision: baseRevision,
      updatedAt: at,
      updatedBy: actor,
    },
    saved: versionFromNote(note),
  };
  next.conflicts = [...next.conflicts, conflict];
  return { state: next, conflictId: conflict.id };
}

export function saveNote(
  state: SharedState,
  stepId: string,
  text: string,
  baseRevision: number,
  actor: string,
  at = new Date().toISOString(),
): { state?: SharedState; result: SaveNoteResult } {
  const note = state.notes[stepId];
  if (!note) {
    return {
      result: { outcome: 'unchanged', message: '未找到该步骤的备注。' },
    };
  }

  if (text === note.text && baseRevision === note.revision) {
    return {
      result: {
        outcome: 'unchanged',
        noteRevision: note.revision,
        message: '备注没有变化。',
      },
    };
  }

  if (baseRevision !== note.revision) {
    const created = addConflict(state, stepId, text, baseRevision, actor, at);
    return {
      state: created.state,
      result: {
        outcome: 'conflict',
        conflictId: created.conflictId,
        message: '检测到另一标签页已更新备注，已进入冲突处理。',
      },
    };
  }

  const next = nextState(clone(state), at);
  next.notes[stepId] = {
    ...note,
    text,
    revision: note.revision + 1,
    updatedAt: at,
    updatedBy: actor,
  };
  return {
    state: next,
    result: {
      outcome: 'saved',
      noteRevision: next.notes[stepId].revision,
      message: '备注已同步到其他标签页。',
    },
  };
}

export function registerDraftConflict(
  state: SharedState,
  stepId: string,
  draftText: string,
  baseRevision: number,
  actor: string,
  at = new Date().toISOString(),
): { state?: SharedState; conflictId?: string } {
  const note = state.notes[stepId];
  if (!note || draftText === note.text) {
    return {};
  }

  const existing = findUnresolvedConflict(state, stepId);
  if (existing) {
    return { state, conflictId: existing.id };
  }

  if (baseRevision === note.revision) {
    return {};
  }

  const created = addConflict(state, stepId, draftText, baseRevision, actor, at);
  return { state: created.state, conflictId: created.conflictId };
}

export function resolveConflict(
  state: SharedState,
  conflictId: string,
  resolution: ConflictResolution,
  actor: string,
  at = new Date().toISOString(),
): { state?: SharedState; result: ResolutionResult } {
  const conflict = state.conflicts.find(
    (item) => item.id === conflictId && item.status === 'unresolved',
  );
  if (!conflict) {
    return { result: { ok: false, message: '该冲突已被处理。' } };
  }

  const note = state.notes[conflict.stepId];
  if (!note) {
    return { result: { ok: false, message: '未找到冲突对应的备注。' } };
  }

  const next = nextState(clone(state), at);
  next.conflicts = next.conflicts.filter((item) => item.id !== conflictId);

  if (resolution === 'draft' || resolution === 'merge') {
    const text =
      resolution === 'draft'
        ? conflict.draft.text
        : [conflict.draft.text.trim(), conflict.saved.text.trim()]
            .filter(Boolean)
            .join('\n\n〔合并备注〕\n\n');
    next.notes[conflict.stepId] = {
      ...note,
      text,
      revision: note.revision + 1,
      updatedAt: at,
      updatedBy: actor,
    };
  }

  const messages: Record<ConflictResolution, string> = {
    draft: '已采用草稿版本并同步到所有标签页。',
    saved: '已采用当前已保存版本，草稿未覆盖共享备注。',
    merge: '两个版本已合并并同步到所有标签页。',
  };
  return { state: next, result: { ok: true, message: messages[resolution] } };
}

export function statusLabel(status: StepStatus): string {
  const labels: Record<StepStatus, string> = {
    pending: '未开始',
    running: '进行中',
    paused: '已暂停',
    completed: '已完成',
  };
  return labels[status];
}

export function eventLabel(kind: ExecutionEventKind): string {
  const labels: Record<ExecutionEventKind, string> = {
    started: '开始',
    paused: '暂停',
    resumed: '继续',
    completed: '完成',
    deviation: '偏离',
  };
  return labels[kind];
}

export function clone<T>(value: T): T {
  return structuredClone(value);
}

export function countUnresolvedConflicts(state: SharedState): number {
  return state.conflicts.filter((item) => item.status === 'unresolved').length;
}

export function completedStepCount(state: SharedState): number {
  return Object.values(state.steps).filter(
    (execution) => execution.status === 'completed',
  ).length;
}

export function elapsedLabel(startIso: string, now = new Date()): string {
  const minutes = Math.max(
    0,
    Math.floor((now.getTime() - new Date(startIso).getTime()) / MINUTE),
  );
  if (minutes < 60) return `${minutes} 分钟`;
  const hours = Math.floor(minutes / 60);
  return `${hours} 小时 ${minutes % 60} 分钟`;
}
