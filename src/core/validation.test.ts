import { describe, expect, it } from 'vitest';
import { validatePackage } from './validation';
import { makeEvidence, makeFile, makeManifest, makeTab } from './testUtils';

const hashA = 'a'.repeat(64);
const hashB = 'b'.repeat(64);

describe('validatePackage 完整性校验', () => {
  const healthy = () =>
    makeManifest('p1', {
      deviceTabs: [makeTab('t1')],
      files: [makeFile(hashA, 10), makeFile(hashB, 20)],
      evidence: [makeEvidence('e1', 't1', [hashA, hashB])],
    });

  it('附件齐全且摘要匹配时为 complete', () => {
    const report = validatePackage(healthy(), new Set([hashA, hashB]));
    expect(report.status).toBe('complete');
    expect(report.missingAttachments).toEqual([]);
    expect(report.summaryMismatches).toEqual([]);
  });

  it('缺失附件单独报告且状态为 incomplete', () => {
    const report = validatePackage(healthy(), new Set([hashA]));
    expect(report.status).toBe('incomplete');
    expect(report.missingAttachments).toHaveLength(1);
    expect(report.missingAttachments[0].fileId).toBe(hashB);
    expect(report.missingAttachments[0].referencedByEvidence).toEqual(['e1']);
    expect(report.summaryMismatches).toEqual([]);
  });

  it('摘要失配单独报告且状态为 incomplete', () => {
    const manifest = healthy();
    manifest.summary = { ...manifest.summary, evidenceCount: 99, totalAttachmentBytes: 7 };
    const report = validatePackage(manifest, new Set([hashA, hashB]));
    expect(report.status).toBe('incomplete');
    expect(report.missingAttachments).toEqual([]);
    const fields = report.summaryMismatches.map((item) => item.field);
    expect(fields).toContain('evidenceCount');
    expect(fields).toContain('totalAttachmentBytes');
    const evidenceMismatch = report.summaryMismatches.find((item) => item.field === 'evidenceCount');
    expect(evidenceMismatch).toMatchObject({ expected: 99, actual: 1 });
  });

  it('结构问题（引用不存在的标签页/附件哈希非法）也阻断 complete', () => {
    const manifest = healthy();
    manifest.evidence.push(makeEvidence('e2', 'missing-tab', []));
    manifest.files.push({ ...makeFile('not-a-hash', 1) });
    const report = validatePackage(manifest, new Set([hashA, hashB]));
    expect(report.status).toBe('incomplete');
    expect(report.structuralErrors.length).toBeGreaterThan(0);
  });
});
