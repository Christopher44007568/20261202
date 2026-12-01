import { describe, expect, it } from 'vitest';
import {
  exportJsonPackage,
  exportZipPackage,
  parsePackage,
  sniffFormat,
} from './packageIO';
import { createWorkspace, registerFile, addEvidence, addDeviceTab } from './workspace';
import { sha256Hex } from './hashing';

async function buildDemoWorkspace() {
  let state = createWorkspace();
  state = addDeviceTab(state, '财务专用机');
  const first = await registerFile(
    state,
    new TextEncoder().encode('凭证内容 A'),
    'voucher-a.txt',
    'text/plain',
  );
  const second = await registerFile(
    first.state,
    Uint8Array.from({ length: 200 }, (_, i) => i & 0xff),
    'log.bin',
    'application/octet-stream',
  );
  state = second.state;
  state = addEvidence(state, {
    deviceTabId: state.deviceTabs[0].id,
    title: '报销凭证',
    description: '附原始凭证与导出日志',
    attachmentIds: [first.record.id, second.record.id],
  });
  const blobs = new Map<string, Uint8Array>();
  blobs.set(first.record.id, new TextEncoder().encode('凭证内容 A'));
  blobs.set(second.record.id, Uint8Array.from({ length: 200 }, (_, i) => i & 0xff));
  return { state, blobs };
}

describe('证据包导出/导入', () => {
  it('JSON 包往返并保持清单摘要一致', async () => {
    const { state, blobs } = await buildDemoWorkspace();
    const pkg = exportJsonPackage({ state, blobs });
    const bytes = new TextEncoder().encode(JSON.stringify(pkg));
    expect(sniffFormat(bytes)).toBe('json');

    const parsed = await parsePackage(bytes);
    expect(parsed.manifest.evidence).toHaveLength(1);
    expect(parsed.manifest.summary.attachmentCount).toBe(2);
    expect(parsed.blobs.size).toBe(2);
  });

  it('ZIP 包往返且附件哈希经核验', async () => {
    const { state, blobs } = await buildDemoWorkspace();
    const zipBytes = await exportZipPackage({ state, blobs });
    expect(sniffFormat(zipBytes)).toBe('zip');

    const parsed = await parsePackage(zipBytes);
    expect(parsed.manifest.files).toHaveLength(2);
    for (const [id, bytes] of parsed.blobs) {
      expect(await sha256Hex(bytes)).toBe(id);
    }
  });

  it('重复上传同一文件只产生一条内容记录', async () => {
    let state = createWorkspace();
    const bytes = new TextEncoder().encode('同一文件');
    const first = await registerFile(state, bytes, 'a.txt', 'text/plain');
    const second = await registerFile(first.state, bytes, 'b-副本.txt', 'text/plain');
    expect(second.duplicated).toBe(true);
    expect(Object.keys(second.state.files)).toHaveLength(1);
  });
});
