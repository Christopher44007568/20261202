/** 一条排期任务（甘特图中的一个工作项）。 */
export interface Task {
  /** 任务唯一标识，跨版本用于匹配同一项。 */
  id: string
  /** 任务标题。 */
  title: string
  /** 负责人。 */
  assignee: string
  /** 占用的资源（如设备、会议室、预算池）。 */
  resource: string
  /** ISO 日期字符串，如 2026-12-01。 */
  start: string
  /** ISO 日期字符串，如 2026-12-05。 */
  end: string
  /** 前置任务 id 列表：本任务开始不得早于任一前置任务结束。 */
  dependsOn: string[]
}

/** 一个不可变的本地排期版本。 */
export interface ScheduleVersion {
  id: string
  name: string
  createdAt: string
  tasks: Task[]
}

/** 变更分类。 */
export type ChangeKind = 'added' | 'removed' | 'moved' | 'unchanged'

/** 依赖冲突信息。 */
export interface DependencyConflict {
  /** 被违反的前置任务 id。 */
  predecessorId: string
  reason: string
  /** true 表示该约束在旧版本中已被违反，并非本次变更新引入。 */
  preExisting?: boolean
}

/** 两个版本之间单条任务的差异。 */
export interface TaskChange {
  taskId: string
  title: string
  kind: ChangeKind
  oldTask: Task | null
  newTask: Task | null
  /** 逐字段变化的字段名。 */
  changedFields: Array<keyof Task>
  /** 依赖约束冲突（仅在新版本/当前工作版本中实际违反时存在）。 */
  conflicts: DependencyConflict[]
  /** 是否为依赖链传导导致的受影响项。 */
  dependencyAffected: boolean
}

/** 审阅决定。 */
export type Decision = 'accept' | 'keep' | 'negotiate'

export type ReviewStatus = Decision | 'pending'

/** 一次审阅会话；版本数据不可变，决定独立存储。 */
export interface ReviewSession {
  id: string
  oldVersionId: string
  newVersionId: string
  /** key 为任务 id。 */
  decisions: Record<string, Decision>
  createdAt: string
  updatedAt: string
}

/** 过滤视图。 */
export type FilterKey = 'remaining' | 'all' | 'conflict'
