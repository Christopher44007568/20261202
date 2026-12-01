import type {
  Manifest,
  MissingAttachment,
  PackageSummary,
  SummaryMismatch,
  ValidationReport,
} from './types';
import { SCHEMA_VERSION } from './types';
import { computeSummary } from './workspace';

const HEX_64 = /^[0-9a-f]{64}$/;

/**
 * 校验一个已解析的包。
 * - 缺失附件（清单引用但包内无对应字节/条目）单独报告；
 * - 摘要失配（清单 summary 与实际内容重算结果不一致）单独报告；
 * - 任一类问题存在时状态只能为 incomplete，绝不标记 complete。
 */
export function validatePackage(
  manifest: Manifest,
  availableBlobIds: ReadonlySet<string>,
): ValidationReport {
  const structuralErrors: string[] = [];

  if (!manifest || typeof manifest !== 'object') {
    structuralErrors.push('清单缺失或格式错误');
  }
  if (manifest.schemaVersion !== SCHEMA_VERSION) {
    structuralErrors.push(
      `清单 schema 版本不被支持：期望 ${SCHEMA_VERSION}，实际 ${manifest.schemaVersion}`,
    );
  }
  if (!manifest.packageId) structuralErrors.push('清单缺少 packageId');
  if (!Array.isArray(manifest.deviceTabs) || manifest.deviceTabs.length === 0) {
    structuralErrors.push('清单缺少设备标签页');
  }
  if (!Array.isArray(manifest.files)) structuralErrors.push('清单缺少 files 数组');
  if (!Array.isArray(manifest.evidence)) structuralErrors.push('清单缺少 evidence 数组');
  if (!manifest.summary) structuralErrors.push('清单缺少 summary 摘要');

  const fileMap = new Map<string, { fileName: string }>();
  for (const file of manifest.files ?? []) {
    if (!HEX_64.test(file.id) || file.sha256 !== file.id) {
      structuralErrors.push(`附件记录的内容哈希不合法：${file.id || '(空)'}`);
    }
    if (typeof file.sizeBytes !== 'number' || file.sizeBytes < 0) {
      structuralErrors.push(`附件记录的大小不合法：${file.id || '(空)'}`);
    }
    fileMap.set(file.id, { fileName: file.fileName });
  }

  const tabIds = new Set((manifest.deviceTabs ?? []).map((tab) => tab.id));
  for (const item of manifest.evidence ?? []) {
    if (!tabIds.has(item.deviceTabId)) {
      structuralErrors.push(`证据 ${item.id} 引用了不存在的设备标签页 ${item.deviceTabId}`);
    }
    for (const attachmentId of item.attachmentIds ?? []) {
      if (!fileMap.has(attachmentId)) {
        structuralErrors.push(
          `证据 ${item.id} 引用了清单中不存在的附件 ${shortId(attachmentId)}`,
        );
      }
    }
  }

  const missingAttachments = findMissingAttachments(manifest, availableBlobIds);
  const summaryMismatches = findSummaryMismatches(manifest);

  const status =
    structuralErrors.length === 0 &&
    missingAttachments.length === 0 &&
    summaryMismatches.length === 0
      ? 'complete'
      : 'incomplete';

  return {
    status,
    missingAttachments,
    summaryMismatches,
    structuralErrors,
    recomputedSummary: computeSummary(
      manifest.deviceTabs ?? [],
      manifest.files ?? [],
      manifest.evidence ?? [],
    ),
  };
}

function findMissingAttachments(
  manifest: Manifest,
  availableBlobIds: ReadonlySet<string>,
): MissingAttachment[] {
  const referenced = new Map<string, Set<string>>();
  for (const item of manifest.evidence ?? []) {
    for (const attachmentId of item.attachmentIds ?? []) {
      if (!referenced.has(attachmentId)) referenced.set(attachmentId, new Set());
      referenced.get(attachmentId)!.add(item.id);
    }
  }

  const result: MissingAttachment[] = [];
  for (const [fileId, evidenceIds] of referenced) {
    if (availableBlobIds.has(fileId)) continue;
    const record = (manifest.files ?? []).find((file) => file.id === fileId);
    result.push({
      fileId,
      fileName: record?.fileName ?? '(清单中无记录)',
      referencedByEvidence: Array.from(evidenceIds),
      detail: record
        ? `附件 ${record.fileName}（${record.sizeBytes} 字节）在包内缺失，仅存在清单引用`
        : '被证据引用的附件既无字节也无清单记录',
    });
  }
  return result.sort((a, b) => a.fileId.localeCompare(b.fileId));
}

function findSummaryMismatches(manifest: Manifest): SummaryMismatch[] {
  if (!manifest.summary) return [];
  const actual = computeSummary(
    manifest.deviceTabs ?? [],
    manifest.files ?? [],
    manifest.evidence ?? [],
  );
  const fields: (keyof PackageSummary)[] = [
    'deviceTabCount',
    'evidenceCount',
    'attachmentCount',
    'totalAttachmentBytes',
  ];
  const mismatches: SummaryMismatch[] = [];
  for (const field of fields) {
    const expected = manifest.summary[field];
    if (typeof expected !== 'number' || expected !== actual[field]) {
      mismatches.push({ field, expected: Number.isFinite(expected) ? expected : -1, actual: actual[field] });
    }
  }
  return mismatches;
}

function shortId(id: string): string {
  return id.length > 12 ? `${id.slice(0, 12)}…` : id;
}
