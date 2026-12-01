import { computed, reactive, ref } from 'vue'
import type {
  Decision,
  FilterKey,
  ReviewSession,
  ScheduleVersion,
  Task
} from '../types'
import { buildWorkingVersion, diffVersions, isOutstanding } from '../lib/diff'
import {
  addVersion as persistVersion,
  deleteVersion as removePersistedVersion,
  discardSession,
  findSession,
  loadAllSessions,
  loadVersions,
  renameVersion as renamePersistedVersion,
  upsertSession
} from '../lib/storage'

export function useReviewStore() {
  const versions = ref<ScheduleVersion[]>(loadVersions())
  const sessions = ref<ReviewSession[]>(loadAllSessions())

  const oldVersionId = ref<string>(versions.value[0]?.id ?? '')
  const newVersionId = ref<string>(versions.value[1]?.id ?? versions.value[0]?.id ?? '')
  const filter = ref<FilterKey>('remaining')

  const oldVersion = computed(
    () => versions.value.find((version) => version.id === oldVersionId.value) ?? null
  )
  const newVersion = computed(
    () => versions.value.find((version) => version.id === newVersionId.value) ?? null
  )

  const session = computed(() =>
    oldVersion.value && newVersion.value
      ? findSession(sessions.value, oldVersion.value.id, newVersion.value.id)
      : undefined
  )

  const decisions = computed<Record<string, Decision>>(() => session.value?.decisions ?? {})

  /**
   * 部分接受后的工作版本：接受项取新安排，其余保留旧安排。
   * 该版本只在内存中参与再比较，不会写回本地存储的版本。
   */
  const workingVersion = computed<ScheduleVersion | null>(() => {
    if (!oldVersion.value || !newVersion.value) return null
    return buildWorkingVersion(oldVersion.value, newVersion.value, decisions.value)
  })

  /** 始终展示“工作版本 -> 新版本”的最新差异，因此部分接受后只剩剩余差异。 */
  const diff = computed(() => {
    if (!workingVersion.value || !newVersion.value) {
      return { changes: [], stats: { added: 0, removed: 0, moved: 0, conflict: 0, affected: 0 } }
    }
    return diffVersions(workingVersion.value, newVersion.value)
  })

  const outstandingChanges = computed(() => diff.value.changes.filter(isOutstanding))

  const visibleChanges = computed(() => {
    if (filter.value === 'all') return diff.value.changes
    if (filter.value === 'conflict') {
      return diff.value.changes.filter((change) => change.conflicts.length > 0)
    }
    return outstandingChanges.value
  })

  const remainingCount = computed(() => {
    const ids = new Set(outstandingChanges.value.map((change) => change.taskId))
    let count = 0
    for (const id of ids) {
      if (!decisions.value[id]) count += 1
    }
    return count
  })

  /** 已决定数按当前版本对的全部决定统计，已从剩余视图消失的接受项仍计入。 */
  const decidedCount = computed(() => {
    return Object.keys(decisions.value).length
  })

  function persist(decisionsMap: Record<string, Decision>): void {
    if (!oldVersion.value || !newVersion.value) return
    sessions.value = upsertSession(
      sessions.value,
      oldVersion.value.id,
      newVersion.value.id,
      decisionsMap
    )
  }

  function setDecision(taskId: string, decision: Decision): void {
    const next = { ...decisions.value, [taskId]: decision }
    persist(next)
  }

  function clearDecision(taskId: string): void {
    const next = { ...decisions.value }
    delete next[taskId]
    persist(next)
  }

  /** 撤销整次审阅：只清除当前版本对的决定，版本与其他会话不受影响。 */
  function undoReview(): void {
    if (!oldVersion.value || !newVersion.value) return
    sessions.value = discardSession(
      sessions.value,
      oldVersion.value.id,
      newVersion.value.id
    )
  }

  function addNewVersion(name: string, tasks: Task[]): void {
    versions.value = persistVersion(name, tasks, versions.value)
  }

  function renameVersion(versionId: string, name: string): void {
    versions.value = renamePersistedVersion(versionId, name, versions.value)
  }

  function removeVersion(versionId: string): void {
    versions.value = removePersistedVersion(versionId, versions.value)
    sessions.value = sessions.value.filter(
      (item) => item.oldVersionId !== versionId && item.newVersionId !== versionId
    )
    if (oldVersionId.value === versionId) oldVersionId.value = versions.value[0]?.id ?? ''
    if (newVersionId.value === versionId) {
      newVersionId.value = versions.value[1]?.id ?? versions.value[0]?.id ?? ''
    }
  }

  return reactive({
    versions,
    sessions,
    oldVersionId,
    newVersionId,
    filter,
    oldVersion,
    newVersion,
    session,
    decisions,
    workingVersion,
    diff,
    visibleChanges,
    outstandingChanges,
    remainingCount,
    decidedCount,
    setDecision,
    clearDecision,
    undoReview,
    addNewVersion,
    renameVersion,
    removeVersion
  })
}
