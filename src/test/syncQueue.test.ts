import { describe, expect, it } from 'vitest'
import { drainInOrder, sortBySeq } from '@/services/syncQueue'
import type { SyncOperation } from '@/types'

function op(id: string, seq: number): SyncOperation {
  return {
    id,
    seq,
    entity: 'device',
    action: 'create',
    entityId: id,
    payload: {},
    createdAt: seq,
    status: 'queued',
    error: null,
    attempts: 0,
  }
}

describe('同步队列顺序', () => {
  it('按 seq 升序排序，与入队数组顺序无关', () => {
    const sorted = sortBySeq([op('c', 3), op('a', 1), op('b', 2)])
    expect(sorted.map((item) => item.seq)).toEqual([1, 2, 3])
  })

  it('全部成功时按顺序发送并清空', async () => {
    const sent: number[] = []
    const result = await drainInOrder(
      [op('c', 3), op('a', 1), op('b', 2)],
      async (operation) => {
        sent.push(operation.seq)
        return { ok: true }
      },
    )
    expect(sent).toEqual([1, 2, 3])
    expect(result.remaining).toHaveLength(0)
    expect(result.synced).toHaveLength(3)
  })

  it('队首失败时停止，后续操作不得越过失败项', async () => {
    const sent: number[] = []
    const result = await drainInOrder([op('a', 1), op('b', 2), op('c', 3)], async (operation) => {
      sent.push(operation.seq)
      return operation.seq === 2 ? { ok: false, error: 'boom' } : { ok: true }
    })
    expect(sent).toEqual([1, 2])
    expect(result.failed?.seq).toBe(2)
    expect(result.remaining.map((item) => item.seq)).toEqual([2, 3])
    expect(result.remaining[0].status).toBe('failed')
    expect(result.remaining[0].attempts).toBe(1)
  })

  it('重试从失败项继续，保持全局顺序', async () => {
    let failOnce = true
    const queue = [op('a', 1), op('b', 2)]
    const first = await drainInOrder(queue, async (operation) => {
      if (operation.seq === 1 && failOnce) {
        failOnce = false
        return { ok: false, error: 'temporary' }
      }
      return { ok: true }
    })
    expect(first.remaining.map((item) => item.seq)).toEqual([1, 2])

    const second = await drainInOrder(first.remaining, async () => ({ ok: true }))
    expect(second.synced.map((item) => item.seq)).toEqual([1, 2])
  })
})
