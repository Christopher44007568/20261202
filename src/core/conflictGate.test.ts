import { describe, expect, it } from 'vitest';
import { blockingReasons, effectiveStatus } from './conflictGate';
import type { MergeResult, ValidationReport } from './types';

const healthy: ValidationReport = {
  status: 'complete',
  missingAttachments: [],
  summaryMismatches: [],
  structuralErrors: [],
  recomputedSummary: {
    deviceTabCount: 1,
    evidenceCount: 1,
    attachmentCount: 1,
    totalAttachmentBytes: 10,
  },
};

const unresolvedMerge = {
  resolved: false,
  resolutions: {},
  report: { conflicts: [{ evidenceId: 'e1' }], notes: [], deduplicatedFileCount: 0, duplicatedEvidenceCount: 0 },
} as unknown as MergeResult;

describe('effectiveStatus 合并闸门', () => {
  it('无待决合并时沿用校验状态', () => {
    expect(effectiveStatus(healthy, null)).toBe('complete');
  });

  it('存在未解决冲突时强制降级为 incomplete', () => {
    expect(effectiveStatus(healthy, unresolvedMerge)).toBe('incomplete');
    expect(blockingReasons(healthy, unresolvedMerge)).toContain('未解决合并冲突 1 个');
  });

  it('缺失附件与摘要失配分别计入阻断原因', () => {
    const broken: ValidationReport = {
      ...healthy,
      status: 'incomplete',
      missingAttachments: [{ fileId: 'x', fileName: 'a', referencedByEvidence: [], detail: '' }],
      summaryMismatches: [{ field: 'evidenceCount', expected: 1, actual: 2 }],
    };
    const reasons = blockingReasons(broken, null);
    expect(reasons).toContain('缺失附件 1 项');
    expect(reasons).toContain('摘要失配 1 项');
  });
});
