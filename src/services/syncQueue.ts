import type { SyncOperation } from '@/types'

export function sortBySeq(operations: SyncOperation[]): SyncOperation[] {
  return [...operations].sort((a, b) => a.seq - b.seq)
}

/**
 * 按 seq 顺序消费同步队列：
 * 任一操作失败即停止，失败项保留在队首，后续操作不得越过它，
 * 从而保证待同步操作的全局顺序。
 */
export async function drainInOrder(
  operations: SyncOperation[],
  send: (operation: SyncOperation) => Promise<{ ok: boolean; error?: string }>,
): Promise<{ synced: SyncOperation[]; failed: SyncOperation | null; remaining: SyncOperation[] }> {
  const queue = sortBySeq(operations)
  const synced: SyncOperation[] = []
  for (const operation of queue) {
    const result = await send(operation)
    if (!result.ok) {
      const failed: SyncOperation = {
        ...operation,
        status: 'failed',
        error: result.error ?? '同步失败',
        attempts: operation.attempts + 1,
      }
      const remaining = queue.slice(synced.length).map((item, index) =>
        index === 0 ? failed : item,
      )
      return { synced, failed, remaining }
    }
    synced.push(operation)
  }
  return { synced, failed: null, remaining: [] }
}
