import type { SyncOperation } from '@/types'

export interface TransportResult {
  ok: boolean
  error?: string
}

export interface SyncTransport {
  send(operation: SyncOperation): Promise<TransportResult>
}

/**
 * 离线演示用模拟后端：
 * 真实环境中偏远站点无网络，这里仅在显式“开始同步”时被调用，
 * 并支持通过 failNext 制造失败以验证顺序不被打乱。
 */
export class MockTransport implements SyncTransport {
  private failCount = 0
  readonly received: SyncOperation[] = []

  failNext(count = 1): void {
    this.failCount += count
  }

  async send(operation: SyncOperation): Promise<TransportResult> {
    if (this.failCount > 0) {
      this.failCount -= 1
      return { ok: false, error: '模拟后端暂时不可用' }
    }
    this.received.push(operation)
    return { ok: true }
  }
}
