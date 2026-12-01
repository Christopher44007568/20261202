/**
 * 领域模型与序列化类型定义。
 * 所有数据结构均可 JSON 序列化；文件二进制以 Base64 内嵌于 JSON 包，
 * 或作为 ZIP 包内独立附件条目，清单中以内容哈希做内容寻址。
 */

export const SCHEMA_VERSION = 1;
export const MANIFEST_FILENAME = 'manifest.json';
export const ATTACHMENTS_DIR = 'attachments';

/** 设备标签页（采集来源）。 */
export interface DeviceTab {
  id: string;
  /** 设备名称/标签，例如 "审计专员-笔记本 A"。 */
  name: string;
  createdAt: string;
  notes?: string;
}

/**
 * 内容寻址文件记录。
 * id 即文件字节的 SHA-256 十六进制哈希，同一文件在任意标签页/包中
 * 都共享同一 id，从而天然支持“同一证据的重复引用”去重。
 */
export interface FileRecord {
  id: string;
  fileName: string;
  mediaType: string;
  sizeBytes: number;
  /** SHA-256，等于 id，冗余存放便于人工阅读清单。 */
  sha256: string;
  importedAt: string;
}

/** 一条证据：说明文本 + 一组文件引用 + 来源标签页。 */
export interface Evidence {
  id: string;
  deviceTabId: string;
  title: string;
  /** 证据说明。 */
  description: string;
  /** 附件引用，存放 FileRecord.id（内容哈希）。 */
  attachmentIds: string[];
  createdAt: string;
  updatedAt: string;
}

/** 工作区（编辑态），二进制保存在 IndexedDB 中、不在此结构内。 */
export interface WorkspaceState {
  schemaVersion: number;
  workspaceId: string;
  createdAt: string;
  updatedAt: string;
  deviceTabs: DeviceTab[];
  files: Record<string, FileRecord>;
  evidence: Evidence[];
  activeTabId: string | null;
}

/** 清单中的包级摘要，用于摘要失配检测。 */
export interface PackageSummary {
  deviceTabCount: number;
  evidenceCount: number;
  /** 去重后的附件条目数（按内容哈希）。 */
  attachmentCount: number;
  /** 全部附件字节总和。 */
  totalAttachmentBytes: number;
}

/** 写入包内的清单。 */
export interface Manifest {
  schemaVersion: number;
  packageId: string;
  createdAt: string;
  sourceWorkspaceId: string;
  /** 生成时所用工具名，便于审计。 */
  generator: string;
  deviceTabs: DeviceTab[];
  files: FileRecord[];
  evidence: Evidence[];
  summary: PackageSummary;
}

/** JSON 单文件包格式。 */
export interface EvidencePackage {
  format: 'offline-evidence-package/json';
  manifest: Manifest;
  /** key 为文件内容哈希，value 为 Base64 编码字节。 */
  blobs: Record<string, string>;
}

/** 解析导入结果（ZIP 或 JSON 统一成该形态）。 */
export interface ParsedPackage {
  manifest: Manifest;
  /** key 为文件内容哈希。 */
  blobs: Map<string, Uint8Array>;
}

/** 合并冲突的具体类型。 */
export type ConflictKind =
  | 'description' // 同 id：标题或说明不一致
  | 'attachments'; // 同 id：附件集合不一致

export interface MergeConflict {
  kind: ConflictKind;
  evidenceId: string;
  message: string;
  left: Evidence;
  right: Evidence;
}

/** 合并过程中的去重/差异记录（信息性，不阻断“完整”状态）。 */
export interface MergeNote {
  level: 'dedup' | 'info';
  message: string;
}

export type ConflictResolution = 'left' | 'right';

export interface MergeReport {
  conflicts: MergeConflict[];
  notes: MergeNote[];
  /** 被内容去重的文件哈希数量（同一字节重复引用）。 */
  deduplicatedFileCount: number;
  /** 被识别为完全重复的证据数量。 */
  duplicatedEvidenceCount: number;
}

export interface MergeResult {
  manifest: Manifest;
  blobs: Map<string, Uint8Array>;
  report: MergeReport;
  /** 仍存在未解决冲突时为 false，此时禁止标记为“完整”。 */
  resolved: boolean;
  resolutions: Record<string, ConflictResolution>;
}

/** 校验问题分两类独立报告。 */
export interface MissingAttachment {
  fileId: string;
  fileName: string;
  referencedByEvidence: string[];
  detail: string;
}

export interface SummaryMismatch {
  field: keyof PackageSummary;
  expected: number;
  actual: number;
}

export type PackageStatus = 'complete' | 'incomplete';

export interface ValidationReport {
  status: PackageStatus;
  missingAttachments: MissingAttachment[];
  summaryMismatches: SummaryMismatch[];
  /** 清单内部的其他结构问题。 */
  structuralErrors: string[];
  recomputedSummary: PackageSummary;
}
