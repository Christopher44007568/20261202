export interface ChecklistItem {
  id: string;
  label: string;
  checked: boolean;
  note: string;
}

export type VersionStatus = 'draft' | 'confirmed' | 'superseded';

export interface Version {
  versionNo: number;
  observation: string;
  checklist: ChecklistItem[];
  status: VersionStatus;
  createdAt: string;
  confirmedAt: string | null;
  reopenedAt: string | null;
}

export interface EvidenceRecord {
  id: string;
  evidenceNo: string;
  createdAt: string;
  versions: Version[];
  activeVersion: number;
}

export type OperationAction =
  | 'create'
  | 'edit'
  | 'confirm'
  | 'reopen'
  | 'delete';

export interface OperationEntry {
  id: string;
  at: string;
  recordId: string;
  evidenceNo: string;
  versionNo: number | null;
  action: OperationAction;
  detail: string;
}

export interface PersistedState {
  records: EvidenceRecord[];
  operations: OperationEntry[];
}

export const ACTION_LABELS: Record<OperationAction, string> = {
  create: '新建记录',
  edit: '编辑草稿',
  confirm: '确认锁定',
  reopen: '撤销并重开',
  delete: '删除记录',
};

export const STATUS_LABELS: Record<VersionStatus, string> = {
  draft: '草稿',
  confirmed: '已确认锁定',
  superseded: '已被新版本取代',
};
