import { describe, expect, it } from 'vitest';
import { applyResolutions, mergePackages, type MergeSide } from './merge';
import { blobOf, makeEvidence, makeFile, makeManifest, makeTab } from './testUtils';

const hashA = 'a'.repeat(64);
const hashB = 'b'.repeat(64);
const hashC = 'c'.repeat(64);

function side(manifest: ReturnType<typeof makeManifest>, blobs: Map<string, Uint8Array>): MergeSide {
  return { manifest, blobs };
}

describe('mergePackages 合并去重', () => {
  it('同一内容附件只保留一份并统计去重数量', () => {
    const blobs = new Map([
      [hashA, blobOf(10, 1)],
      [hashB, blobOf(20, 2)],
    ]);
    const left = side(
      makeManifest('p1', {
        deviceTabs: [makeTab('t1')],
        files: [makeFile(hashA, 10), makeFile(hashB, 20)],
        evidence: [makeEvidence('e1', 't1', [hashA, hashB])],
      }),
      blobs,
    );
    const right = side(
      makeManifest('p2', {
        deviceTabs: [makeTab('t2')],
        files: [makeFile(hashA, 10)], // 与 left 重复引用
        evidence: [makeEvidence('e2', 't2', [hashA])],
      }),
      new Map([[hashA, blobOf(10, 1)]]),
    );

    const result = mergePackages(left, right);
    expect(result.resolved).toBe(true);
    expect(result.manifest.files).toHaveLength(2);
    expect(result.report.deduplicatedFileCount).toBe(1);
    expect(result.blobs.size).toBe(2);
    expect(result.manifest.evidence).toHaveLength(2);
    expect(result.manifest.deviceTabs).toHaveLength(2);
  });

  it('完全相同的证据识别为重复并只保留一条', () => {
    const evidence = makeEvidence('e1', 't1', [hashA]);
    const manifest = makeManifest('p1', {
      deviceTabs: [makeTab('t1')],
      files: [makeFile(hashA, 10)],
      evidence: [evidence],
    });
    const blobs = new Map([[hashA, blobOf(10)]]);
    const result = mergePackages(
      side(manifest, blobs),
      side(structuredClone(manifest), new Map(blobs)),
    );
    expect(result.resolved).toBe(true);
    expect(result.report.duplicatedEvidenceCount).toBe(1);
    expect(result.manifest.evidence).toHaveLength(1);
  });

  it('说明文本不一致产生未解决冲突且 resolved=false', () => {
    const left = side(
      makeManifest('p1', {
        deviceTabs: [makeTab('t1')],
        files: [makeFile(hashA, 10)],
        evidence: [makeEvidence('e1', 't1', [hashA], { description: '版本 A 说明' })],
      }),
      new Map([[hashA, blobOf(10)]]),
    );
    const right = side(
      makeManifest('p2', {
        deviceTabs: [makeTab('t1')],
        files: [makeFile(hashA, 10)],
        evidence: [makeEvidence('e1', 't1', [hashA], { description: '版本 B 说明' })],
      }),
      new Map([[hashA, blobOf(10)]]),
    );

    const result = mergePackages(left, right);
    expect(result.resolved).toBe(false);
    expect(result.report.conflicts).toHaveLength(1);
    expect(result.report.conflicts[0].kind).toBe('description');
  });

  it('附件集合不一致产生 attachments 冲突，裁决 right 后 resolved=true', () => {
    const left = side(
      makeManifest('p1', {
        deviceTabs: [makeTab('t1')],
        files: [makeFile(hashA, 10), makeFile(hashB, 20)],
        evidence: [makeEvidence('e1', 't1', [hashA])],
      }),
      new Map([
        [hashA, blobOf(10)],
        [hashB, blobOf(20, 2)],
      ]),
    );
    const right = side(
      makeManifest('p2', {
        deviceTabs: [makeTab('t1')],
        files: [makeFile(hashA, 10), makeFile(hashC, 30)],
        evidence: [makeEvidence('e1', 't1', [hashA, hashC])],
      }),
      new Map([
        [hashA, blobOf(10)],
        [hashC, blobOf(30, 3)],
      ]),
    );

    const merged = mergePackages(left, right);
    expect(merged.resolved).toBe(false);
    expect(merged.report.conflicts[0].kind).toBe('attachments');

    const resolved = applyResolutions(merged, left, right, { e1: 'right' });
    expect(resolved.resolved).toBe(true);
    const chosen = resolved.manifest.evidence.find((item) => item.id === 'e1');
    expect(chosen?.attachmentIds).toEqual([hashA, hashC]);
    expect(resolved.manifest.files).toHaveLength(3);
  });

  it('部分裁决仍有未解决冲突时不得视为 resolved', () => {
    const base = (description: string) =>
      side(
        makeManifest('p', {
          deviceTabs: [makeTab('t1')],
          files: [makeFile(hashA, 10)],
          evidence: [
            makeEvidence('e1', 't1', [hashA], { description }),
            makeEvidence('e2', 't1', [hashA], { description }),
          ],
        }),
        new Map([[hashA, blobOf(10)]]),
      );
    const merged = mergePackages(base('A'), base('B'));
    const partial = applyResolutions(merged, base('A'), base('B'), { e1: 'left' });
    expect(partial.resolved).toBe(false);
  });
});
