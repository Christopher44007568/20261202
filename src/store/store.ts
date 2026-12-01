import { reactive, ref, watch } from 'vue'
import type {
  AppFilter,
  AppReviewState,
  Batch,
  CoiDeclaration,
  ReviewDraft,
  ScoringRule,
  ScoreDimension,
  ValidationIssue,
  WorkspaceState
} from '../types'
import { STORAGE_KEY, buildSeedState } from '../data/seed'
import { downloadBackup, loadState, persistState, readStoredState } from './persistence'
import { detectConflicts } from '../domain/conflict'
import { draftFromVersion, buildVersion, createDraft, nowIso } from '../domain/review'
import { affectedAppIds, evaluateRuleImpact, latestRule } from '../domain/rules'
import { validateDraft } from '../domain/validation'

const loaded = loadState()
export const state = reactive(loaded.state)
export const restoredFromStorage = loaded.restored
export const loadErrorMessage = loaded.error ?? null
export const lastSyncAt = ref<string | null>(null)

export interface ToastItem {
  id: number
  type: 'success' | 'error' | 'info' | 'warning'
  message: string
}

export const toasts = reactive<ToastItem[]>([])
let toastSeq = 1

export function pushToast(message: string, type: ToastItem['type'] = 'info', ttl = 3800): void {
  const id = toastSeq++
  toasts.push({ id, type, message })
  window.setTimeout(() => dismissToast(id), ttl)
}

export function dismissToast(id: number): void {
  const index = toasts.findIndex((toast) => toast.id === id)
  if (index >= 0) toasts.splice(index, 1)
}

function touch(): void {
  state.meta.updatedAt = nowIso()
}

watch(
  state,
  () => {
    persistState(state)
  },
  { deep: true }
)

window.addEventListener('pagehide', () => persistState(state))

function replaceAll(next: WorkspaceState): void {
  state.schemaVersion = next.schemaVersion
  state.meta = next.meta
  state.reviewer = next.reviewer
  state.batches = next.batches
  state.applications = next.applications
  state.rules = next.rules
  state.reviews = next.reviews
  state.ui = next.ui
}

function syncFromStorage(announce: boolean): void {
  const next = readStoredState()
  if (!next) return
  if (next.meta.updatedAt === state.meta.updatedAt) return
  replaceAll(next)
  lastSyncAt.value = nowIso()
  if (announce) pushToast('检测到其他标签页的更新，已自动同步状态', 'info')
}

window.addEventListener('storage', (event) => {
  if (event.key !== STORAGE_KEY) return
  syncFromStorage(true)
})
window.addEventListener('focus', () => syncFromStorage(false))

/* ---------------- 选择与查询 ---------------- */

export function getBatch(batchId: string): Batch | undefined {
  return state.batches.find((batch) => batch.id === batchId)
}

export function getApp(appId: string | null) {
  return appId ? state.applications.find((app) => app.id === appId) : undefined
}

export function getReview(appId: string): AppReviewState {
  let review = state.reviews[appId]
  if (!review) {
    review = { appId, draft: null, versions: [], recusal: null }
    state.reviews[appId] = review
  }
  return review
}

export function ruleForBatch(batchId: string): ScoringRule | undefined {
  const batch = getBatch(batchId)
  return batch ? latestRule(state.rules, batch.ruleId) : undefined
}

export function selectBatch(batchId: string): void {
  if (state.ui.selectedBatchId === batchId) return
  state.ui.selectedBatchId = batchId
  const first = state.applications.find((app) => app.batchId === batchId)
  state.ui.selectedAppId = first?.id ?? null
  state.ui.query = ''
  state.ui.filter = 'all'
  touch()
}

export function selectApp(appId: string): void {
  if (state.ui.selectedAppId === appId) return
  state.ui.selectedAppId = appId
  touch()
}

export function setQuery(query: string): void {
  state.ui.query = query
}

export function setFilter(filter: AppFilter): void {
  state.ui.filter = filter
}

/* ---------------- 草稿编辑（每份申请独立持久化） ---------------- */

function mutateDraft(appId: string, mutate: (draft: ReviewDraft) => void): ReviewDraft {
  const app = getApp(appId)
  if (!app) throw new Error(`未知申请：${appId}`)
  const review = getReview(appId)
  if (!review.draft) {
    const rule = ruleForBatch(app.batchId)
    if (!rule) throw new Error(`批次 ${app.batchId} 缺少评分规则`)
    const latestVersion = review.versions.at(-1)
    review.draft = latestVersion
      ? draftFromVersion(app, latestVersion, rule)
      : createDraft(app, rule)
  }
  const draft = review.draft
  mutate(draft)
  draft.updatedAt = nowIso()
  touch()
  return draft
}

export function ensureDraft(appId: string): ReviewDraft | null {
  const app = getApp(appId)
  if (!app) return null
  const review = getReview(appId)
  if (!review.draft) {
    const rule = ruleForBatch(app.batchId)
    if (!rule) return null
    const latestVersion = review.versions.at(-1)
    review.draft = latestVersion
      ? draftFromVersion(app, latestVersion, rule)
      : createDraft(app, rule)
    touch()
  }
  return review.draft
}

export function setScoreValue(appId: string, dimensionKey: string, score: number | null): void {
  mutateDraft(appId, (draft) => {
    const entry = draft.scores[dimensionKey] ?? { score: null, rationale: '' }
    entry.score = score
    draft.scores[dimensionKey] = entry
  })
}

export function setRationale(appId: string, dimensionKey: string, rationale: string): void {
  mutateDraft(appId, (draft) => {
    const entry = draft.scores[dimensionKey] ?? { score: null, rationale: '' }
    entry.rationale = rationale
    draft.scores[dimensionKey] = entry
  })
}

export function setOverallComment(appId: string, comment: string): void {
  mutateDraft(appId, (draft) => {
    draft.overallComment = comment
  })
}

export function patchCoi(appId: string, patch: Partial<CoiDeclaration>): void {
  mutateDraft(appId, (draft) => {
    const next: CoiDeclaration = { ...draft.coi, ...patch }
    if (next.status !== 'undeclared' && !next.declaredAt) next.declaredAt = nowIso()
    draft.coi = next
  })
}

/** 评审人确认已按新版规则复核当前草稿 */
export function acknowledgeRule(appId: string): void {
  const app = getApp(appId)
  if (!app) return
  const rule = ruleForBatch(app.batchId)
  if (!rule) return
  mutateDraft(appId, (draft) => {
    draft.rulesVersion = rule.version
    draft.ackedRuleVersion = rule.version
  })
  pushToast('已确认按最新评分规则复核本申请', 'success')
}

/** 从最近锁定版本发起修订，生成新的修订草稿；历史版本保持只读 */
export function startRevision(appId: string): ReviewDraft | null {
  const draft = ensureDraft(appId)
  if (draft) pushToast(`已基于 v${draft.baseVersionNo} 生成修订稿，历史版本仍为只读`, 'info', 4600)
  return draft
}

/* ---------------- 提交锁定 / 回避 ---------------- */

export interface SubmitResult {
  ok: boolean
  issues: ValidationIssue[]
  versionNo?: number
}

export function submitReview(appId: string): SubmitResult {
  const app = getApp(appId)
  if (!app) return { ok: false, issues: [] }
  const review = getReview(appId)
  const rule = ruleForBatch(app.batchId)
  if (!rule) return { ok: false, issues: [{ code: 'missing_score', message: '当前批次缺少评分规则' }] }

  const draft = ensureDraft(appId)
  if (!draft) return { ok: false, issues: [{ code: 'missing_score', message: '草稿初始化失败' }] }

  const hits = detectConflicts(state.reviewer, app)
  const issues = validateDraft(draft, rule, hits)
  if (issues.length > 0) {
    pushToast(`无法完成：发现 ${issues.length} 项问题`, 'error', 5200)
    return { ok: false, issues }
  }

  const versionNo = Math.max(draft.targetVersionNo, review.versions.length + 1)
  const version = buildVersion(draft, rule, state.reviewer, versionNo)
  review.versions.push(version)
  review.draft = null
  touch()
  persistState(state)
  pushToast(`评审已锁定并提交为 v${versionNo}，可在历史版本中查看只读快照`, 'success', 5200)
  return { ok: true, issues: [], versionNo }
}

export function recordRecusal(appId: string): { ok: boolean; message?: string } {
  const app = getApp(appId)
  const review = getReview(appId)
  const draft = review.draft
  if (!app || !draft) return { ok: false, message: '请先填写利益冲突声明' }
  const coi = draft.coi
  if (coi.status !== 'conflict') return { ok: false, message: '请先将声明设为“存在利益冲突”' }
  if (coi.conflictTypes.length === 0) return { ok: false, message: '请至少选择一种冲突类型' }
  if (coi.detail.trim().length < 10) return { ok: false, message: '请填写不少于 10 个字符的冲突说明' }
  draft.coi.handling = 'recuse'
  review.recusal = {
    at: nowIso(),
    reason: coi.detail.trim(),
    conflictTypes: [...coi.conflictTypes]
  }
  draft.updatedAt = nowIso()
  touch()
  pushToast('回避登记完成：该申请不再需要评分，记录已保存', 'warning', 4800)
  return { ok: true }
}

export function withdrawRecusal(appId: string): void {
  const review = getReview(appId)
  review.recusal = null
  touch()
  pushToast('已撤销回避登记，可继续填写评审', 'info')
}

/* ---------------- 评分规则管理（组织者离线维护） ---------------- */

export interface PublishRuleResult {
  newRule: ScoringRule
  affectedIds: string[]
}

export function publishRule(
  ruleId: string,
  dimensions: ScoreDimension[],
  changeNote: string
): PublishRuleResult {
  const versions = state.rules.filter((rule) => rule.id === ruleId).sort((a, b) => a.version - b.version)
  const previous = versions.at(-1)
  if (!previous) throw new Error('规则不存在')
  const newRule: ScoringRule = {
    id: ruleId,
    version: previous.version + 1,
    label: previous.label,
    publishedAt: nowIso(),
    publishedBy: '评审组织者（本机离线）',
    changeNote: changeNote.trim() || `第 ${previous.version + 1} 版规则修订`,
    dimensions: JSON.parse(JSON.stringify(dimensions)) as ScoreDimension[]
  }
  state.rules.push(newRule)

  const batch = state.batches.find((item) => item.ruleId === ruleId)
  const appIds = state.applications.filter((app) => app.batchId === batch?.id).map((app) => app.id)
  const affectedIds = affectedAppIds(state.rules, ruleId, state.reviews, appIds)
  touch()
  persistState(state)
  pushToast(
    `评分规则已发布 v${newRule.version}：${affectedIds.length} 份受影响申请需重新确认，其余申请不受影响`,
    affectedIds.length > 0 ? 'warning' : 'success',
    6000
  )
  return { newRule, affectedIds }
}

export function ruleImpactForApp(appId: string) {
  const app = getApp(appId)
  if (!app) return null
  const batch = getBatch(app.batchId)
  if (!batch) return null
  return evaluateRuleImpact(state.rules, batch.ruleId, state.reviews[appId])
}

/* ---------------- 数据维护 ---------------- */

export function resetWorkspace(): void {
  replaceAll(buildSeedState())
  persistState(state)
  pushToast('已恢复初始演示批次、材料与规则数据', 'success')
}

export function exportBackup(): void {
  downloadBackup(state)
  pushToast('已导出完整工作区备份（JSON）', 'success')
}
