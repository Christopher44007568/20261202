import { beforeEach, describe, expect, it } from 'vitest'
import type { Decision, ReviewSession, ScheduleVersion } from '../src/types'
import {
  addVersion,
  deleteVersion,
  discardSession,
  findSession,
  loadAllSessions,
  loadVersions,
  upsertSession
} from '../src/lib/storage'

class MemoryStorage {
  private map = new Map<string, string>()

  getItem(key: string): string | null {
    return this.map.has(key) ? this.map.get(key)! : null
  }

  setItem(key: string, value: string): void {
    this.map.set(key, value)
  }

  removeItem(key: string): void {
    this.map.delete(key)
  }

  clear(): void {
    this.map.clear()
  }
}

Object.defineProperty(globalThis, 'localStorage', {
  value: new MemoryStorage(),
  configurable: true
})

function decisionMap(value: Array<[string, Decision]>): Record<string, Decision> {
  return Object.fromEntries(value)
}

describe('本地版本与审阅会话', () => {
  beforeEach(() => {
    localStorage.clear()
  })

  it('首次加载写入种子版本', () => {
    const versions = loadVersions()
    expect(versions.length).toBe(2)
    expect(versions[0]?.tasks.length).toBeGreaterThan(0)
  })

  it('审阅决定按版本对独立存储，同一版本对更新而非重复创建', () => {
    let sessions = upsertSession([], 'v1', 'v2', decisionMap([['A', 'accept']]))
    sessions = upsertSession(sessions, 'v1', 'v2', decisionMap([['A', 'keep'], ['B', 'negotiate']]))

    expect(sessions).toHaveLength(1)
    expect(sessions[0]?.decisions).toEqual({ A: 'keep', B: 'negotiate' })

    const other = upsertSession(sessions, 'v1', 'v3', decisionMap([['C', 'accept']]))
    expect(other).toHaveLength(2)
    expect(findSession(other, 'v1', 'v3')?.decisions.C).toBe('accept')
  })

  it('撤销整次审阅只删除当前版本对的会话，其他会话与版本均保留', () => {
    const versions = loadVersions()
    const beforeVersions: ScheduleVersion[] = structuredClone(versions)

    let sessions: ReviewSession[] = []
    sessions = upsertSession(sessions, 'v1', 'v2', decisionMap([['A', 'accept']]))
    sessions = upsertSession(sessions, 'v1', 'v3', decisionMap([['B', 'keep']]))

    sessions = discardSession(sessions, 'v1', 'v2')

    expect(findSession(sessions, 'v1', 'v2')).toBeUndefined()
    expect(findSession(sessions, 'v1', 'v3')).toBeDefined()
    expect(loadVersions()).toEqual(beforeVersions)
    expect(loadAllSessions()).toHaveLength(1)
  })

  it('删除版本不修改其余版本的任务数据', () => {
    const versions = loadVersions()
    const snapshot = structuredClone(versions[1])
    const next = deleteVersion(versions[0]!.id, versions)

    expect(next).toHaveLength(1)
    expect(next[0]).toEqual(snapshot)
  })

  it('新增版本独立保存且不改动既有版本', () => {
    const versions = loadVersions()
    const snapshot = structuredClone(versions)
    const next = addVersion(
      '手动版本',
      [
        {
          id: 'X-1',
          title: '新任务',
          assignee: '测试',
          resource: '设备',
          start: '2026-12-01',
          end: '2026-12-02',
          dependsOn: []
        }
      ],
      versions
    )

    expect(next).toHaveLength(3)
    expect(next.slice(0, 2)).toEqual(snapshot)
  })
})
