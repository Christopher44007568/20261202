import { STORAGE_KEY, createSeedState } from '../data/seed'
import type { BoardState, Priority, ResearchTask, StageId } from '../types'
import { STAGES } from '../data/seed'

const STAGE_IDS = new Set<StageId>(STAGES.map((stage) => stage.id))
const PRIORITY_IDS = new Set<Priority>(['high', 'medium', 'low'])

export interface LoadResult {
  state: BoardState
  restored: boolean
  error: boolean
}

const isRecord = (value: unknown): value is Record<string, unknown> =>
  typeof value === 'object' && value !== null

const normalizeTask = (value: unknown): ResearchTask | null => {
  if (!isRecord(value)) return null

  const {
    id,
    code,
    title,
    summary,
    stage,
    assigneeId,
    priority,
    due,
    dependsOn,
    note,
    noteDraft,
    createdAt,
  } = value

  if (
    typeof id !== 'string' ||
    typeof code !== 'string' ||
    typeof title !== 'string' ||
    typeof stage !== 'string' ||
    !STAGE_IDS.has(stage as StageId) ||
    typeof assigneeId !== 'string' ||
    typeof priority !== 'string' ||
    !PRIORITY_IDS.has(priority as Priority)
  ) {
    return null
  }

  return {
    id,
    code,
    title,
    summary: typeof summary === 'string' ? summary : '',
    stage: stage as StageId,
    assigneeId,
    priority: priority as Priority,
    due: typeof due === 'string' ? due : '待排期',
    dependsOn: Array.isArray(dependsOn)
      ? dependsOn.filter((item): item is string => typeof item === 'string')
      : [],
    note: typeof note === 'string' ? note : '',
    noteDraft:
      typeof noteDraft === 'string'
        ? noteDraft
        : typeof note === 'string'
          ? note
          : '',
    createdAt:
      typeof createdAt === 'string' ? createdAt : '2026-11-28T09:00:00.000Z',
  }
}

export const loadBoard = (): LoadResult => {
  try {
    const raw = localStorage.getItem(STORAGE_KEY)
    if (!raw) {
      return { state: createSeedState(), restored: false, error: false }
    }

    const parsed: unknown = JSON.parse(raw)
    if (!isRecord(parsed) || parsed.version !== 1 || !Array.isArray(parsed.tasks)) {
      return { state: createSeedState(), restored: false, error: true }
    }

    const seen = new Set<string>()
    const tasks = parsed.tasks
      .map(normalizeTask)
      .filter((item): item is ResearchTask => {
        if (!item || seen.has(item.id)) return false
        seen.add(item.id)
        return true
      })

    if (tasks.length === 0) {
      return { state: createSeedState(), restored: false, error: true }
    }

    const existingIds = new Set(tasks.map((item) => item.id))
    for (const item of tasks) {
      item.dependsOn = item.dependsOn.filter(
        (dependencyId) => dependencyId !== item.id && existingIds.has(dependencyId),
      )
    }

    return {
      state: { version: 1, tasks },
      restored: true,
      error: false,
    }
  } catch {
    return { state: createSeedState(), restored: false, error: true }
  }
}

export const saveBoard = (state: BoardState): boolean => {
  try {
    localStorage.setItem(
      STORAGE_KEY,
      JSON.stringify({
        version: 1,
        tasks: state.tasks,
      } satisfies BoardState),
    )
    return true
  } catch {
    return false
  }
}

export const clearSavedBoard = (): void => {
  try {
    localStorage.removeItem(STORAGE_KEY)
  } catch {
    // Storage can be unavailable in hardened browser modes; the UI remains usable.
  }
}
