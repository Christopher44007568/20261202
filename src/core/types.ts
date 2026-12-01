/**
 * 领域模型类型定义。
 * 所有数据均在浏览器本地维护，不涉及任何远程接口。
 */

/** 区域（乡镇 / 村 / 供电片区） */
export interface Region {
  id: string;
  name: string;
  note: string;
  createdAt: number;
}

/** 供电线路 */
export interface Line {
  id: string;
  name: string;
  regionId: string;
  voltage: string;
  /** 软删除标记：删除线路后保留调查记录，线路仅被标记移除 */
  deleted: boolean;
  createdAt: number;
}

/** 受影响设施 */
export interface Facility {
  id: string;
  name: string;
  lineId: string;
  facilityType: string;
  affectedCount: number;
  note: string;
  createdAt: number;
}

/** 停电调查记录 */
export interface Investigation {
  id: string;
  /** 录入时的调查编号，例如 2026-村名-序号 */
  code: string;
  lineId: string;
  /** 录入时线路所属区域的快照，用于检测归属变更冲突 */
  regionSnapshot: { id: string; name: string };
  outageStart: string;
  outageEnd: string;
  cause: string;
  households: number;
  /** 现场处置与恢复情况 */
  action: string;
  recorder: string;
  createdAt: number;
}

/** 本地持久化的完整数据集合 */
export interface Database {
  version: 1;
  regions: Region[];
  lines: Line[];
  facilities: Facility[];
  investigations: Investigation[];
}

/** 冲突种类 */
export type ConflictKind = 'line-deleted' | 'region-changed' | 'region-deleted';

/** 单条调查记录的冲突诊断结果 */
export interface Conflict {
  kind: ConflictKind;
  investigationId: string;
  investigationCode: string;
  /** 冲突摘要所归属的区域 id；区域已删除时为 null（归入“未归属”） */
  regionId: string | null;
  regionName: string;
  detail: string;
}

/** 按区域汇总的统计信息 */
export interface RegionSummary {
  regionId: string;
  regionName: string;
  /** 仅统计未删除线路 */
  lineCount: number;
  /** 已软删除但仍有历史调查挂账的线路数 */
  deletedLineCount: number;
  facilityCount: number;
  affectedFacilityUnits: number;
  investigationCount: number;
  affectedHouseholds: number;
  conflictCount: number;
  conflicts: Conflict[];
}
