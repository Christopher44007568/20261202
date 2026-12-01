import type { Investigator, Sample, Stratum } from './types';

/** 统计某一层当前已分配（含锁定）的样本数 */
export function countAssignedInStratum(samples: Sample[], stratumId: string): number {
  return samples.filter(
    (sample) =>
      sample.stratumId === stratumId &&
      (sample.status === 'assigned' || sample.status === 'locked') &&
      sample.investigatorId !== null,
  ).length;
}

export interface StratumQuotaStatus {
  stratum: Stratum;
  assigned: number;
  remaining: number;
  exceeded: boolean;
}

/** 各分层配额使用情况；remaining 为负表示超额 */
export function quotaStatuses(strata: Stratum[], samples: Sample[]): StratumQuotaStatus[] {
  return strata.map((stratum) => {
    const assigned = countAssignedInStratum(samples, stratum.id);
    return {
      stratum,
      assigned,
      remaining: stratum.quota - assigned,
      exceeded: assigned > stratum.quota,
    };
  });
}

export interface InvestigatorLoad {
  investigator: Investigator;
  total: number;
  byStratum: Record<string, number>;
}

/** 每位调查员的负载（总数 + 分层明细），停用的调查员仍展示但标记 */
export function investigatorLoads(
  investigators: Investigator[],
  samples: Sample[],
): InvestigatorLoad[] {
  return investigators.map((investigator) => {
    const owned = samples.filter(
      (sample) =>
        sample.investigatorId === investigator.id &&
        (sample.status === 'assigned' || sample.status === 'locked'),
    );
    const byStratum: Record<string, number> = {};
    for (const sample of owned) {
      byStratum[sample.stratumId] = (byStratum[sample.stratumId] ?? 0) + 1;
    }
    return { investigator, total: owned.length, byStratum };
  });
}

export interface LoadBalanceReport {
  /** 各调查员负载（仅统计启用且有样本或参与分配的人） */
  loads: { investigatorId: string; name: string; total: number }[];
  min: number;
  max: number;
  /** 极差：max - min */
  spread: number;
  /** 变异系数（标准差/均值），越大越不均衡 */
  coefficientOfVariation: number;
  /** 是否判定为不均衡：极差超过阈值（默认 2）或变异系数超过 0.25 */
  unbalanced: boolean;
}

/** 评估个人负载是否均衡 */
export function evaluateBalance(
  investigators: Investigator[],
  samples: Sample[],
  spreadThreshold = 2,
  cvThreshold = 0.25,
): LoadBalanceReport {
  const loads = investigatorLoads(investigators, samples)
    .filter((load) => load.investigator.active || load.total > 0)
    .map((load) => ({
      investigatorId: load.investigator.id,
      name: load.investigator.name,
      total: load.total,
    }));

  const totals = loads.map((load) => load.total);
  const min = totals.length ? Math.min(...totals) : 0;
  const max = totals.length ? Math.max(...totals) : 0;
  const mean = totals.length ? totals.reduce((sum, value) => sum + value, 0) / totals.length : 0;
  const variance = totals.length
    ? totals.reduce((sum, value) => sum + (value - mean) ** 2, 0) / totals.length
    : 0;
  const stdDev = Math.sqrt(variance);
  const coefficientOfVariation = mean > 0 ? stdDev / mean : 0;
  const spread = max - min;

  return {
    loads,
    min,
    max,
    spread,
    coefficientOfVariation,
    unbalanced:
      totals.length > 1 && (spread > spreadThreshold || coefficientOfVariation > cvThreshold),
  };
}
