import { describe, expect, it, vi } from 'vitest'
import { AutoSaveEngine } from '@/services/autosave'
import type { PendingChange } from '@/types'

describe('AutoSaveEngine', () => {
  it('合并同一对象的多次编辑，仅落盘最新值', async () => {
    const committed: PendingChange[] = []
    const engine = new AutoSaveEngine({
      commit: async (changes) => { committed.push(...changes) },
    })
    engine.enqueue('devices', 'd1', { name: 'v1' })
    engine.enqueue('devices', 'd1', { name: 'v2' })
    engine.enqueue('devices', 'd1', { name: 'v3' })
    await engine.flush()

    expect(committed).toHaveLength(1)
    expect(committed[0].data).toEqual({ name: 'v3' })
  })

  it('删除操作覆盖先前的更新', async () => {
    const committed: PendingChange[] = []
    const engine = new AutoSaveEngine({
      commit: async (changes) => { committed.push(...changes) },
    })
    engine.enqueue('notes', 'n1', { description: 'x' })
    engine.enqueueDelete('notes', 'n1')
    await engine.flush()

    expect(committed).toEqual([{ store: 'notes', key: 'n1', deleted: true }])
  })

  it('落盘失败时变更重新入队，下一次 flush 重试', async () => {
    let shouldFail = true
    const engine = new AutoSaveEngine({
      commit: async () => {
        if (shouldFail) {
          throw new Error('disk error')
        }
      },
    })
    engine.enqueue('steps', 's1', { title: 'a' })
    await expect(engine.flush()).rejects.toThrow('disk error')
    expect(engine.pendingCount).toBe(1)

    shouldFail = false
    await engine.flush()
    expect(engine.pendingCount).toBe(0)
  })

  it('固定间隔刷盘：断电最多丢失一个间隔内的输入，满足 2 秒约束', async () => {
    vi.useFakeTimers()
    let clock = 10_000
    const flushEvents: number[] = []
    const engine = new AutoSaveEngine({
      flushIntervalMs: 1000,
      now: () => clock,
      commit: async () => { flushEvents.push(clock) },
    })
    engine.start()

    clock = 10_500
    engine.enqueue('devices', 'd1', { name: '较早的编辑' })
    clock = 11_000
    await vi.advanceTimersByTimeAsync(0)
    await vi.advanceTimersByTimeAsync(1000)
    expect(engine.lastFlushAt).toBe(11_000)

    clock = 11_800
    engine.enqueue('devices', 'd2', { name: '断电前 800ms 的编辑' })
    engine.simulatePowerLoss(() => {})

    const gap = clock - engine.lastFlushAt
    expect(gap).toBe(800)
    expect(gap).toBeLessThanOrEqual(2000)
    engine.dispose()
    vi.useRealTimers()
  })

  it('beforeCommit 钩子把元数据并入同一落盘事务', async () => {
    const committed: PendingChange[] = []
    let hookAt = 0
    const engine = new AutoSaveEngine({
      commit: async (changes) => {
        committed.push(...changes)
      },
      beforeCommit: (at, changes) => {
        hookAt = at
        return [
        ...changes,
        { store: 'meta' as const, key: 'lastFlushAt', data: { key: 'lastFlushAt', value: at } },
        ]
      },
    })
    engine.enqueue('devices', 'd1', { name: 'x' })
    await engine.flush()

    expect(committed).toHaveLength(2)
    expect(committed[1].store).toBe('meta')
    expect(committed[1].data).toEqual({
      key: 'lastFlushAt',
      value: hookAt,
    })
    expect(engine.lastFlushAt).toBeGreaterThanOrEqual(hookAt)
  })
})
