import { beforeEach, describe, expect, it } from 'vitest'
import { useReviewStore } from '../src/composables/useReviewStore'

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

describe('useReviewStore 审阅状态', () => {
  beforeEach(() => {
    localStorage.clear()
  })

  it('做出决定后剩余差异收敛，撤销后恢复全部差异且版本不变', () => {
    const store = useReviewStore()
    const initialOutstanding = store.outstandingChanges.length
    expect(initialOutstanding).toBeGreaterThan(0)
    expect(store.remainingCount).toBe(initialOutstanding)

    const firstChange = store.outstandingChanges[0]!
    store.setDecision(firstChange.taskId, 'accept')

    expect(store.decisions[firstChange.taskId]).toBe('accept')
    expect(store.remainingCount).toBe(initialOutstanding - 1)
    expect(store.decidedCount).toBe(1)
    // 默认“剩余差异”视图不再显示已接受项
    expect(store.visibleChanges.map((c) => c.taskId)).not.toContain(firstChange.taskId)

    const versionCount = store.versions.length
    store.undoReview()

    expect(store.session).toBeUndefined()
    expect(store.remainingCount).toBe(initialOutstanding)
    expect(store.versions.length).toBe(versionCount)
  })

  it('冲突过滤视图只返回带冲突的变更', () => {
    const store = useReviewStore()
    store.filter = 'conflict'
    expect(store.visibleChanges.length).toBeGreaterThan(0)
    expect(store.visibleChanges.every((change) => change.conflicts.length > 0)).toBe(true)
  })

  it('同版本对的决定持久化到新 store 实例，模拟刷新后恢复', () => {
    const first = useReviewStore()
    const targetId = first.outstandingChanges[0]!.taskId
    first.setDecision(targetId, 'negotiate')

    const reloaded = useReviewStore()
    expect(reloaded.decisions[targetId]).toBe('negotiate')
  })
})
