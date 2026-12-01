import { idbCommitBatch } from '@/db/database'
import type { ID, PendingChange, StoreName } from '@/types'

export const FLUSH_INTERVAL_MS = 1000
export const LOSS_TOLERANCE_MS = 2000

export interface FlushEvent {
  changedKeys: string[]
  at: number
  changes: PendingChange[]
}

export type FlushListener = (event: FlushEvent) => void

export interface AutoSaveOptions {
  flushIntervalMs?: number
  now?: () => number
  commit?: (changes: PendingChange[]) => Promise<void>
  setIntervalFn?: (handler: () => void, ms: number) => ReturnType<typeof setInterval>
  clearIntervalFn?: (handle: ReturnType<typeof setInterval>) => void
  beforeCommit?: (at: number, changes: PendingChange[]) => PendingChange[]
}

/**
 * 自动保存引擎：
 * - 所有编辑先进入内存态并立即入队
 * - 每隔固定间隔把合并后的变更通过单个 IndexedDB 事务落盘
 * - 事务 oncomplete 后才更新 lastFlushAt，因此断电只会丢失上次落盘之后的输入
 */
export class AutoSaveEngine {
  private readonly intervalMs: number
  private readonly now: () => number
  private readonly commit: (changes: PendingChange[]) => Promise<void>
  private readonly setIntervalFn: (
    handler: () => void,
    ms: number,
  ) => ReturnType<typeof setInterval>
  private readonly clearIntervalFn: (
    handle: ReturnType<typeof setInterval>,
  ) => void
  private readonly beforeCommit?: (at: number, changes: PendingChange[]) => PendingChange[]
  private readonly pending = new Map<string, PendingChange>()
  private timer: ReturnType<typeof setInterval> | null = null
  private flushing: Promise<void> = Promise.resolve()
  private lastFlushAtField = 0
  private listeners = new Set<FlushListener>()

  constructor(options: AutoSaveOptions = {}) {
    this.intervalMs = options.flushIntervalMs ?? FLUSH_INTERVAL_MS
    this.now = options.now ?? Date.now
    this.commit = options.commit ?? idbCommitBatch
    this.setIntervalFn = options.setIntervalFn ?? setInterval
    this.clearIntervalFn = options.clearIntervalFn ?? clearInterval
    this.beforeCommit = options.beforeCommit
  }

  start(): void {
    if (this.timer !== null) {
      return
    }
    this.lastFlushAtField = this.now()
    this.timer = this.setIntervalFn(() => {
      void this.flush()
    }, this.intervalMs)
  }

  stop(): void {
    if (this.timer !== null) {
      this.clearIntervalFn(this.timer)
      this.timer = null
    }
  }

  onChange(listener: FlushListener): () => void {
    this.listeners.add(listener)
    return () => this.listeners.delete(listener)
  }

  enqueue(store: StoreName, key: ID, data: unknown): void {
    this.pending.set(`${store}:${key}`, { store, key, data })
  }

  enqueueDelete(store: StoreName, key: ID): void {
    this.pending.set(`${store}:${key}`, { store, key, deleted: true })
  }

  get pendingCount(): number {
    return this.pending.size
  }

  get lastFlushAt(): number {
    return this.lastFlushAtField
  }

  get isFlushing(): boolean {
    return this.flushing !== Promise.resolve()
  }

  async flush(): Promise<void> {
    if (this.pending.size === 0) {
      this.lastFlushAtField = this.now()
      return
    }
    const changes = [...this.pending.values()]
    const changedKeys = [...this.pending.keys()]
    this.pending.clear()
    const flushedAt = this.now()
    const finalChanges = this.beforeCommit
      ? this.beforeCommit(flushedAt, changes)
      : changes
    this.flushing = this.commit(finalChanges).then(() => {
      this.lastFlushAtField = this.now()
      this.listeners.forEach((listener) => {
        listener({ changedKeys, at: this.lastFlushAtField, changes: finalChanges })
      })
    }).catch((error: unknown) => {
      for (const change of changes) {
        this.pending.set(`${change.store}:${change.key}`, change)
      }
      throw error
    })
    return this.flushing
  }

  /**
   * 模拟断电：不做 flush、不写任何状态，直接终止当前会话。
   * 崩溃时间戳交给 sessionStorage，恢复后用于计算真实丢失窗口。
   */
  simulatePowerLoss(reload: () => void): void {
    this.stop()
    sessionStorage.setItem(
      'crash-simulation',
      JSON.stringify({ crashAt: this.now() }),
    )
    reload()
  }

  dispose(): void {
    this.stop()
    this.listeners.clear()
    this.pending.clear()
  }
}
