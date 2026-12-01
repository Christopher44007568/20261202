import { crc32 } from './crc32';
import { utf8Bytes } from './encoding';

export interface ZipEntry {
  path: string;
  data: Uint8Array;
}

interface CentralRecord {
  path: Uint8Array;
  crc: number;
  compressedSize: number;
  uncompressedSize: number;
  localHeaderOffset: number;
  compressionMethod: number;
}

/**
 * 纯本地 ZIP 写入器（Store + 原生 CompressionStream Deflate）。
 * 不依赖任何第三方库，也不发起网络请求。条目超过 4 GiB 的场景
 * 对离线证据包没有实际意义，命中时直接报错而非生成损坏文件。
 */
export class ZipWriter {
  private chunks: Uint8Array[] = [];
  private centralRecords: CentralRecord[] = [];
  private entryPaths = new Set<string>();
  private offset = 0;

  async addFile(path: string, data: Uint8Array): Promise<void> {
    if (this.entryPaths.has(path)) {
      throw new Error(`ZIP 条目重复：${path}`);
    }
    this.entryPaths.add(path);
    const nameBytes = utf8Bytes(path);
    const crc = crc32(data);
    const { bytes: compressed, method } = await deflate(data);

    if (data.length > 0xffffffff || compressed.length > 0xffffffff || this.offset > 0xffffffff) {
      throw new Error('条目或归档超过 4 GiB，ZIP32 无法表示');
    }

    const localHeader = new Uint8Array(30 + nameBytes.length);
    const view = new DataView(localHeader.buffer);
    view.setUint32(0, 0x04034b50, true);
    view.setUint16(4, 20, true); // 解压版本 2.0
    view.setUint16(6, 0x0800, true); // UTF-8 文件名标志
    view.setUint16(8, method, true);
    view.setUint16(10, 0, true); // DOS 时间
    view.setUint16(12, 0x21, true); // DOS 日期（1980-01-01）
    view.setUint32(14, crc, true);
    view.setUint32(18, compressed.length, true);
    view.setUint32(22, data.length, true);
    view.setUint16(26, nameBytes.length, true);
    view.setUint16(28, 0, true);
    localHeader.set(nameBytes, 30);

    const localHeaderOffset = this.offset;
    this.push(localHeader);
    this.push(compressed);

    this.centralRecords.push({
      path: nameBytes,
      crc,
      compressedSize: compressed.length,
      uncompressedSize: data.length,
      localHeaderOffset,
      compressionMethod: method,
    });
  }

  finish(): Uint8Array {
    const centralStart = this.offset;
    for (const record of this.centralRecords) {
      const header = new Uint8Array(46 + record.path.length);
      const view = new DataView(header.buffer);
      view.setUint32(0, 0x02014b50, true);
      view.setUint16(4, 20, true);
      view.setUint16(6, 20, true);
      view.setUint16(8, 0x0800, true);
      view.setUint16(10, record.compressionMethod, true);
      view.setUint16(12, 0, true);
      view.setUint16(14, 0x21, true);
      view.setUint32(16, record.crc, true);
      view.setUint32(20, record.compressedSize, true);
      view.setUint32(24, record.uncompressedSize, true);
      view.setUint16(28, record.path.length, true);
      view.setUint32(42, record.localHeaderOffset, true);
      header.set(record.path, 46);
      this.push(header);
    }
    const centralSize = this.offset - centralStart;

    const end = new Uint8Array(22);
    const endView = new DataView(end.buffer);
    endView.setUint32(0, 0x06054b50, true);
    endView.setUint16(8, this.centralRecords.length, true);
    endView.setUint16(10, this.centralRecords.length, true);
    endView.setUint32(12, centralSize, true);
    endView.setUint32(16, centralStart, true);
    this.push(end);

    const total = this.chunks.reduce((sum, chunk) => sum + chunk.length, 0);
    const output = new Uint8Array(total);
    let cursor = 0;
    for (const chunk of this.chunks) {
      output.set(chunk, cursor);
      cursor += chunk.length;
    }
    return output;
  }

  get entryCount(): number {
    return this.centralRecords.length;
  }

  private push(chunk: Uint8Array): void {
    this.chunks.push(chunk);
    this.offset += chunk.length;
  }
}

async function deflate(data: Uint8Array): Promise<{ bytes: Uint8Array; method: number }> {
  if (data.length === 0) return { bytes: new Uint8Array(0), method: 0 };
  if (typeof CompressionStream === 'undefined') {
    return { bytes: data, method: 0 };
  }
  try {
    const stream = new Blob([data])
      .stream()
      .pipeThrough(new CompressionStream('deflate-raw'));
    const buffer = await new Response(stream).arrayBuffer();
    return { bytes: new Uint8Array(buffer), method: 8 };
  } catch {
    // 压缩失败时退化为 Store，保证离线可用性优先。
    return { bytes: data, method: 0 };
  }
}

