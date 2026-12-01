import type { Decision, ReviewSession, ScheduleVersion, Task } from '../types'
import { deepClone } from './clone'
import { seedVersions } from './seed'

const VERSIONS_KEY = 'schedule-reviewer:versions:v1'
const SESSIONS_KEY = 'schedule-reviewer:sessions:v1'

function readJson<T>(key: string, fallback: T): T {
  try {
    const raw = localStorage.getItem(key)
    if (!raw) return fallback
    return JSON.parse(raw) as T
  } catch {
    return fallback
  }
}

function writeJson(key: string, value: unknown): void {
  localStorage.setItem(key, JSON.stringify(value))
}

function uid(prefix: string): string {
  return `${prefix}_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 8)}`
}

// ---------- 版本管理（版本不可变，仅新增/删除/重命名） ----------

export function loadVersions(): ScheduleVersion[] {
  const versions = readJson<ScheduleVersion[] | null>(VERSIONS_KEY, null)
  if (versions && versions.length > 0) return versions
  const seeded = seedVersions()
  writeJson(VERSIONS_KEY, seeded)
  return seeded
}

export function saveVersions(versions: ScheduleVersion[]): void {
  writeJson(VERSIONS_KEY, versions)
}

export function addVersion(
  name: string,
  tasks: Task[],
  existing: ScheduleVersion[]
): ScheduleVersion[] {
  const version: ScheduleVersion = {
    id: uid('ver'),
    name,
    createdAt: new Date().toISOString(),
    tasks: deepClone(tasks)
  }
  const next = [...existing, version]
  saveVersions(next)
  return next
}

export function renameVersion(
  versionId: string,
  name: string,
  existing: ScheduleVersion[]
): ScheduleVersion[] {
  const next = existing.map((version) =>
    version.id === versionId ? { ...version, name } : version
  )
  saveVersions(next)
  return next
}

export function deleteVersion(
  versionId: string,
  existing: ScheduleVersion[]
): ScheduleVersion[] {
  const next = existing.filter((version) => version.id !== versionId)
  saveVersions(next)
  return next
}

// ---------- 审阅会话（决定独立存储，绝不写回版本） ----------

function loadSessions(): ReviewSession[] {
  return readJson<ReviewSession[]>(SESSIONS_KEY, [])
}

function persistSessions(sessions: ReviewSession[]): void {
  writeJson(SESSIONS_KEY, sessions)
}

export function sessionKey(oldVersionId: string, newVersionId: string): string {
  return `${oldVersionId}::${newVersionId}`
}

export function findSession(
  sessions: ReviewSession[],
  oldVersionId: string,
  newVersionId: string
): ReviewSession | undefined {
  return sessions.find(
    (session) =>
      session.oldVersionId === oldVersionId && session.newVersionId === newVersionId
  )
}

export function upsertSession(
  sessions: ReviewSession[],
  oldVersionId: string,
  newVersionId: string,
  decisions: Record<string, Decision>
): ReviewSession[] {
  const now = new Date().toISOString()
  const existing = findSession(sessions, oldVersionId, newVersionId)
  let next: ReviewSession[]
  if (existing) {
    next = sessions.map((session) =>
      session.id === existing.id
      ? { ...session, decisions: deepClone(decisions), updatedAt: now }
        : session
    )
  } else {
    next = [
      ...sessions,
      {
        id: uid('rev'),
        oldVersionId,
        newVersionId,
        decisions: deepClone(decisions),
        createdAt: now,
        updatedAt: now
      }
    ]
  }
  persistSessions(next)
  return next
}

/**
 * 撤销整次审阅：仅清除该版本对对应的会话决定，
 * 不触碰任何版本数据，也不影响其他版本对的会话。
 */
export function discardSession(
  sessions: ReviewSession[],
  oldVersionId: string,
  newVersionId: string
): ReviewSession[] {
  const next = sessions.filter(
    (session) =>
      !(
        session.oldVersionId === oldVersionId &&
        session.newVersionId === newVersionId
      )
  )
  persistSessions(next)
  return next
}

export function loadAllSessions(): ReviewSession[] {
  return loadSessions()
}
