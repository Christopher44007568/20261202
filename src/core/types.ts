export type ViewId = 'chain' | 'conflicts' | 'packages';

export type TransferStatus = 'verified' | 'pending' | 'exception';

export type ConflictKind =
  | 'missing_handover'
  | 'custody_overlap'
  | 'time_order'
  | 'duplicate_record';

export type ConflictSeverity = 'critical' | 'warning';

export interface Sample {
  id: string;
  code: string;
  name: string;
  category: string;
  specimenType: string;
  origin: string;
  collectedAt: string;
  maxCustodyHours: number;
  temperature: string;
  volume: string;
  tags: string[];
}

export interface TransferRecord {
  id: string;
  sampleId: string;
  sequence: number;
  custodian: string;
  organization: string;
  occurredAt: string;
  location: string;
  status: TransferStatus;
  note: string;
  sourcePackageId: string;
  updatedAt: string;
}

export interface Workspace {
  version: 1;
  name: string;
  updatedAt: string;
  samples: Sample[];
  records: TransferRecord[];
}

export interface ConflictWindow {
  start: string;
  end?: string;
}

export interface ChainConflict {
  id: string;
  kind: ConflictKind;
  severity: ConflictSeverity;
  sampleId: string;
  sampleCode: string;
  sampleName: string;
  recordIds: string[];
  sequenceNumbers: number[];
  title: string;
  message: string;
  window?: ConflictWindow;
  sourcePackageIds: string[];
}

export interface RecordAudit {
  state: 'clear' | 'warning' | 'critical';
  conflictIds: string[];
}

export interface SampleValidation {
  sampleId: string;
  conflicts: ChainConflict[];
  audit: Record<string, RecordAudit>;
  health: number;
  status: 'healthy' | 'warning' | 'critical';
}

export interface ValidationStats {
  sampleCount: number;
  recordCount: number;
  conflictCount: number;
  criticalCount: number;
  warningCount: number;
  affectedSamples: number;
  pendingCount: number;
  complianceRate: number;
}

export interface ValidationResult {
  sampleValidations: Record<string, SampleValidation>;
  conflicts: ChainConflict[];
  stats: ValidationStats;
}

export interface PackageIntegrity {
  conflictCount: number;
  criticalCount: number;
  warningCount: number;
  recordCount: number;
  sampleCount: number;
  complianceRate: number;
}

export interface HandoverPackage {
  schema: 'sample-chain-package/v1';
  id: string;
  name: string;
  createdAt: string;
  createdBy: string;
  notes: string;
  coverage: {
    start: string;
    end: string;
  };
  sampleIds: string[];
  samples: Sample[];
  records: TransferRecord[];
  integrity: PackageIntegrity;
  parentPackageIds?: string[];
}

export interface MergeResult {
  package: HandoverPackage;
  workspace: Workspace;
  validation: ValidationResult;
  addedRecordCount: number;
  addedSampleCount: number;
}

export const STATUS_META: Record<
  TransferStatus,
  { label: string; tone: 'green' | 'amber' | 'red' }
> = {
  verified: { label: '已核验', tone: 'green' },
  pending: { label: '待接收', tone: 'amber' },
  exception: { label: '异常', tone: 'red' },
};

export const CONFLICT_META: Record<
  ConflictKind,
  { label: string; short: string; icon: string }
> = {
  missing_handover: { label: '缺失交接', short: '缺口', icon: 'gap' },
  custody_overlap: { label: '多保管人', short: '重叠', icon: 'users' },
  time_order: { label: '时间顺序冲突', short: '逆序', icon: 'clock' },
  duplicate_record: { label: '重复记录', short: '重复', icon: 'copy' },
};
