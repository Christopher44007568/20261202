import { base64ToBytes, bytesToBase64, utf8Bytes, utf8Text } from './encoding';
import { sha256Hex } from './hashing';
import { readZip } from './zipReader';
import { ZipWriter } from './zipWriter';
import type {
  EvidencePackage,
  Manifest,
  ParsedPackage,
  WorkspaceState,
} from './types';
import { ATTACHMENTS_DIR, MANIFEST_FILENAME } from './types';
import { buildManifest } from './workspace';

export interface ExportInput {
  state: WorkspaceState;
  /** 已在 IndexedDB 中保存的附件字节，key 为内容哈希。 */
  blobs: Map<string, Uint8Array>;
}

/** 生成单文件 JSON 包（字节以 Base64 内嵌），可直接通过 Blob 下载。 */
export function exportJsonPackage(input: ExportInput): EvidencePackage {
  const manifest = buildManifest(input.state);
  const blobs: Record<string, string> = {};
  for (const file of manifest.files) {
    const bytes = input.blobs.get(file.id);
    if (bytes) blobs[file.id] = bytesToBase64(bytes);
  }
  return { format: 'offline-evidence-package/json', manifest, blobs };
}

/** 生成 ZIP 归档字节：manifest.json + attachments/<哈希>-<原文件名>。 */
export async function exportZipPackage(input: ExportInput): Promise<Uint8Array> {
  const manifest = buildManifest(input.state);
  const writer = new ZipWriter();
  await writer.addFile(
    MANIFEST_FILENAME,
    utf8Bytes(JSON.stringify(manifest, null, 2)),
  );

  const usedPaths = new Set<string>([MANIFEST_FILENAME]);
  for (const file of manifest.files) {
    const bytes = input.blobs.get(file.id);
    if (!bytes) continue; // 缺失附件由校验环节报告，写入侧不伪造空文件
    const path = `${ATTACHMENTS_DIR}/${attachmentEntryName(file.id, file.fileName)}`;
    const uniquePath = ensureUnique(path, usedPaths);
    usedPaths.add(uniquePath);
    await writer.addFile(uniquePath, bytes);
  }
  return writer.finish();
}

export function attachmentEntryName(fileId: string, fileName: string): string {
  const safeName = fileName.replace(/[\\/:*?"<>|]/g, '_').replace(/\s+/g, '_');
  return `${fileId.slice(0, 12)}-${safeName}`;
}

function ensureUnique(path: string, used: Set<string>): string {
  if (!used.has(path)) return path;
  const dot = path.lastIndexOf('.');
  const stem = dot === -1 ? path : path.slice(0, dot);
  const ext = dot === -1 ? '' : path.slice(dot);
  let candidate = path;
  let counter = 1;
  while (used.has(candidate)) {
    candidate = `${stem}_${counter}${ext}`;
    counter += 1;
  }
  return candidate;
}

/** 根据文件头猜测格式：ZIP 以 PK\\x03\\x04 起始。 */
export function sniffFormat(bytes: Uint8Array): 'zip' | 'json' {
  return bytes.length >= 4 &&
    bytes[0] === 0x50 &&
    bytes[1] === 0x4b &&
    (bytes[2] === 0x03 || bytes[2] === 0x05 || bytes[2] === 0x07)
    ? 'zip'
    : 'json';
}

/** 解析导入文件（ZIP 或 JSON），并校验每个附件的实际哈希与清单一致。 */
export async function parsePackage(bytes: Uint8Array): Promise<ParsedPackage> {
  return sniffFormat(bytes) === 'zip' ? parseZip(bytes) : parseJson(bytes);
}

async function parseJson(bytes: Uint8Array): Promise<ParsedPackage> {
  let pkg: EvidencePackage;
  try {
    pkg = JSON.parse(utf8Text(bytes)) as EvidencePackage;
  } catch (error) {
    throw new Error(`JSON 包解析失败：${(error as Error).message}`);
  }
  if (pkg.format !== 'offline-evidence-package/json' || !pkg.manifest) {
    throw new Error('不是受支持的离线证据 JSON 包');
  }
  const blobs = new Map<string, Uint8Array>();
  for (const [id, base64] of Object.entries(pkg.blobs ?? {})) {
    blobs.set(id, base64ToBytes(base64));
  }
  await verifyBlobHashes(blobs);
  return { manifest: pkg.manifest, blobs };
}

async function parseZip(bytes: Uint8Array): Promise<ParsedPackage> {
  const entries = await readZip(bytes);
  const manifestEntry = entries.find((entry) => entry.path === MANIFEST_FILENAME);
  if (!manifestEntry) {
    throw new Error(`ZIP 包内缺少 ${MANIFEST_FILENAME}`);
  }
  let manifest: Manifest;
  try {
    manifest = JSON.parse(utf8Text(manifestEntry.data)) as Manifest;
  } catch (error) {
    throw new Error(`清单解析失败：${(error as Error).message}`);
  }

  const blobs = new Map<string, Uint8Array>();
  for (const entry of entries) {
    if (!entry.path.startsWith(`${ATTACHMENTS_DIR}/`)) continue;
    const owner = manifest.files.find((file) =>
      entry.path.includes(file.id.slice(0, 12)),
    );
    if (owner) blobs.set(owner.id, entry.data);
  }
  await verifyBlobHashes(blobs);
  return { manifest, blobs };
}

/**
 * 哈希核验：若包内字节与清单声明的 SHA-256 不一致，直接拒绝该附件，
 * 交由上层按“缺失附件”报告，避免污染本地内容寻址存储。
 */
async function verifyBlobHashes(
  blobs: Map<string, Uint8Array>,
): Promise<void> {
  for (const [id, bytes] of blobs) {
    const actual = await sha256Hex(bytes);
    if (actual !== id) {
      blobs.delete(id);
      throw new Error(
        `附件 ${id.slice(0, 12)}… 的实际哈希与清单声明不符，已拒绝导入该附件`,
      );
    }
  }
}
