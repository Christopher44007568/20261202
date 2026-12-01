import { crc32 } from './crc32';
import { utf8Text } from './encoding';
import type { ZipEntry } from './zipWriter';

const EOCD_SIGNATURE = 0x06054b50;
const CENTRAL_SIGNATURE = 0x02014b50;

/**
 * 纯本地 ZIP 读取器：定位 EOCD → 中央目录 → 逐条解压（Store 或
 * 原生 DecompressionStream deflate-raw），并校验 CRC32。
 */
export async function readZip(data: Uint8Array): Promise<ZipEntry[]> {
  const eocdOffset = findEndOfCentralDirectory(data);
  if (eocdOffset === -1) throw new Error('不是有效的 ZIP 文件：找不到中央目录结束记录');
  const eocd = new DataView(data.buffer, data.byteOffset + eocdOffset, 22);
  const entryCount = eocd.getUint16(10, true);
  const centralSize = eocd.getUint32(12, true);
  const centralStart = eocd.getUint32(16, true);

  if (entryCount === 0xffff || centralSize === 0xffffffff || centralStart === 0xffffffff) {
    throw new Error('ZIP64 归档暂不支持');
  }
  if (centralStart + centralSize > data.length) {
    throw new Error('ZIP 中央目录越界，文件可能已损坏');
  }

  const entries: ZipEntry[] = [];
  let cursor = centralStart;
  for (let i = 0; i < entryCount; i += 1) {
    const view = new DataView(data.buffer, data.byteOffset + cursor);
    if (view.getUint32(0, true) !== CENTRAL_SIGNATURE) {
      throw new Error('ZIP 中央目录记录签名错误');
    }
    const method = view.getUint16(10, true);
    const compressedSize = view.getUint32(20, true);
    const uncompressedSize = view.getUint32(24, true);
    const nameLength = view.getUint16(28, true);
    const extraLength = view.getUint16(30, true);
    const commentLength = view.getUint16(32, true);
    const localHeaderOffset = view.getUint32(42, true);
    const path = utf8Text(data.subarray(cursor + 46, cursor + 46 + nameLength));
    cursor += 46 + nameLength + extraLength + commentLength;

    const fileData = await extractLocalFile(
      data,
      localHeaderOffset,
      method,
      compressedSize,
      uncompressedSize,
    );
    entries.push({ path, data: fileData });
  }
  return entries;
}

async function extractLocalFile(
  data: Uint8Array,
  localHeaderOffset: number,
  method: number,
  compressedSize: number,
  uncompressedSize: number,
): Promise<Uint8Array> {
  const localView = new DataView(data.buffer, data.byteOffset + localHeaderOffset);
  if (localView.getUint32(0, true) !== 0x04034b50) {
    throw new Error('ZIP 本地文件头签名错误');
  }
  const localNameLength = localView.getUint16(26, true);
  const localExtraLength = localView.getUint16(28, true);
  const dataStart = localHeaderOffset + 30 + localNameLength + localExtraLength;
  const storedCrc = localView.getUint32(14, true);
  const compressed = data.subarray(dataStart, dataStart + compressedSize);

  let bytes: Uint8Array;
  if (method === 0) {
    bytes = compressed.slice();
  } else if (method === 8) {
    bytes = await inflate(compressed, uncompressedSize);
  } else {
    throw new Error(`不支持的 ZIP 压缩方式：${method}`);
  }

  if (bytes.length !== uncompressedSize) {
    throw new Error('ZIP 条目解压后大小与清单不符');
  }
  if (crc32(bytes) !== storedCrc) {
    throw new Error('ZIP 条目 CRC32 校验失败，附件可能已损坏');
  }
  return bytes;
}

async function inflate(compressed: Uint8Array, expectedSize: number): Promise<Uint8Array> {
  if (typeof DecompressionStream === 'undefined') {
    throw new Error('当前运行环境不支持 DecompressionStream，无法解压 DEFLATE 条目');
  }
  const stream = new Blob([compressed])
    .stream()
    .pipeThrough(new DecompressionStream('deflate-raw'));
  const buffer = await new Response(stream).arrayBuffer();
  if (buffer.byteLength !== expectedSize) {
    throw new Error('DEFLATE 解压结果大小异常');
  }
  return new Uint8Array(buffer);
}

function findEndOfCentralDirectory(data: Uint8Array): number {
  const maxScan = Math.min(data.length, 65557);
  const start = data.length - maxScan;
  for (let i = data.length - 22; i >= start; i -= 1) {
    const view = new DataView(data.buffer, data.byteOffset + i, 22);
    if (view.getUint32(0, true) === EOCD_SIGNATURE) {
      const commentLength = view.getUint16(20, true);
      if (i + 22 + commentLength === data.length) return i;
    }
  }
  return -1;
}
