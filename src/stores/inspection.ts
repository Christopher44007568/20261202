import { defineStore } from 'pinia'
import { computed, ref } from 'vue'
import {
  idbCommitBatch,
  idbGetAll,
  idbGetMeta,
} from '@/db/database'
import { seedDevices, seedNotes, seedSteps } from '@/data/seed'
import { getAutoSaveEngine } from '@/services/engine'
import { useNetwork } from '@/services/network'
import { drainInOrder, sortBySeq } from '@/services/syncQueue'
import { MockTransport } from '@/services/transport'
import type {
  AbnormalNote,
  CrashReport,
  Device,
  ID,
  InspectionStep,
  Severity,
  SyncAction,
  SyncEntityType,
  SyncOperation,
} from '@/types'
import { createId } from '@/utils/id'

const META_SEQ = 'syncSeq'
const META_LAST_FLUSH = 'lastFlushAt'
const CRASH_KEY = 'crash-simulation'

export const useInspectionStore = defineStore('inspection', () => {
  const devices = ref<Device[]>([])
  const steps = ref<InspectionStep[]>([])
  const notes = ref<AbnormalNote[]>([])
  const syncQueue = ref<SyncOperation[]>([])
  const seqCounter = ref(0)
  const ready = ref(false)
  const syncing = ref(false)
  const lastSyncAt = ref<number | null>(null)
  const lastFlushAt = ref(0)
  const pendingCount = ref(0)
  const crashReport = ref<CrashReport | null>(null)
  const showRecoveryModal = ref(false)
  const syncMessage = ref<string | null>(null)

  const network = useNetwork()
  const transport = new MockTransport()

  const orderedQueue = computed(() => sortBySeq(syncQueue.value))
  const pendingCountQueue = computed(
    () => syncQueue.value.filter((item) => item.status !== 'syncing').length,
  )
  const hasFailedOperation = computed(() =>
    syncQueue.value.some((item) => item.status === 'failed'),
  )

  function stepsOfDevice(deviceId: ID): InspectionStep[] {
    return steps.value
      .filter((step) => step.deviceId === deviceId)
      .sort((a, b) => a.order - b.order)
  }

  function notesOfStep(stepId: ID): AbnormalNote[] {
    return notes.value
      .filter((note) => note.stepId === stepId)
      .sort((a, b) => a.createdAt - b.createdAt)
  }

  function deviceById(deviceId: ID): Device | undefined {
    return devices.value.find((device) => device.id === deviceId)
  }

  function persist(
    store: 'devices' | 'steps' | 'notes' | 'syncQueue' | 'meta',
    key: ID,
    data: unknown,
  ): void {
    getAutoSaveEngine().enqueue(store, key, data)
    pendingCount.value = getAutoSaveEngine().pendingCount
  }

  function persistDelete(
    store: 'devices' | 'steps' | 'notes' | 'syncQueue',
    key: ID,
  ): void {
    getAutoSaveEngine().enqueueDelete(store, key)
    pendingCount.value = getAutoSaveEngine().pendingCount
  }

  function nextSeq(): number {
    seqCounter.value += 1
    persist('meta', META_SEQ, { key: META_SEQ, value: seqCounter.value })
    return seqCounter.value
  }

  function enqueueSync(
    entity: SyncEntityType,
    action: SyncAction,
    entityId: ID,
    payload: unknown,
  ): void {
    const operation: SyncOperation = {
      id: createId('sync'),
      seq: nextSeq(),
      entity,
      action,
      entityId,
      payload,
      createdAt: Date.now(),
      status: 'queued',
      error: null,
      attempts: 0,
    }
    syncQueue.value.push(operation)
    persist('syncQueue', operation.id, operation)
  }

  async function hydrate(): Promise<void> {
    const [
      storedDevices,
      storedSteps,
      storedNotes,
      storedQueue,
      storedSeq,
      storedFlush,
    ] = await Promise.all([
      idbGetAll<Device>('devices'),
      idbGetAll<InspectionStep>('steps'),
      idbGetAll<AbnormalNote>('notes'),
      idbGetAll<SyncOperation>('syncQueue'),
      idbGetMeta<number>(META_SEQ),
      idbGetMeta<number>(META_LAST_FLUSH),
    ])

    if (storedDevices.length === 0 && storedSteps.length === 0) {
      await seedInitialData()
    } else {
      devices.value = storedDevices
      steps.value = storedSteps
      notes.value = storedNotes
      syncQueue.value = storedQueue
    }
    seqCounter.value = storedSeq ?? 0
    lastFlushAt.value = storedFlush ?? Date.now()
    handleCrashRecovery()
    ready.value = true
    startAutoSave()
  }

  async function seedInitialData(): Promise<void> {
    devices.value = [...seedDevices]
    steps.value = [...seedSteps]
    notes.value = [...seedNotes]
    await idbCommitBatch([
      ...seedDevices.map((device) => ({
        store: 'devices' as const,
        key: device.id,
        data: device,
      })),
      ...seedSteps.map((step) => ({
        store: 'steps' as const,
        key: step.id,
        data: step,
      })),
    ])
  }

  function handleCrashRecovery(): void {
    const raw = sessionStorage.getItem(CRASH_KEY)
    if (!raw) {
      return
    }
    sessionStorage.removeItem(CRASH_KEY)
    try {
      const { crashAt } = JSON.parse(raw) as { crashAt: number }
      const gapMs = Math.max(0, crashAt - lastFlushAt.value)
      crashReport.value = {
        crashAt,
        lastFlushAt: lastFlushAt.value,
        gapMs,
        withinTolerance: gapMs <= 2000,
      }
      showRecoveryModal.value = true
    } catch {
      crashReport.value = null
    }
  }

  function startAutoSave(): void {
    const engine = getAutoSaveEngine()
    engine.onChange((event) => {
      lastFlushAt.value = event.at
      pendingCount.value = engine.pendingCount
    })
    engine.start()
  }

  function dismissRecoveryModal(): void {
    showRecoveryModal.value = false
  }

  function simulatePowerLoss(): void {
    getAutoSaveEngine().simulatePowerLoss(() => window.location.reload())
  }

  async function flushNow(): Promise<void> {
    await getAutoSaveEngine().flush()
    pendingCount.value = getAutoSaveEngine().pendingCount
  }

  async function runSync(): Promise<{ syncedCount: number; failed: SyncOperation | null }> {
    if (syncing.value) {
      return { syncedCount: 0, failed: null }
    }
    if (!network.isOnline()) {
      syncMessage.value = '当前处于离线状态，操作已保存在本地，待网络恢复后同步。'
      return { syncedCount: 0, failed: null }
    }
    if (syncQueue.value.length === 0) {
      syncMessage.value = '没有待同步操作。'
      return { syncedCount: 0, failed: null }
    }
    await flushNow()
    syncing.value = true
    syncMessage.value = null
    try {
      const result = await drainInOrder(syncQueue.value, (operation) =>
        transport.send(operation),
      )
      const syncedIds = new Set(result.synced.map((item) => item.id))
      if (syncedIds.size > 0) {
        syncQueue.value = syncQueue.value.filter((item) => !syncedIds.has(item.id))
        for (const operation of result.synced) {
          persistDelete('syncQueue', operation.id)
        }
      }
      if (result.failed) {
        syncQueue.value = syncQueue.value.map((item) =>
          item.id === result.failed!.id ? result.failed! : item,
        )
        persist('syncQueue', result.failed.id, result.failed)
        syncMessage.value = `#${result.failed.seq} 同步失败，后续操作已暂停：${result.failed.error ?? ''}`
      } else {
        lastSyncAt.value = Date.now()
        syncMessage.value = `同步完成，共 ${result.synced.length} 项。`
      }
      await flushNow()
      return { syncedCount: result.synced.length, failed: result.failed }
    } finally {
      syncing.value = false
    }
  }

  function failNextSync(count = 1): void {
    transport.failNext(count)
  }

  function clearSyncMessage(): void {
    syncMessage.value = null
  }

  function saveDevice(input: {
    id?: ID
    code: string
    name: string
    location: string
    remark: string
  }): Device {
    const nowTs = Date.now()
    const existing = input.id ? deviceById(input.id) : undefined
    const device: Device = existing
      ? { ...existing, ...input, id: existing.id, updatedAt: nowTs }
      : {
          id: input.id ?? createId('device'),
          code: input.code,
          name: input.name,
          location: input.location,
          remark: input.remark,
          createdAt: nowTs,
          updatedAt: nowTs,
        }
    const index = devices.value.findIndex((item) => item.id === device.id)
    if (index >= 0) {
      devices.value[index] = device
    } else {
      devices.value.push(device)
    }
    persist('devices', device.id, device)
    enqueueSync('device', existing ? 'update' : 'create', device.id, device)
    return device
  }

  function deleteDevice(deviceId: ID): void {
    const device = deviceById(deviceId)
    if (!device) {
      return
    }
    const childSteps = steps.value.filter((step) => step.deviceId === deviceId)
    const childStepIds = new Set(childSteps.map((step) => step.id))
    const childNotes = notes.value.filter((note) => childStepIds.has(note.stepId))
    devices.value = devices.value.filter((item) => item.id !== deviceId)
    steps.value = steps.value.filter((step) => step.deviceId !== deviceId)
    notes.value = notes.value.filter((note) => !childStepIds.has(note.stepId))

    persistDelete('devices', deviceId)
    for (const step of childSteps) {
      persistDelete('steps', step.id)
    }
    for (const note of childNotes) {
      persistDelete('notes', note.id)
    }
    enqueueSync('device', 'delete', deviceId, { id: deviceId })
    for (const step of childSteps) {
      enqueueSync('step', 'delete', step.id, { id: step.id })
    }
    for (const note of childNotes) {
      enqueueSync('note', 'delete', note.id, { id: note.id })
    }
  }

  function saveStep(input: {
    id?: ID
    deviceId: ID
    title: string
    detail: string
    order: number
    status?: InspectionStep['status']
  }): InspectionStep {
    const nowTs = Date.now()
    const existing = input.id ? steps.value.find((step) => step.id === input.id) : undefined
    const step: InspectionStep = existing
      ? { ...existing, ...input, id: existing.id, updatedAt: nowTs }
      : {
          id: input.id ?? createId('step'),
          deviceId: input.deviceId,
          title: input.title,
          detail: input.detail,
          order: input.order,
          status: input.status ?? 'pending',
          updatedAt: nowTs,
        }
    const index = steps.value.findIndex((item) => item.id === step.id)
    if (index >= 0) {
      steps.value[index] = step
    } else {
      steps.value.push(step)
    }
    persist('steps', step.id, step)
    enqueueSync('step', existing ? 'update' : 'create', step.id, step)
    return step
  }

  function setStepStatus(stepId: ID, status: InspectionStep['status']): void {
    const step = steps.value.find((item) => item.id === stepId)
    if (!step || step.status === status) {
      return
    }
    const updated: InspectionStep = { ...step, status, updatedAt: Date.now() }
    steps.value = steps.value.map((item) => (item.id === stepId ? updated : item))
    persist('steps', stepId, updated)
    enqueueSync('step', 'update', stepId, updated)
  }

  function deleteStep(stepId: ID): void {
    const step = steps.value.find((item) => item.id === stepId)
    if (!step) {
      return
    }
    const childNotes = notes.value.filter((note) => note.stepId === stepId)
    steps.value = steps.value.filter((item) => item.id !== stepId)
    notes.value = notes.value.filter((note) => note.stepId !== stepId)
    persistDelete('steps', stepId)
    for (const note of childNotes) {
      persistDelete('notes', note.id)
    }
    enqueueSync('step', 'delete', stepId, { id: stepId })
    for (const note of childNotes) {
      enqueueSync('note', 'delete', note.id, { id: note.id })
    }
  }

  function saveNote(input: {
    id?: ID
    stepId: ID
    deviceId: ID
    description: string
    severity: Severity
    handled?: boolean
  }): AbnormalNote {
    const nowTs = Date.now()
    const existing = input.id ? notes.value.find((note) => note.id === input.id) : undefined
    const note: AbnormalNote = existing
      ? { ...existing, ...input, id: existing.id, updatedAt: nowTs }
      : {
          id: input.id ?? createId('note'),
          stepId: input.stepId,
          deviceId: input.deviceId,
          description: input.description,
          severity: input.severity,
          handled: input.handled ?? false,
          createdAt: nowTs,
          updatedAt: nowTs,
        }
    const index = notes.value.findIndex((item) => item.id === note.id)
    if (index >= 0) {
      notes.value[index] = note
    } else {
      notes.value.push(note)
      const step = steps.value.find((item) => item.id === note.stepId)
      if (step && step.status === 'pending') {
        setStepStatus(step.id, 'abnormal')
      }
    }
    persist('notes', note.id, note)
    enqueueSync('note', existing ? 'update' : 'create', note.id, note)
    return note
  }

  function toggleNoteHandled(noteId: ID): void {
    const note = notes.value.find((item) => item.id === noteId)
    if (!note) {
      return
    }
    saveNote({
      id: note.id,
      stepId: note.stepId,
      deviceId: note.deviceId,
      description: note.description,
      severity: note.severity,
      handled: !note.handled,
    })
  }

  function deleteNote(noteId: ID): void {
    const note = notes.value.find((item) => item.id === noteId)
    if (!note) {
      return
    }
    notes.value = notes.value.filter((item) => item.id !== noteId)
    persistDelete('notes', noteId)
    enqueueSync('note', 'delete', noteId, { id: noteId })
  }

  return {
    devices,
    steps,
    notes,
    syncQueue,
    seqCounter,
    ready,
    syncing,
    lastSyncAt,
    lastFlushAt,
    pendingCount,
    crashReport,
    showRecoveryModal,
    syncMessage,
    transport,
    orderedQueue,
    pendingCountQueue,
    hasFailedOperation,
    network,
    stepsOfDevice,
    notesOfStep,
    deviceById,
    persist,
    persistDelete,
    enqueueSync,
    hydrate,
    dismissRecoveryModal,
    simulatePowerLoss,
    flushNow,
    saveDevice,
    deleteDevice,
    saveStep,
    setStepStatus,
    deleteStep,
    saveNote,
    toggleNoteHandled,
    deleteNote,
    runSync,
    failNextSync,
    clearSyncMessage,
  }
})
