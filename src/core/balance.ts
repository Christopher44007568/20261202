import { investigatorLoads } from './quota';
import type { AppState, Sample } from './types';

export interface BalanceChange {
  sampleCode: string;
  fromInvestigatorId: string;
  toInvestigatorId: string;
}

/**
 * 在每个分层内部把可移动（已分配、未锁定、非待决）样本
 * 从高负载调查员挪给低负载调查员，缩小个人负载极差。
 * 锁定样本与待决样本保持不动，不改变分层配额使用量。
 */
export function autoBalance(prev: AppState, now = Date.now()): {
  state: AppState;
  changes: BalanceChange[];
} {
  const state = structuredClone(prev) as AppState;
  const changes: BalanceChange[] = [];
  const activeIds = new Set(
    state.investigators.filter((investigator) => investigator.active).map((item) => item.id),
  );

  const movable = (sample: Sample): boolean =>
    sample.status === 'assigned' &&
    sample.lockedBy === null &&
    sample.investigatorId !== null &&
    activeIds.has(sample.investigatorId);

  for (const stratum of state.strata) {
    let guard = 0;
    while (guard < 1000) {
      guard += 1;
      const loads = investigatorLoads(state.investigators, state.samples)
        .filter((load) => load.investigator.active)
        .map((load) => ({ id: load.investigator.id, total: load.total }));
      const busiest = [...loads].sort((a, b) => b.total - a.total)[0];
      const idlest = [...loads].sort((a, b) => a.total - b.total)[0];
      if (!busiest || !idlest || busiest.total - idlest.total <= 1) break;

      const candidate = state.samples.find(
        (sample) =>
          sample.stratumId === stratum.id &&
          movable(sample) &&
          sample.investigatorId === busiest.id,
      );
      if (!candidate) break;

      changes.push({
        sampleCode: candidate.code,
        fromInvestigatorId: busiest.id,
        toInvestigatorId: idlest.id,
      });
      Object.assign(candidate, {
        investigatorId: idlest.id,
        version: candidate.version + 1,
        updatedAt: now,
      });
    }
  }

  return { state, changes };
}
