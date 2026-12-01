import { createId } from './ids';
import { countAssignedInStratum } from './quota';
import type {
  AppState,
  HandoffPackage,
  Investigator,
  MergeReport,
  Sample,
  Stratum,
} from './types';

const PACKAGE_VERSION = 1;

/** 导出当前状态为可离线传递的交接包 JSON */
export function buildPackage(state: AppState, exportedBy: string): HandoffPackage {
  return {
    format: 'sampling-handoff',
    packageVersion: PACKAGE_VERSION,
    exportedAt: Date.now(),
    exportedBy,
    investigators: structuredClone(state.investigators),
    strata: structuredClone(state.strata),
    samples: structuredClone(state.samples),
  };
}

export function serializePackage(pkg: HandoffPackage): string {
  return JSON.stringify(pkg, null, 2);
}

/** 解析并校验交接包，结构不合法时抛出带中文说明的错误 */
export function parsePackage(text: string): HandoffPackage {
  let raw: unknown;
  try {
    raw = JSON.parse(text);
  } catch {
    throw new Error('文件不是合法 JSON');
  }
  const pkg = raw as Partial<HandoffPackage>;
  if (pkg.format !== 'sampling-handoff') {
    throw new Error('缺少 format=sampling-handoff 标识，不是本系统的交接包');
  }
  if (!Array.isArray(pkg.samples) || !Array.isArray(pkg.strata) || !Array.isArray(pkg.investigators)) {
    throw new Error('交接包缺少 investigators / strata / samples 数组');
  }
  return pkg as HandoffPackage;
}

/**
 * 合并交接包。硬性规则：合并后每个样本只能属于一个调查员或进入待决队列。
 * - 同一样本在本地与交接包中归属不同调查员 -> 冲突，样本进入待决队列
 * - 归属相同 -> 保留
 * - 仅一侧存在 -> 采用该侧状态（重置外部锁）
 * - 合并后分层超出配额 -> 超额样本进入待决队列
 */
export function mergePackage(
  prev: AppState,
  incoming: HandoffPackage,
  now = Date.now(),
): { state: AppState; report: MergeReport } {
  const state = structuredClone(prev) as AppState;
  const report: MergeReport = {
    importedSamples: incoming.samples.length,
    merged: 0,
    conflicts: [],
    quotaExceeded: [],
  };

  const invIdMap = mergeInvestigators(state, incoming.investigators);
  const stratumIdMap = mergeStrata(state, incoming.strata);

  const localByCode = new Map(state.samples.map((sample) => [sample.code, sample]));

  for (const incomingSample of incoming.samples) {
    const mappedStratumId = stratumIdMap.get(incomingSample.stratumId) ?? incomingSample.stratumId;
    const mappedInvestigatorId = incomingSample.investigatorId
      ? invIdMap.get(incomingSample.investigatorId) ?? incomingSample.investigatorId
      : null;
    const local = localByCode.get(incomingSample.code);

    if (!local) {
      state.samples.push({
        ...structuredClone(incomingSample),
        id: createId('sample'),
        stratumId: mappedStratumId,
        investigatorId: mappedInvestigatorId,
        lockedBy: null,
        lockedAt: null,
        status: mappedInvestigatorId ? 'assigned' : incomingSample.status === 'pending' ? 'pending' : 'unassigned',
        version: 1,
        updatedAt: now,
      });
      report.merged += 1;
      continue;
    }

    const localOwner = local.investigatorId;
    const incomingOwner = mappedInvestigatorId;
    if (localOwner && incomingOwner && localOwner !== incomingOwner) {
      const localName = state.investigators.find((item) => item.id === localOwner)?.name ?? localOwner;
      const incomingName =
        state.investigators.find((item) => item.id === incomingOwner)?.name ?? incomingOwner;
      const message = `交接包冲突：本地归属「${localName}」，交接包归属「${incomingName}」，已移入待决队列`;
      report.conflicts.push({ sampleCode: local.code, message });
      Object.assign(local, {
        investigatorId: null,
        status: 'pending' as const,
        pendingReason: 'duplicate' as const,
        conflictNote: message,
        lockedBy: null,
        lockedAt: null,
        version: local.version + 1,
        updatedAt: now,
      });
    } else if (incomingOwner && !localOwner) {
      Object.assign(local, {
        investigatorId: incomingOwner,
        stratumId: mappedStratumId,
        status: 'assigned' as const,
        pendingReason: null,
        conflictNote: null,
        lockedBy: null,
        lockedAt: null,
        version: local.version + 1,
        updatedAt: now,
      });
      report.merged += 1;
    } else if (!incomingOwner && incomingSample.status === 'pending') {
      Object.assign(local, {
        status: 'pending' as const,
        pendingReason: incomingSample.pendingReason ?? ('manual' as const),
        conflictNote: incomingSample.conflictNote,
        version: local.version + 1,
        updatedAt: now,
      });
    }
  }

  enforceMergedQuotas(state, report, now);
  return { state, report };
}

/** 按姓名合并调查员，返回 外部id -> 本地id 映射 */
function mergeInvestigators(
  state: AppState,
  incoming: Investigator[],
): Map<string, string> {
  const map = new Map<string, string>();
  for (const external of incoming) {
    const existing = state.investigators.find((item) => item.name === external.name);
    if (existing) {
      map.set(external.id, existing.id);
    } else {
      const id = createId('inv');
      state.investigators.push({ id, name: external.name, active: external.active });
      map.set(external.id, id);
    }
  }
  return map;
}

/** 按名称合并分层（同名取较大配额），返回 外部id -> 本地id 映射 */
function mergeStrata(state: AppState, incoming: Stratum[]): Map<string, string> {
  const map = new Map<string, string>();
  for (const external of incoming) {
    const existing = state.strata.find((item) => item.name === external.name);
    if (existing) {
      existing.quota = Math.max(existing.quota, external.quota);
      map.set(external.id, existing.id);
    } else {
      const id = createId('stratum');
      state.strata.push({ id, name: external.name, quota: external.quota });
      map.set(external.id, id);
    }
  }
  return map;
}

/** 合并后配额兜底：每层超出部分（优先取未锁定样本）移入待决队列 */
function enforceMergedQuotas(state: AppState, report: MergeReport, now: number): void {
  for (const stratum of state.strata) {
    let assigned = countAssignedInStratum(state.samples, stratum.id);
    if (assigned <= stratum.quota) continue;
    const originalOverflow = assigned - stratum.quota;
    let overflow = assigned - stratum.quota;
    const candidates = state.samples
      .filter(
        (sample) =>
          sample.stratumId === stratum.id &&
          sample.investigatorId !== null &&
          (sample.status === 'assigned' || sample.status === 'locked') &&
          sample.lockedBy === null,
      )
      .sort((a, b) => a.updatedAt - b.updatedAt);
    for (const sample of candidates) {
      if (overflow <= 0) break;
      const message = `分层「${stratum.name}」配额超额，合并兜底移入待决队列`;
      Object.assign(sample, {
        investigatorId: null,
        status: 'pending' as const,
        pendingReason: 'quota' as const,
        conflictNote: message,
        version: sample.version + 1,
        updatedAt: now,
      } satisfies Partial<Sample>);
      overflow -= 1;
      assigned -= 1;
    }
    report.quotaExceeded.push({ stratumName: stratum.name, count: originalOverflow });
  }
}
