import { SCHEMA_VERSION, STORAGE_KEY, buildSeedState } from '../data/seed'
import type { WorkspaceState } from '../types'

export interface LoadResult {
  state: WorkspaceState
  restored: boolean
  error?: string
}

function isValidState(value: unknown): value is WorkspaceState {
  if (!value || typeof value !== 'object') return false
  const candidate = value as Partial<WorkspaceState>
  return (
    candidate.schemaVersion === SCHEMA_VERSION &&
    Array.isArray(candidate.batches) &&
    Array.isArray(candidate.applications) &&
    Array.isArray(candidate.rules) &&
    typeof candidate.reviews === 'object' &&
    candidate.reviewer !== undefined &&
    candidate.ui !== undefined
  )
}

/** 从 localStorage 恢复工作区；任何损坏/版本不符都回退到种子数据 */
export function loadState(): LoadResult {
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY)
    if (!raw) return { state: buildSeedState(), restored: false }
    const parsed: unknown = JSON.parse(raw)
    if (isValidState(parsed)) return { state: parsed, restored: true }
    return { state: buildSeedState(), restored: false, error: '本地数据版本不兼容，已重建演示数据' }
  } catch (error) {
    return {
      state: buildSeedState(),
      restored: false,
      error: error instanceof Error ? `本地数据读取失败：${error.message}` : '本地数据读取失败，已重建演示数据'
    }
  }
}

export function persistState(state: WorkspaceState): void {
  try {
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(state))
  } catch (error) {
    console.error('[workspace] 持久化失败', error)
  }
}

export function readStoredUpdatedAt(): string | null {
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY)
    if (!raw) return null
    const parsed = JSON.parse(raw) as WorkspaceState
    return parsed.meta?.updatedAt ?? null
  } catch {
    return null
  }
}

export function readStoredState(): WorkspaceState | null {
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY)
    if (!raw) return null
    const parsed: unknown = JSON.parse(raw)
    return isValidState(parsed) ? parsed : null
  } catch {
    return null
  }
}

export function downloadBackup(state: WorkspaceState): void {
  const blob = new Blob([JSON.stringify(state, null, 2)], { type: 'application/json;charset=utf-8' })
  const url = URL.createObjectURL(blob)
  const anchor = document.createElement('a')
  const stamp = new Date().toISOString().slice(0, 19).replace(/[:T]/g, '-')
  anchor.href = url
  anchor.download = `fund-review-backup-${stamp}.json`
  document.body.appendChild(anchor)
  anchor.click()
  anchor.remove()
  URL.revokeObjectURL(url)
}
