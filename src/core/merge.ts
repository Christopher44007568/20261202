import type {
  ConflictResolution,
  Evidence,
  FileRecord,
  Manifest,
  MergeConflict,
  MergeNote,
  MergeReport,
  MergeResult,
  PackageSummary,
} from './types';
import { SCHEMA_VERSION } from './types';
import { uuid } from './hashing';
import { computeSummary } from './workspace';

export interface MergeSide {
  manifest: Manifest;
  blobs: Map<string, Uint8Array>;
}

/**
 * 合并两个证据包（约定 left 为当前工作区、right 为导入包）。
 * 纯函数：不修改输入。冲突通过返回值报告，由调用方收集用户裁决后
 * 调用 applyResolutions 生成最终结果。
 */
export function mergePackages(left: MergeSide, right: MergeSide): MergeResult {
  const notes: MergeNote[] = [];
  const conflicts: MergeConflict[] = [];

  const { deviceTabs } = mergeDeviceTabs(left, right, notes);
  const { files, blobs, deduplicatedFileCount } = mergeFiles(left, right, notes);
  const { evidence, duplicatedEvidenceCount } = mergeEvidence(left, right, conflicts, notes);

  const report: MergeReport = {
    conflicts,
    notes,
    deduplicatedFileCount,
    duplicatedEvidenceCount,
  };

  const unresolvedResult: MergeResult = {
    manifest: buildMergedManifest(deviceTabs, files, evidence),
    blobs,
    report,
    resolved: conflicts.length === 0,
    resolutions: {},
  };

  if (conflicts.length === 0) return unresolvedResult;
  return applyResolutions(unresolvedResult, left, right, {});
}

/**
 * 按用户裁决处理冲突。未覆盖全部冲突时 resolved 为 false，
 * 调用方不得据此生成“完整”状态的包。
 */
export function applyResolutions(
  previous: MergeResult,
  left: MergeSide,
  right: MergeSide,
  resolutions: Record<string, ConflictResolution>,
): MergeResult {
  const conflicts = previous.report.conflicts;
  const unresolved = conflicts.filter((conflict) => !resolutions[conflict.evidenceId]);

  const leftById = new Map(left.manifest.evidence.map((item) => [item.id, item]));
  const rightById = new Map(right.manifest.evidence.map((item) => [item.id, item]));

  const evidence: Evidence[] = [];
  for (const item of previous.manifest.evidence) {
    const resolution = resolutions[item.id];
    if (!resolution) {
      evidence.push(item);
      continue;
    }
    const chosen =
      resolution === 'left' ? leftById.get(item.id) : rightById.get(item.id);
    evidence.push(chosen ?? item);
  }

  const files = previous.manifest.files;
  const deviceTabs = previous.manifest.deviceTabs;
  const manifest = buildMergedManifest(deviceTabs, files, evidence);

  return {
    ...previous,
    manifest,
    resolutions: { ...resolutions },
    resolved: unresolved.length === 0,
  };
}

function mergeDeviceTabs(
  left: MergeSide,
  right: MergeSide,
  notes: MergeNote[],
): { deviceTabs: Manifest['deviceTabs'] } {
  const seen = new Map<string, Manifest['deviceTabs'][number]>();
  for (const tab of [...left.manifest.deviceTabs, ...right.manifest.deviceTabs]) {
    const existing = seen.get(tab.id);
    if (!existing) {
      seen.set(tab.id, tab);
    } else {
      if (existing.name !== tab.name) {
        notes.push({
          level: 'info',
          message: `设备标签页 ${tab.id} 在两个包中名称不同，保留当前包名称“${existing.name}”`,
        });
      }
    }
  }
  return {
    deviceTabs: Array.from(seen.values()).sort((a, b) => a.createdAt.localeCompare(b.createdAt)),
  };
}

function mergeFiles(
  left: MergeSide,
  right: MergeSide,
  notes: MergeNote[],
): {
  files: FileRecord[];
  blobs: Map<string, Uint8Array>;
  deduplicatedFileCount: number;
} {
  const records = new Map<string, FileRecord>();
  const blobs = new Map<string, Uint8Array>();
  let deduplicatedFileCount = 0;

  const ingest = (side: MergeSide) => {
    for (const file of side.manifest.files) {
      const blob = side.blobs.get(file.id);
      if (blob) blobs.set(file.id, blob);
      const existing = records.get(file.id);
      if (!existing) {
        records.set(file.id, file);
      } else {
        // 内容哈希相同即同一附件：重复引用只存一份。
        deduplicatedFileCount += 1;
        if (
          existing.fileName !== file.fileName ||
          existing.sizeBytes !== file.sizeBytes ||
          existing.mediaType !== file.mediaType
        ) {
          notes.push({
            level: 'info',
            message: `同一附件内容（${short(file.id)}）在两个包中文件名或元数据不同，保留“${existing.fileName}”`,
          });
        }
      }
    }
  };
  ingest(left);
  ingest(right);

  return {
    files: Array.from(records.values()).sort((a, b) => a.id.localeCompare(b.id)),
    blobs,
    deduplicatedFileCount,
  };
}

function mergeEvidence(
  left: MergeSide,
  right: MergeSide,
  conflicts: MergeConflict[],
  notes: MergeNote[],
): { evidence: Evidence[]; duplicatedEvidenceCount: number } {
  const result: Evidence[] = [];
  const consumedRight = new Set<string>();
  let duplicatedEvidenceCount = 0;

  for (const leftItem of left.manifest.evidence) {
    const rightItem = right.manifest.evidence.find((candidate) => candidate.id === leftItem.id);
    if (!rightItem) {
      result.push(leftItem);
      continue;
    }
    consumedRight.add(rightItem.id);
    const conflict = detectConflict(leftItem, rightItem);
    if (conflict) {
      // 未裁决前先保留 left 版本作为占位，最终由 applyResolutions 替换。
      conflicts.push(conflict);
      result.push(leftItem);
    } else if (isSameEvidence(leftItem, rightItem)) {
      duplicatedEvidenceCount += 1;
      notes.push({
        level: 'dedup',
        message: `证据“${leftItem.title}”在两个包中完全相同，已按重复引用合并为一条`,
      });
      result.push(leftItem);
    } else {
      // 仅空白字符差异等无冲突场景，仍视为重复证据。
      duplicatedEvidenceCount += 1;
      result.push(leftItem);
    }
  }

  for (const rightItem of right.manifest.evidence) {
    if (!consumedRight.has(rightItem.id)) result.push(rightItem);
  }

  return {
    evidence: result.sort((a, b) => a.createdAt.localeCompare(b.createdAt)),
    duplicatedEvidenceCount,
  };
}

function detectConflict(leftItem: Evidence, rightItem: Evidence): MergeConflict | null {
  const sameText =
    leftItem.title.trim() === rightItem.title.trim() &&
    leftItem.description.trim() === rightItem.description.trim();
  const sameAttachments = sameIdSet(leftItem.attachmentIds, rightItem.attachmentIds);

  if (sameText && sameAttachments) return null;
  if (!sameAttachments) {
    return {
      kind: 'attachments',
      evidenceId: leftItem.id,
      message: `证据“${leftItem.title}”的附件引用集合不一致（当前 ${leftItem.attachmentIds.length} 个 / 导入 ${rightItem.attachmentIds.length} 个）`,
      left: leftItem,
      right: rightItem,
    };
  }
  return {
    kind: 'description',
    evidenceId: leftItem.id,
    message: `证据“${leftItem.title}”的标题或说明文本不一致，需要人工裁决保留哪一版`,
    left: leftItem,
    right: rightItem,
  };
}

function isSameEvidence(leftItem: Evidence, rightItem: Evidence): boolean {
  return (
    leftItem.title === rightItem.title &&
    leftItem.description === rightItem.description &&
    sameIdSet(leftItem.attachmentIds, rightItem.attachmentIds)
  );
}

function sameIdSet(a: string[], b: string[]): boolean {
  if (a.length !== b.length) return false;
  const set = new Set(a);
  return b.every((id) => set.has(id));
}

function buildMergedManifest(
  deviceTabs: Manifest['deviceTabs'],
  files: FileRecord[],
  evidence: Evidence[],
): Manifest {
  const summary: PackageSummary = computeSummary(deviceTabs, files, evidence);
  return {
    schemaVersion: SCHEMA_VERSION,
    packageId: uuid(),
    createdAt: new Date().toISOString(),
    sourceWorkspaceId: 'merged',
    generator: 'offline-evidence-collector/1.0 (merge)',
    deviceTabs,
    files,
    evidence,
    summary,
  };
}

function short(id: string): string {
  return id.length > 12 ? `${id.slice(0, 12)}…` : id;
}
