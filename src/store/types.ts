import type { AlignmentResult, ChangeoverPreview, ProductionRoute, ScheduleResult } from "../engine/types.ts";

/** 并排对齐的方向。 */
export type DiffDirection = "AtoB" | "BtoA";

/** 应用视图状态。 */
export interface ViewState {
  /** 当前在主区域展示的路线。 */
  activeRouteId: string;
  /** 换线对比方向：A→B 或 B→A。 */
  diffDirection: DiffDirection;
  /** 时间窗预览是否叠加锁定步骤。 */
  previewEnabled: boolean;
  /** 仅显示某一类对齐结果，all 表示全部。 */
  filterKind: "all" | "reusable" | "conflict" | "removed" | "added";
}

/** 一条锁定记录：锁定的是可复用配对（结构等价的左右步骤）。 */
export interface LockEntry {
  pairKey: string;
  leftRouteId: string;
  leftStepId: string;
  rightRouteId: string;
  rightStepId: string;
  /** 锁定时间窗相对来源步骤时间窗的延后分钟数，用于推演换线等待。 */
  offsetMin: number;
  lockedAt: number;
}

/** 以指纹为键的排程缓存，保证撤销后命中缓存、不重算。 */
export type ScheduleCache = Record<string, ScheduleResult>;

export interface AppState {
  routes: Record<string, ProductionRoute>;
  routeOrder: string[];
  view: ViewState;
  locks: LockEntry[];
  alignment: AlignmentResult | null;
  preview: ChangeoverPreview | null;
  scheduleCache: ScheduleCache;
  past: HistorySnapshot[];
  future: HistorySnapshot[];
}

/** 历史快照只保存可编辑的核心状态；缓存属于派生物，不进快照。 */
export interface HistorySnapshot {
  routes: Record<string, ProductionRoute>;
  view: ViewState;
  locks: LockEntry[];
}

export type AppAction =
  | { type: "switchRoute"; routeId: string }
  | { type: "setDiffDirection"; direction: DiffDirection }
  | { type: "togglePreview"; enabled: boolean }
  | { type: "setFilter"; kind: ViewState["filterKind"] }
  | {
      type: "editPredecessor";
      routeId: string;
      stepId: string;
      predecessorId: string;
      include: boolean;
    }
  | { type: "replaceRoute"; route: ProductionRoute }
  | { type: "resetAll" }
  | { type: "toggleLock"; entry: Omit<LockEntry, "lockedAt"> }
  | { type: "setLockOffset"; pairKey: string; offsetMin: number }
  | { type: "clearLocks" }
  | { type: "undo" }
  | { type: "redo" }
  | { type: "hydrate"; state: AppState };
