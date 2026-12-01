import { createPinia, setActivePinia } from 'pinia'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { idbGet, idbGetAll, idbGetMeta } from '@/db/database'
import { AutoSaveEngine } from '@/services/autosave'
import { getAutoSaveEngine, setAutoSaveEngineForTest } from '@/services/engine'
import { useInspectionStore } from '@/stores/inspection'
import type { Device, SyncOperation } from '@/types'

function installControlledEngine(startTime = 100_000) {
  const clock = { now: startTime }
  const engine = new AutoSaveEngine({
    flushIntervalMs: 1000,
    now: () => clock.now,
  })
  setAutoSaveEngineForTest(engine)
  return {
    engine,
    advance: (ms: number) => {
      clock.now += ms
    },
  }
}

describe('inspection store 集成', () => {
  beforeEach(() => {
    setActivePinia(createPinia())
    setAutoSaveEngineForTest(new AutoSaveEngine())
  })

  afterEach(() => {
    getAutoSaveEngine().dispose()
  })

  it('首次启动写入种子设备与步骤', async () => {
    const store = useInspectionStore()
    await store.hydrate()
    expect(store.devices.length).toBeGreaterThan(0)
    expect(store.steps.length).toBeGreaterThan(0)

    const persisted = await idbGetAll<Device>('devices')
    expect(persisted.length).toBe(store.devices.length)
  })

  it('编辑先入内存，flush 后从新 store 重载数据不丢失', async () => {
    const store = useInspectionStore()
    await store.hydrate()
    const device = store.saveDevice({
      code: 'PUMP-900',
      name: '离线新增水泵',
      location: '临时点位',
      remark: '',
    })
    store.saveStep({
      deviceId: device.id,
      title: '电压检查',
      detail: '测量输入电压',
      order: 0,
    })
    expect(store.pendingCount).toBeGreaterThan(0)
    await store.flushNow()
    expect(store.pendingCount).toBe(0)

    setActivePinia(createPinia())
    const reloaded = useInspectionStore()
    await reloaded.hydrate()
    const found = reloaded.devices.find((item) => item.id === device.id)
    expect(found?.name).toBe('离线新增水泵')
    expect(reloaded.steps.some((step) => step.deviceId === device.id)).toBe(true)
    expect(reloaded.orderedQueue.map((item) => item.entity)).toContain('device')
  })

  it('同步队列严格按操作发生顺序分配递增 seq', async () => {
    const store = useInspectionStore()
    await store.hydrate()
    const device = store.saveDevice({ code: 'A', name: 'A', location: '', remark: '' })
    const step = store.saveStep({ deviceId: device.id, title: 's1', detail: '', order: 0 })
    store.saveNote({
      stepId: step.id,
      deviceId: device.id,
      description: 'n1',
      severity: 'low',
    })
    await store.flushNow()

    const seqs = store.orderedQueue.map((item) => item.seq)
    expect(seqs).toEqual([...seqs].sort((a, b) => a - b))
    expect(new Set(seqs).size).toBe(seqs.length)

    const persistedSeq = await idbGetMeta<number>('syncSeq')
    expect(persistedSeq).toBe(seqs[seqs.length - 1])
  })

  it('删除设备级联删除步骤、异常，并按顺序记录删除操作', async () => {
    const store = useInspectionStore()
    await store.hydrate()
    const device = store.saveDevice({ code: 'B', name: 'B', location: '', remark: '' })
    const step = store.saveStep({ deviceId: device.id, title: 's', detail: '', order: 0 })
    store.saveNote({
      stepId: step.id,
      deviceId: device.id,
      description: '异常',
      severity: 'high',
    })
    store.deleteDevice(device.id)
    await store.flushNow()

    expect(store.deviceById(device.id)).toBeUndefined()
    expect(store.steps.some((item) => item.deviceId === device.id)).toBe(false)
    expect(store.notes.some((item) => item.deviceId === device.id)).toBe(false)

    setActivePinia(createPinia())
    const reloaded = useInspectionStore()
    await reloaded.hydrate()
    expect(reloaded.deviceById(device.id)).toBeUndefined()
    expect(
      reloaded.syncQueue.some(
        (item: SyncOperation) => item.action === 'delete' && item.entityId === device.id,
      ),
    ).toBe(true)
  })

  it('模拟断电：超过 2 秒前的编辑保留，恢复报告反映真实丢失窗口', async () => {
    const controlled = installControlledEngine(100_000)
    const store = useInspectionStore()
    await store.hydrate()

    await controlled.advance(1000)
    const oldDevice = store.saveDevice({
      code: 'OLD-1',
      name: '断电前 3 秒的编辑',
      location: '',
      remark: '',
    })
    await controlled.advance(1500)
    await store.flushNow()

    await controlled.advance(1500)
    store.saveDevice({ code: 'NEW-1', name: '断电前 500ms 的编辑', location: '', remark: '' })
    const crashAt = 100_000 + 4000
    sessionStorage.setItem('crash-simulation', JSON.stringify({ crashAt }))
    controlled.engine.dispose()

    setActivePinia(createPinia())
    setAutoSaveEngineForTest(new AutoSaveEngine())
    const reloaded = useInspectionStore()
    await reloaded.hydrate()

    expect(reloaded.deviceById(oldDevice.id)?.name).toBe('断电前 3 秒的编辑')
    expect(reloaded.crashReport?.withinTolerance).toBe(true)
    expect(reloaded.crashReport?.gapMs).toBeLessThanOrEqual(2000)
  })

  it('离线状态下 runSync 不发送，恢复在线后按序同步并清空队列', async () => {
    const store = useInspectionStore()
    await store.hydrate()
    store.network.setManualOffline(true)
    const device = store.saveDevice({ code: 'C', name: 'C', location: '', remark: '' })
    await store.flushNow()

    const offlineResult = await store.runSync()
    expect(offlineResult.syncedCount).toBe(0)
    expect(store.orderedQueue.length).toBeGreaterThan(0)

    store.network.setManualOffline(false)
    const onlineResult = await store.runSync()
    expect(onlineResult.failed).toBeNull()
    expect(onlineResult.syncedCount).toBeGreaterThan(0)
    expect(store.orderedQueue).toHaveLength(0)

    const persistedQueue = await idbGetAll<SyncOperation>('syncQueue')
    expect(persistedQueue.filter((item) => item.entityId === device.id)).toHaveLength(0)
  })

  it('同步失败项停留队首并持久化，重试后继续', async () => {
    const store = useInspectionStore()
    await store.hydrate()
    store.saveDevice({ code: 'D1', name: 'D1', location: '', remark: '' })
    store.saveDevice({ code: 'D2', name: 'D2', location: '', remark: '' })
    await store.flushNow()

    store.failNextSync(1)
    const failed = await store.runSync()
    expect(failed.failed?.seq).toBe(store.orderedQueue[0].seq)
    await store.flushNow()

    const persistedFailed = await idbGet<SyncOperation>(
      'syncQueue',
      store.orderedQueue[0].id,
    )
    expect(persistedFailed?.status).toBe('failed')

    const retry = await store.runSync()
    expect(retry.failed).toBeNull()
    expect(store.orderedQueue).toHaveLength(0)
  })

  it('默认自动保存引擎可通过 getter 获取', () => {
    expect(getAutoSaveEngine()).toBeInstanceOf(AutoSaveEngine)
  })
})
