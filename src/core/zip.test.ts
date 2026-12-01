import { describe, expect, it } from 'vitest';
import { readZip } from './zipReader';
import { ZipWriter } from './zipWriter';

describe('ZIP 写入/读取往返', () => {
  it('Store/Deflate 条目均可读回且 CRC 校验通过', async () => {
    const writer = new ZipWriter();
    const text = new TextEncoder().encode('合规证据清单文本'.repeat(50));
    const binary = Uint8Array.from({ length: 5000 }, (_, index) => (index * 13) & 0xff);
    await writer.addFile('manifest.json', text);
    await writer.addFile('attachments/a.bin', binary);
    const archive = writer.finish();

    const entries = await readZip(archive);
    expect(entries.map((entry) => entry.path)).toEqual(['manifest.json', 'attachments/a.bin']);
    expect(Array.from(entries[0].data)).toEqual(Array.from(text));
    expect(Array.from(entries[1].data)).toEqual(Array.from(binary));
  });

  it('损坏归档抛出明确错误', async () => {
    const broken = new Uint8Array(100);
    await expect(readZip(broken)).rejects.toThrow(/ZIP/);
  });
});
