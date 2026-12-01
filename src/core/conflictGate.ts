import type { MergeResult, ValidationReport } from './types';

/**
 * 合并闸门：结构校验通过但仍有未解决冲突时，对外状态必须降级为 incomplete。
 * 任何生成“完整”包的入口都应经过该函数，而不是只看 ValidationReport。
 */
export function effectiveStatus(
  validation: ValidationReport,
  pendingMerge: MergeResult | null,
): 'complete' | 'incomplete' {
  if (validation.status !== 'complete') return 'incomplete';
  if (pendingMerge && !pendingMerge.resolved) return 'incomplete';
  return 'complete';
}

export function blockingReasons(
  validation: ValidationReport,
  pendingMerge: MergeResult | null,
): string[] {
  const reasons: string[] = [];
  if (validation.missingAttachments.length > 0) {
    reasons.push(`缺失附件 ${validation.missingAttachments.length} 项`);
  }
  if (validation.summaryMismatches.length > 0) {
    reasons.push(`摘要失配 ${validation.summaryMismatches.length} 项`);
  }
  if (validation.structuralErrors.length > 0) {
    reasons.push(`结构问题 ${validation.structuralErrors.length} 项`);
  }
  if (pendingMerge && !pendingMerge.resolved) {
    const unresolved = pendingMerge.report.conflicts.filter(
      (conflict) => !pendingMerge.resolutions[conflict.evidenceId],
    ).length;
    reasons.push(`未解决合并冲突 ${unresolved} 个`);
  }
  return reasons;
}
