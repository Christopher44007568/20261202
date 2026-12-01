/**
 * 核心领域模型。
 * 所有数据仅保存在浏览器本地（localStorage），不依赖任何后端接口。
 */

/** 样本状态：未分配 / 已分配 / 待决队列 / 已锁定 */
export type SampleStatus = 'unassigned' | 'assigned' | 'pending' | 'locked';

/** 进入待决队列的原因 */
export type PendingReason =
  | 'duplicate' // 重复分配：同一样本被分给了不同调查员（跨标签页或合并交接包）
  | 'quota' // 配额超额：分层样本数超过配额
  | 'manual'; // 人工移入

export interface Investigator {
  id: string;
  name: string;
  active: boolean;
}

export interface Stratum {
  id: string;
  name: string;
  /** 该层允许分配的样本总数上限 */
  quota: number;
}

export interface Sample {
  id: string;
  /** 业务编号，同一批数据内唯一 */
  code: string;
  stratumId: string;
  /** 当前归属的调查员 id；null 表示未分配或待决 */
  investigatorId: string | null;
  status: SampleStatus;
  /** 乐观锁版本号，每次成功修改 +1，用于跨标签页 CAS 冲突检测 */
  version: number;
  /** 锁定该样本的会话 id；锁定后其他会话不可修改 */
  lockedBy: string | null;
  /** 锁定时间，用于判定过期锁（会话异常关闭） */
  lockedAt: number | null;
  pendingReason: PendingReason | null;
  /** 冲突时记录竞争方的调查员/会话信息，便于界面展示 */
  conflictNote: string | null;
  updatedAt: number;
}

/** 待决队列条目（由样本派生，便于单独展示） */
export interface PendingItem {
  sampleId: string;
  reason: PendingReason;
  note: string | null;
  createdAt: number;
}

/** 冲突记录 */
export interface ConflictRecord {
  id: string;
  sampleId: string;
  sampleCode: string;
  stratumId: string;
  /** 已落库的分配 */
  existingInvestigatorId: string | null;
  /** 被拒绝的竞争分配 */
  competingInvestigatorId: string | null;
  sessionId: string;
  message: string;
  createdAt: number;
  resolved: boolean;
}

/** 交接包：用于离线导出 / 导入合并 */
export interface HandoffPackage {
  format: 'sampling-handoff';
  packageVersion: 1;
  exportedAt: number;
  exportedBy: string;
  investigators: Investigator[];
  strata: Stratum[];
  samples: Sample[];
}

/** 交接包合并结果 */
export interface MergeReport {
  importedSamples: number;
  merged: number;
  conflicts: { sampleCode: string; message: string }[];
  quotaExceeded: { stratumName: string; count: number }[];
}

/** 持久化到 localStorage 的完整状态 */
export interface AppState {
  investigators: Investigator[];
  strata: Stratum[];
  samples: Sample[];
  conflicts: ConflictRecord[];
  sessionId: string;
}
