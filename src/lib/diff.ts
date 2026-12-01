import type {
  ChangeKind,
  Decision,
  DependencyConflict,
  ScheduleVersion,
  Task,
  TaskChange
} from '../types'
import { deepClone } from './clone'
import { isBefore } from './date'

export interface DiffStats {
  added: number
  removed: number
  moved: number
  conflict: number
  affected: number
}

export interface DiffResult {
  changes: TaskChange[]
  stats: DiffStats
}

const COMPARABLE_FIELDS: Array<keyof Task> = [
  'title',
  'assignee',
  'resource',
  'start',
  'end',
  'dependsOn'
]

export function buildTaskMap(tasks: Task[]): Map<string, Task> {
  const map = new Map<string, Task>()
  for (const task of tasks) {
    if (!map.has(task.id)) map.set(task.id, task)
  }
  return map
}

function changedFieldsOf(oldTask: Task, newTask: Task): Array<keyof Task> {
  return COMPARABLE_FIELDS.filter((field) => {
    const oldValue = oldTask[field]
    const newValue = newTask[field]
    if (Array.isArray(oldValue) && Array.isArray(newValue)) {
      return oldValue.length !== newValue.length || oldValue.some((v, i) => v !== newValue[i])
    }
    return oldValue !== newValue
  })
}

/**
 * 检查单个任务在给定版本中的依赖约束（完成-开始：前置结束不得晚于本任务开始）。
 */
export function findConflicts(task: Task, taskMap: Map<string, Task>): DependencyConflict[] {
  const conflicts: DependencyConflict[] = []
  for (const predecessorId of task.dependsOn) {
    const predecessor = taskMap.get(predecessorId)
    if (!predecessor) {
      conflicts.push({
        predecessorId,
        reason: `前置任务 ${predecessorId} 在该版本中不存在`
      })
      continue
    }
    if (isBefore(task.start, predecessor.end)) {
      conflicts.push({
        predecessorId,
        reason: `开始于 ${task.start}，早于前置「${predecessor.title}」的结束日期 ${predecessor.end}`
      })
    }
  }
  return conflicts
}

/** 构建后继图：predecessor -> 依赖它的任务 id 列表。 */
function buildSuccessorGraph(tasks: Task[]): Map<string, string[]> {
  const graph = new Map<string, string[]>()
  for (const task of tasks) {
    for (const predecessorId of task.dependsOn) {
      const successors = graph.get(predecessorId) ?? []
      successors.push(task.id)
      graph.set(predecessorId, successors)
    }
  }
  return graph
}

/**
 * 计算受依赖传导影响的任务集合：从时间发生变化的种子出发，
 * 沿后继边做传递闭包。种子本身不计入“受影响”。
 */
export function computeAffectedSet(
  oldMap: Map<string, Task>,
  newMap: Map<string, Task>
): Set<string> {
  const seeds = new Set<string>()
  for (const [id, newTask] of newMap) {
    const oldTask = oldMap.get(id)
    if (!oldTask || oldTask.start !== newTask.start || oldTask.end !== newTask.end) {
      seeds.add(id)
    }
  }

  const graph = buildSuccessorGraph([...newMap.values()])
  const affected = new Set<string>()
  const stack = [...seeds]
  while (stack.length > 0) {
    const current = stack.pop()!
    for (const successor of graph.get(current) ?? []) {
      if (!affected.has(successor)) {
        affected.add(successor)
        stack.push(successor)
      }
    }
  }
  for (const seed of seeds) affected.delete(seed)
  return affected
}

/** 该冲突是否在基线版本中就已存在。 */
function wasPreExisting(
  oldTask: Task | null,
  oldMap: Map<string, Task>,
  predecessorId: string
): boolean {
  if (!oldTask) return false
  return findConflicts(oldTask, oldMap).some(
    (conflict) => conflict.predecessorId === predecessorId
  )
}

/**
 * 对比两个排期版本。方向为 baseline -> candidate：
 * candidate 中独有的为 added，baseline 中独有的为 removed，字段不同的为 moved。
 * 冲突只在任务实际违反所在版本的依赖约束时产生。
 */
export function diffVersions(
  baseline: ScheduleVersion,
  candidate: ScheduleVersion
): DiffResult {
  const oldMap = buildTaskMap(baseline.tasks)
  const newMap = buildTaskMap(candidate.tasks)
  const affected = computeAffectedSet(oldMap, newMap)

  const changes: TaskChange[] = []
  const stats: DiffStats = { added: 0, removed: 0, moved: 0, conflict: 0, affected: 0 }

  const pushChange = (change: TaskChange) => {
    changes.push(change)
    if (change.kind === 'added') stats.added += 1
    if (change.kind === 'removed') stats.removed += 1
    if (change.kind === 'moved') stats.moved += 1
    if (change.conflicts.length > 0) stats.conflict += 1
    if (change.dependencyAffected) stats.affected += 1
  }

  for (const [id, newTask] of newMap) {
    const oldTask = oldMap.get(id)
    if (!oldTask) {
      pushChange({
        taskId: id,
        title: newTask.title,
        kind: 'added',
        oldTask: null,
        newTask,
        changedFields: [],
        conflicts: findConflicts(newTask, newMap).map((conflict) => ({
          ...conflict,
          preExisting: false
        })),
        dependencyAffected: false
      })
      continue
    }

    const fields = changedFieldsOf(oldTask, newTask)
    if (fields.length === 0) {
      const conflicts = findConflicts(newTask, newMap).map((conflict) => ({
        ...conflict,
        preExisting: wasPreExisting(oldTask, oldMap, conflict.predecessorId)
      }))
      if (conflicts.length > 0 || affected.has(id)) {
        pushChange({
          taskId: id,
          title: newTask.title,
          kind: 'unchanged',
          oldTask,
          newTask,
          changedFields: [],
          conflicts,
          dependencyAffected: affected.has(id)
        })
      }
      continue
    }

    const kind: ChangeKind = 'moved'
    const conflicts = findConflicts(newTask, newMap).map((conflict) => ({
      ...conflict,
      preExisting: wasPreExisting(oldTask, oldMap, conflict.predecessorId)
    }))
    pushChange({
      taskId: id,
      title: newTask.title,
      kind,
      oldTask,
      newTask,
      changedFields: fields,
      conflicts,
      dependencyAffected: affected.has(id)
    })
  }

  for (const [id, oldTask] of oldMap) {
    if (newMap.has(id)) continue
    pushChange({
      taskId: id,
      title: oldTask.title,
      kind: 'removed',
      oldTask,
      newTask: null,
      changedFields: [],
      conflicts: findConflicts(oldTask, oldMap),
      dependencyAffected: false
    })
  }

  changes.sort((a, b) => a.taskId.localeCompare(b.taskId))
  return { changes, stats }
}

/**
 * 依据审阅决定构建当前工作版本：
 * accept 采用新版本安排，keep/negotiate/未决定保留旧安排。
 * 原始版本保持不可变。
 */
export function buildWorkingVersion(
  baseline: ScheduleVersion,
  candidate: ScheduleVersion,
  decisions: Record<string, Decision>
): ScheduleVersion {
  const newMap = buildTaskMap(candidate.tasks)
  const tasks: Task[] = []

  for (const oldTask of baseline.tasks) {
    if (decisions[oldTask.id] === 'accept') {
      const replacement = newMap.get(oldTask.id)
      if (replacement) tasks.push(deepClone(replacement))
    } else {
      tasks.push(deepClone(oldTask))
    }
  }

  for (const newTask of candidate.tasks) {
    if (decisions[newTask.id] === 'accept' && !baseline.tasks.some((t) => t.id === newTask.id)) {
      tasks.push(deepClone(newTask))
    }
  }

  return {
    id: `working:${baseline.id}->${candidate.id}`,
    name: `工作版本（${baseline.name} 与 ${candidate.name} 审阅中）`,
    createdAt: new Date().toISOString(),
    tasks
  }
}

/** 一项差异是否仍需处理（无冲突的纯提示性受影响行不计入剩余差异）。 */
export function isOutstanding(change: TaskChange): boolean {
  if (change.kind !== 'unchanged') return true
  return change.conflicts.length > 0
}
