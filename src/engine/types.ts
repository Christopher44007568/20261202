/**
 * 领域模型：生产路线、工序步骤、对齐结果与排程结果。
 * 所有持久化数据均为可 JSON 序列化的普通对象。
 */

/** 阻塞条件：步骤开始执行前必须满足的条件标识。 */
export interface BlockingCondition {
  /** 条件类型，例如 待料 / 首检 / 换模确认。 */
  kind: string;
  /** 条件的具体描述或编码，用于精确比对。 */
  code: string;
}

/** 单道工序步骤。 */
export interface RouteStep {
  /** 路线内唯一标识（匹配时不参与比较，仅用于关系与锁定引用）。 */
  id: string;
  /** 步骤名称，允许在同一路线内重复。 */
  name: string;
  /** 所需设备编码。 */
  equipment: string;
  /** 所需工装/刀具编码集合。 */
  tools: string[];
  /** 所需人员角色集合。 */
  roles: string[];
  /** 阻塞条件集合。 */
  blockers: BlockingCondition[];
  /** 标准作业时长（分钟）。 */
  durationMin: number;
}

/** 一条完整的产品生产路线。 */
export interface ProductionRoute {
  id: string;
  product: string;
  routeName: string;
  /** 数据版本：前置关系等结构变更时递增，用于按需重算。 */
  version: number;
  steps: RouteStep[];
  /** 有向无环图的前置关系：key 为步骤 id，value 为其直接前置步骤 id 列表。 */
  predecessors: Record<string, string[]>;
}

/** 步骤对齐的判定类别。 */
export type AlignmentKind =
  | "reusable"
  | "conflict"
  | "removed"
  | "added";

/** 单个冲突字段的差异描述。 */
export interface FieldDiff {
  field: "equipment" | "tools" | "roles" | "blockers" | "durationMin";
  label: string;
  from: string;
  to: string;
}

/** 一对已对齐的步骤（按设备等结构特征匹配，不依赖名称与 id）。 */
export interface MatchedPair {
  kind: Exclude<AlignmentKind, "removed" | "added">;
  leftId: string;
  rightId: string;
  diffs: FieldDiff[];
  /** 完整结构签名是否一致（一致即可复用）。 */
  identical: boolean;
  /** 名称不参与匹配；同设备配对但名称不一致时置 true，供界面提示顺序/内容交叉。 */
  nameMismatch: boolean;
}

/** 对齐结果：配对 + 两侧未匹配步骤。 */
export interface AlignmentResult {
  pairs: MatchedPair[];
  /** 左路线中被移除（右路线无对应）的步骤 id。 */
  removedLeftIds: string[];
  /** 右路线中新增（左路线无对应）的步骤 id。 */
  addedRightIds: string[];
  /** 用于检测缓存失效的输入指纹。 */
  fingerprint: string;
}

/** 单步排程后的时间窗。 */
export interface ScheduledStep {
  stepId: string;
  startMin: number;
  endMin: number;
  /** 是否来自锁定（沿用左路线时间窗）。 */
  pinned: boolean;
}

/** 设备资源占用记录。 */
export interface ResourceUsage {
  equipment: string;
  stepId: string;
  startMin: number;
  endMin: number;
}

/** 整条路线的排程结果。 */
export interface ScheduleResult {
  routeId: string;
  /** 基于哪个数据版本计算。 */
  version: number;
  makespanMin: number;
  steps: ScheduledStep[];
  equipmentUsage: ResourceUsage[];
  /** 计算时引擎被实际调用的次数（演示按需重算用）。 */
  recomputeCount: number;
  /** 拓扑约束冲突（理论上 DAG 校验通过后为空）。 */
  warnings: string[];
  fingerprint: string;
}

/** 换线预览：在目标路线上叠加锁定步骤后的推演结果。 */
export interface ChangeoverPreview {
  targetRouteId: string;
  /** 目标路线自身的常规排程。 */
  baseline: ScheduleResult;
  /** 应用锁定步骤后的排程。 */
  projected: ScheduleResult;
  /** 因锁定而被推迟的步骤 id。 */
  delayedStepIds: string[];
  /** 换线导致的工期变化（分钟，正值表示变慢）。 */
  deltaMakespanMin: number;
  lockedStepIds: string[];
}
