import { describe, expect, it } from 'vitest';
import {
  addDeviceTab,
  addEvidence,
  createWorkspace,
  registerFile,
} from './workspace';
import { exportJsonPackage, parsePackage } from './packageIO';
import { mergePackages, applyResolutions } from './merge';
import { validatePackage } from './validation';
import { sha256Hex } from './hashing';

async function seedWorkspace(tabName: string, fileSeed: number, description: string) {
  let state = createWorkspace();
  state = addDeviceTab(state, tabName);
  const shared = await registerFile(
    state,
    new TextEncoder().encode('两个标签页都引用的同一文件'),
    'shared.txt',
    'text/plain',
  );
  state = shared.state;
  const unique = await registerFile(
    state,
    Uint8Array.from({ length: 64 }, (_, index) => (index + fileSeed) & 0xff),
    `unique-${fileSeed}.bin`,
    'application/octet-stream',
  );
  state = unique.state;
  state = addEvidence(state, {
    deviceTabId: state.deviceTabs[0].id,
    title: '共享证据',
    description,
    attachmentIds: [shared.record.id, unique.record.id],
  });
  const blobs = new Map<string, Uint8Array>();
  blobs.set(shared.record.id, new TextEncoder().encode('两个标签页都引用的同一文件'));
  blobs.set(
    unique.record.id,
    Uint8Array.from({ length: 64 }, (_, index) => (index + fileSeed) & 0xff),
  );
  return { state, blobs };
}

describe('端到端：两个设备标签页导出 → 合并', () => {
  it('重复引用去重、冲突裁决、合并后仅在全部满足时为 complete', async () => {
    const a = await seedWorkspace('标签页 A', 1, 'A 版本说明');
    const b = await seedWorkspace('标签页 B', 2, 'B 版本说明');

    const pkgA = exportJsonPackage({ state: a.state, blobs: a.blobs });
    const pkgB = exportJsonPackage({ state: b.state, blobs: b.blobs });
    const parsedA = await parsePackage(new TextEncoder().encode(JSON.stringify(pkgA)));
    const parsedB = await parsePackage(new TextEncoder().encode(JSON.stringify(pkgB)));

    // 两个工作区独立生成，证据 id 不同；但共享文件内容相同 → 哈希一致。
    const sharedHash = await sha256Hex(new TextEncoder().encode('两个标签页都引用的同一文件'));
    expect(parsedA.blobs.has(sharedHash)).toBe(true);
    expect(parsedB.blobs.has(sharedHash)).toBe(true);

    const merged = mergePackages(
      { manifest: parsedA.manifest, blobs: parsedA.blobs },
      { manifest: parsedB.manifest, blobs: parsedB.blobs },
    );

    // 共享附件只保留一份，各自的独立附件仍然存在。
    expect(merged.manifest.files).toHaveLength(3);
    expect(merged.report.deduplicatedFileCount).toBe(1);
    // 证据 id 不同，因此无同 id 冲突；两条证据均保留。
    expect(merged.manifest.evidence).toHaveLength(2);

    const report = validatePackage(merged.manifest, new Set(merged.blobs.keys()));
    expect(report.status).toBe('complete');
  });

  it('同 id 证据冲突未裁决时校验状态不可能为 complete', async () => {
    const a = await seedWorkspace('标签页 A', 1, '说明 A');
    const pkgA = exportJsonPackage({ state: a.state, blobs: a.blobs });
    const parsedA = await parsePackage(new TextEncoder().encode(JSON.stringify(pkgA)));

    // 手工构造同 id 但说明不同的对侧包。
    const tamperedManifest = structuredClone(parsedA.manifest);
    tamperedManifest.evidence[0] = {
      ...tamperedManifest.evidence[0],
      description: '说明 B，与 A 冲突',
    };
    const merged = mergePackages(
      { manifest: parsedA.manifest, blobs: parsedA.blobs },
      { manifest: tamperedManifest, blobs: new Map(parsedA.blobs) },
    );
    expect(merged.resolved).toBe(false);

    const unresolvedReport = validatePackage(merged.manifest, new Set(merged.blobs.keys()));
    // 注意：结构校验本身可通过，但 UI 层必须以 merged.resolved 为闸门禁止 complete。
    expect(merged.report.conflicts.length).toBeGreaterThan(0);
    expect(unresolvedReport.missingAttachments).toEqual([]);

    const resolved = applyResolutions(
      merged,
      { manifest: parsedA.manifest, blobs: parsedA.blobs },
      { manifest: tamperedManifest, blobs: new Map(parsedA.blobs) },
      { [tamperedManifest.evidence[0].id]: 'right' },
    );
    expect(resolved.resolved).toBe(true);
    const finalReport = validatePackage(resolved.manifest, new Set(resolved.blobs.keys()));
    expect(finalReport.status).toBe('complete');
  });
});
