import { PEOPLE } from '../data/seed'
import type { Person, ResearchTask, StageId } from '../types'

const UNKNOWN_PERSON: Person = {
  id: 'unknown',
  name: '未分配',
  initials: '?',
  role: '待指派',
  color: '#8a887f',
}

export const getPerson = (personId: string): Person =>
  PEOPLE.find((person) => person.id === personId) ?? UNKNOWN_PERSON

export const tasksInStage = (
  tasks: ResearchTask[],
  stage: StageId,
): ResearchTask[] => tasks.filter((task) => task.stage === stage)

export const getDependents = (
  tasks: ResearchTask[],
  taskId: string,
): ResearchTask[] =>
  tasks.filter((task) => task.dependsOn.includes(taskId))

export const getDependencies = (
  tasks: ResearchTask[],
  task: ResearchTask,
): ResearchTask[] =>
  task.dependsOn
    .map((taskId) => tasks.find((candidate) => candidate.id === taskId))
    .filter((candidate): candidate is ResearchTask => Boolean(candidate))

const transitivelyDependsOn = (
  tasks: ResearchTask[],
  startId: string,
  targetId: string,
  visited = new Set<string>(),
): boolean => {
  if (startId === targetId) return true
  if (visited.has(startId)) return false
  visited.add(startId)

  const current = tasks.find((task) => task.id === startId)
  if (!current) return false

  return current.dependsOn.some((dependencyId) =>
    transitivelyDependsOn(tasks, dependencyId, targetId, visited),
  )
}

export const wouldCreateCycle = (
  tasks: ResearchTask[],
  taskId: string,
  dependencyId: string,
): boolean => transitivelyDependsOn(tasks, dependencyId, taskId)

export const moveTask = (
  tasks: ResearchTask[],
  taskId: string,
  toStage: StageId,
  beforeId: string | null,
): ResearchTask[] => {
  if (beforeId === taskId) return tasks

  const moving = tasks.find((task) => task.id === taskId)
  if (!moving) return tasks

  const remaining = tasks.filter((task) => task.id !== taskId)
  let insertAt = -1

  if (beforeId) {
    insertAt = remaining.findIndex((task) => task.id === beforeId)
  }

  if (insertAt < 0) {
    const lastInStage = remaining.reduce(
      (lastIndex, task, index) => (task.stage === toStage ? index : lastIndex),
      -1,
    )
    insertAt = lastInStage >= 0 ? lastInStage + 1 : remaining.length
  }

  const next = [...remaining]
  next.splice(insertAt, 0, { ...moving, stage: toStage })
  return next
}

export const formatSavedTime = (date: Date): string =>
  new Intl.DateTimeFormat('zh-CN', {
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
    hour12: false,
  }).format(date)

export const noteIsDirty = (task: ResearchTask): boolean =>
  task.noteDraft !== task.note
