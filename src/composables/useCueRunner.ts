import { computed, onScopeDispose, ref, watch } from 'vue'
import { acts, cueById, cues, production } from '@/data/show'
import type {
  Cue,
  PersistedRunState,
  PlaybackRecord,
  PlaybackSource,
  ReturnPoint,
  RunMode,
  RunStatus,
} from '@/types'

const STORAGE_KEY = 'mujian-cue-runner-v1'
const DEFAULT_CUE = cues[3] ?? cues[0]

interface BootState {
  state: PersistedRunState
  restored: boolean
}

function makeRecord(
  cue: Cue,
  source: PlaybackSource,
  recordedAt = Date.now(),
): PlaybackRecord {
  return {
    id: `${cue.id}-${recordedAt}`,
    cueId: cue.id,
    cueNumber: cue.number,
    cueType: cue.type,
    title: cue.title,
    recordedAt,
    source,
  }
}

function normalizeHistory(value: unknown): PlaybackRecord[] {
  if (!Array.isArray(value)) return []

  const seen = new Set<string>()
  return value
    .filter((item): item is PlaybackRecord => {
      if (!item || typeof item !== 'object') return false
      const candidate = item as Partial<PlaybackRecord>
      return (
        typeof candidate.cueId === 'string' &&
        cueById.has(candidate.cueId) &&
        typeof candidate.recordedAt === 'number' &&
        typeof candidate.id === 'string'
      )
    })
    .filter((item) => {
      if (seen.has(item.cueId)) return false
      seen.add(item.cueId)
      return true
    })
    .sort((a, b) => a.recordedAt - b.recordedAt)
    .map((item) => {
      const cue = cueById.get(item.cueId)!
      return {
        ...item,
        cueNumber: cue.number,
        cueType: cue.type,
        title: cue.title,
      }
    })
}

function createDefaultState(): PersistedRunState {
  const now = Date.now()
  return {
    version: 1,
    productionId: production.id,
    activeCueId: DEFAULT_CUE.id,
    activeSince: now - 38_000,
    status: 'running',
    mode: 'live',
    pausedAt: null,
    returnPoint: null,
    history: cues.slice(0, 3).map((cue, index) =>
      makeRecord(cue, 'initial', now - (180 - index * 24) * 1000),
    ),
    updatedAt: now,
  }
}

function normalizeReturnPoint(value: unknown): ReturnPoint | null {
  if (!value || typeof value !== 'object') return null
  const candidate = value as Partial<ReturnPoint>
  if (typeof candidate.cueId !== 'string' || !cueById.has(candidate.cueId)) {
    return null
  }
  const cue = cueById.get(candidate.cueId)!
  return {
    cueId: cue.id,
    cueNumber: cue.number,
    title: cue.title,
    savedAt:
      typeof candidate.savedAt === 'number' ? candidate.savedAt : Date.now(),
    activeSince:
      typeof candidate.activeSince === 'number'
        ? candidate.activeSince
        : Date.now(),
  }
}

function loadState(): BootState {
  const fallback = createDefaultState()
  try {
    const raw = localStorage.getItem(STORAGE_KEY)
    if (!raw) return { state: fallback, restored: false }

    const saved = JSON.parse(raw) as Partial<PersistedRunState>
    if (
      saved.version !== 1 ||
      saved.productionId !== production.id ||
      typeof saved.activeCueId !== 'string' ||
      !cueById.has(saved.activeCueId)
    ) {
      return { state: fallback, restored: false }
    }

    const status: RunStatus =
      saved.status === 'interrupted' ? 'interrupted' : 'running'
    const mode: RunMode = saved.mode === 'jump' ? 'jump' : 'live'
    const returnPoint = normalizeReturnPoint(saved.returnPoint)
    const pausedAt =
      status === 'interrupted' && typeof saved.pausedAt === 'number'
        ? saved.pausedAt
        : status === 'interrupted'
          ? Date.now()
          : null

    return {
      restored: true,
      state: {
        version: 1,
        productionId: production.id,
        activeCueId: saved.activeCueId,
        activeSince:
          typeof saved.activeSince === 'number'
            ? saved.activeSince
            : Date.now(),
        status,
        mode: returnPoint ? 'jump' : mode,
        pausedAt,
        returnPoint,
        history: normalizeHistory(saved.history),
        updatedAt:
          typeof saved.updatedAt === 'number' ? saved.updatedAt : Date.now(),
      },
    }
  } catch {
    return { state: fallback, restored: false }
  }
}

function findCue(id: string): Cue | undefined {
  return cueById.get(id)
}

export function useCueRunner() {
  const boot = loadState()

  const activeCueId = ref(boot.state.activeCueId)
  const activeSince = ref(boot.state.activeSince)
  const status = ref<RunStatus>(boot.state.status)
  const mode = ref<RunMode>(boot.state.mode)
  const pausedAt = ref<number | null>(boot.state.pausedAt)
  const returnPoint = ref<ReturnPoint | null>(boot.state.returnPoint)
  const history = ref<PlaybackRecord[]>(boot.state.history)
  const updatedAt = ref(boot.state.updatedAt)
  const lastSavedAt = ref(Date.now())
  const now = ref(Date.now())
  const storageError = ref(false)
  const restoredThisBoot = boot.restored

  const currentCue = computed(() => findCue(activeCueId.value) ?? cues[0])
  const currentAct = computed(
    () => acts.find((act) => act.id === currentCue.value.actId) ?? acts[0],
  )
  const currentIndex = computed(() =>
    cues.findIndex((cue) => cue.id === activeCueId.value),
  )
  const nextCue = computed(() => {
    const index = cues.findIndex((cue) => cue.id === activeCueId.value)
    return index >= 0 ? (cues[index + 1] ?? null) : null
  })
  const previousCue = computed(() => {
    const index = cues.findIndex((cue) => cue.id === activeCueId.value)
    return index > 0 ? (cues[index - 1] ?? null) : null
  })
  const currentRecorded = computed(() =>
    history.value.some((record) => record.cueId === activeCueId.value),
  )
  const recordedCueIds = computed(
    () => new Set(history.value.map((record) => record.cueId)),
  )
  const returnCue = computed(() =>
    returnPoint.value ? (findCue(returnPoint.value.cueId) ?? null) : null,
  )
  const progress = computed(
    () => (currentIndex.value + 1) / Math.max(cues.length, 1),
  )
  const elapsedMs = computed(() => {
    const endpoint =
      status.value === 'interrupted' && pausedAt.value
        ? pausedAt.value
        : now.value
    return Math.max(0, endpoint - activeSince.value)
  })
  const savedHistory = computed(() =>
    [...history.value].sort((a, b) => b.recordedAt - a.recordedAt),
  )
  const isLastCue = computed(() => currentIndex.value === cues.length - 1)

  const clockTimer = window.setInterval(() => {
    now.value = Date.now()
  }, 1000)
  onScopeDispose(() => window.clearInterval(clockTimer))

  function snapshot(): PersistedRunState {
    return {
      version: 1,
      productionId: production.id,
      activeCueId: activeCueId.value,
      activeSince: activeSince.value,
      status: status.value,
      mode: returnPoint.value ? 'jump' : mode.value,
      pausedAt: pausedAt.value,
      returnPoint: returnPoint.value,
      history: history.value,
      updatedAt: updatedAt.value,
    }
  }

  function persist() {
    updatedAt.value = Date.now()
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(snapshot()))
      lastSavedAt.value = Date.now()
      storageError.value = false
    } catch {
      storageError.value = true
    }
  }

  function addRecord(cue: Cue, source: PlaybackSource) {
    if (history.value.some((record) => record.cueId === cue.id)) return false
    history.value = [...history.value, makeRecord(cue, source)]
    return true
  }

  function markCurrent(): { ok: boolean; message: string } {
    if (status.value === 'interrupted') {
      return { ok: false, message: '演出已中断，请先恢复后继续。' }
    }
    if (currentRecorded.value) {
      return { ok: false, message: '当前提示已有播报记录。' }
    }
    addRecord(currentCue.value, mode.value === 'jump' ? 'jump' : 'advance')
    persist()
    return {
      ok: true,
      message: `已记录 CUE ${String(currentCue.value.number).padStart(2, '0')} · ${currentCue.value.title}`,
    }
  }

  function activateNext(): { ok: boolean; message: string } {
    if (status.value === 'interrupted') {
      return { ok: false, message: '演出已中断，请先恢复后继续。' }
    }
    const next = nextCue.value
    if (!next) {
      return { ok: false, message: '已到最后一条提示。' }
    }
    activeCueId.value = next.id
    activeSince.value = Date.now()
    persist()
    return {
      ok: true,
      message: `已前进至 CUE ${String(next.number).padStart(2, '0')} · ${next.title}`,
    }
  }

  function activatePrevious(): { ok: boolean; message: string } {
    if (status.value === 'interrupted') {
      return { ok: false, message: '演出已中断，请先恢复后继续。' }
    }
    const previous = previousCue.value
    if (!previous) {
      return { ok: false, message: '已经是第一条提示。' }
    }
    activeCueId.value = previous.id
    activeSince.value = Date.now()
    persist()
    return {
      ok: true,
      message: `已返回 CUE ${String(previous.number).padStart(2, '0')} · ${previous.title}`,
    }
  }

  function jumpTo(cueId: string): { ok: boolean; message: string } {
    const target = findCue(cueId)
    if (!target) return { ok: false, message: '未找到该提示。' }

    if (returnPoint.value?.cueId === cueId) {
      return returnToPoint()
    }
    if (target.id === activeCueId.value) {
      return { ok: false, message: '当前已位于该提示。' }
    }

    if (!returnPoint.value) {
      returnPoint.value = {
        cueId: currentCue.value.id,
        cueNumber: currentCue.value.number,
        title: currentCue.value.title,
        savedAt: Date.now(),
        activeSince: activeSince.value,
      }
    }

    mode.value = 'jump'
    activeCueId.value = target.id
    activeSince.value = Date.now()
    if (status.value === 'interrupted') {
      pausedAt.value = Date.now()
    }
    addRecord(target, 'jump')
    persist()
    return {
      ok: true,
      message: `临时跳转至 CUE ${String(target.number).padStart(2, '0')} · ${target.title}`,
    }
  }

  function returnToPoint(): { ok: boolean; message: string } {
    const point = returnPoint.value
    if (!point) return { ok: false, message: '当前没有可用的返回点。' }
    const cue = findCue(point.cueId)
    if (!cue) {
      returnPoint.value = null
      mode.value = 'live'
      persist()
      return { ok: false, message: '返回点已失效。' }
    }

    activeCueId.value = cue.id
    activeSince.value = Date.now()
    if (status.value === 'interrupted') pausedAt.value = Date.now()
    returnPoint.value = null
    mode.value = 'live'
    persist()
    return {
      ok: true,
      message: `已返回 CUE ${String(cue.number).padStart(2, '0')} · ${cue.title}`,
    }
  }

  function interrupt() {
    if (status.value === 'interrupted') return
    pausedAt.value = Date.now()
    status.value = 'interrupted'
    persist()
  }

  function resume() {
    if (status.value !== 'interrupted') return
    const pauseLength = pausedAt.value ? Date.now() - pausedAt.value : 0
    activeSince.value += pauseLength
    pausedAt.value = null
    status.value = 'running'
    persist()
  }

  function toggleInterrupt() {
    if (status.value === 'interrupted') {
      resume()
    } else {
      interrupt()
    }
  }

  function setActiveCue(cueId: string): { ok: boolean; message: string } {
    if (cueId === activeCueId.value) {
      return { ok: false, message: '当前已位于该提示。' }
    }
    const cue = findCue(cueId)
    if (!cue) return { ok: false, message: '未找到该提示。' }
    activeCueId.value = cue.id
    activeSince.value = Date.now()
    if (status.value === 'interrupted') pausedAt.value = Date.now()
    persist()
    return { ok: true, message: `已定位至 CUE ${String(cue.number).padStart(2, '0')} · ${cue.title}` }
  }

  watch(
    [activeCueId, activeSince, status, mode, pausedAt, returnPoint, history],
    persist,
    { deep: true },
  )

  window.addEventListener('pagehide', persist)

  return {
    cues,
    acts,
    activeCueId,
    status,
    mode,
    currentCue,
    currentAct,
    currentIndex,
    currentRecorded,
    nextCue,
    previousCue,
    returnPoint,
    returnCue,
    history,
    savedHistory,
    recordedCueIds,
    progress,
    elapsedMs,
    now,
    lastSavedAt,
    storageError,
    restoredThisBoot,
    isLastCue,
    markCurrent,
    activateNext,
    activatePrevious,
    jumpTo,
    returnToPoint,
    toggleInterrupt,
    interrupt,
    resume,
    setActiveCue,
  }
}
