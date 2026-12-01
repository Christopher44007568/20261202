import type {
  AppReviewState,
  AppStatus,
  Application,
  CoiDeclaration,
  ConflictHit,
  ReviewDraft,
  ReviewVersion,
  ReviewerProfile,
  RuleImpact,
  ScoringRule
} from '../types'
import { computeTotals } from './rules'
import { validateDraft } from './validation'

export function nowIso(): string {
  return new Date().toISOString()
}

export function emptyCoi(): CoiDeclaration {
  return {
    status: 'undeclared',
    conflictTypes: [],
    detail: '',
    handling: 'none',
    waiverRef: '',
    declaredAt: null
  }
}

export function createDraft(app: Application, rule: ScoringRule): ReviewDraft {
  const now = nowIso()
  const scores: ReviewDraft['scores'] = {}
  for (const dim of rule.dimensions) {
    scores[dim.key] = { score: null, rationale: '' }
  }
  return {
    appId: app.id,
    batchId: app.batchId,
    targetVersionNo: 1,
    baseVersionNo: 0,
    rulesVersion: rule.version,
    ackedRuleVersion: rule.version,
    scores,
    coi: emptyCoi(),
    overallComment: '',
    createdAt: now,
    updatedAt: now
  }
}

/** 从最近一次锁定版本派生修订草稿，历史快照保持不变 */
export function draftFromVersion(
  app: Application,
  version: ReviewVersion,
  rule: ScoringRule
): ReviewDraft {
  const now = nowIso()
  const scores: ReviewDraft['scores'] = {}
  for (const dim of rule.dimensions) {
    const old = version.scores[dim.key]
    scores[dim.key] = old
      ? { score: old.score, rationale: old.rationale }
      : { score: null, rationale: '' }
  }
  return {
    appId: app.id,
    batchId: app.batchId,
    targetVersionNo: version.versionNo + 1,
    baseVersionNo: version.versionNo,
    rulesVersion: rule.version,
    ackedRuleVersion: rule.version,
    scores,
    coi: { ...version.coi, conflictTypes: [...version.coi.conflictTypes] },
    overallComment: version.overallComment,
    createdAt: now,
    updatedAt: now
  }
}

/** 由草稿生成不可变提交版本（内含当时规则完整快照） */
export function buildVersion(
  draft: ReviewDraft,
  rule: ScoringRule,
  reviewer: ReviewerProfile,
  versionNo: number
): ReviewVersion {
  const totals = computeTotals(rule.dimensions, draft.scores)
  return {
    versionNo,
    submittedAt: nowIso(),
    reviewerId: reviewer.id,
    reviewerName: reviewer.name,
    rulesVersion: rule.version,
    rulesSnapshot: JSON.parse(JSON.stringify(rule)) as ScoringRule,
    scores: JSON.parse(JSON.stringify(draft.scores)) as ReviewVersion['scores'],
    coi: JSON.parse(JSON.stringify(draft.coi)) as CoiDeclaration,
    overallComment: draft.overallComment.trim(),
    rawTotal: totals.rawTotal,
    weightedTotal: totals.weightedTotal,
    percentTotal: totals.percentTotal
  }
}

export function draftProgress(draft: ReviewDraft, rule: ScoringRule, hits: ConflictHit[]): number {
  const totalUnits = rule.dimensions.length + 2
  let done = 0
  for (const dim of rule.dimensions) {
    const entry = draft.scores[dim.key]
    if (
      entry &&
      typeof entry.score === 'number' &&
      entry.score >= dim.min &&
      entry.score <= dim.max &&
      entry.rationale.trim().length >= 6
    ) {
      done += 1
    }
  }
  if (draft.overallComment.trim().length >= 10) done += 1
  if (validateDraft(draft, rule, hits).filter((issue) => issue.code.startsWith('coi')).length === 0) {
    done += 1
  }
  return Math.round((done / totalUnits) * 100)
}

export function deriveAppStatus(
  review: AppReviewState | undefined,
  impact: RuleImpact | null,
  rule: ScoringRule | undefined,
  hits: ConflictHit[] = []
): AppStatus {
  if (review?.recusal) {
    return { kind: 'recused', label: '已回避', detail: `已于 ${formatTime(review.recusal.at)} 登记回避`, progress: 100 }
  }

  if (review?.draft) {
    const draft = review.draft
    if (impact?.affected && draft.ackedRuleVersion < impact.latestVersion) {
      return {
        kind: 'reconfirm',
        label: '规则更新·待确认',
        detail: `规则 v${impact.baselineVersion} → v${impact.latestVersion}，需重新确认`,
        progress: rule ? draftProgress(draft, rule, hits) : 0
      }
    }
    const progress = rule ? draftProgress(draft, rule, hits) : 0
    return {
      kind: 'draft',
      label: progress >= 100 ? '草稿待提交' : '评审中',
      detail: `草稿自动保存于 ${formatTime(draft.updatedAt)} · 完成度 ${progress}%`,
      progress
    }
  }

  const latest = review?.versions.at(-1)
  if (latest) {
    if (impact?.affected) {
      return {
        kind: 'reconfirm',
        label: '规则更新·待修订确认',
        detail: `已提交 v${latest.versionNo}（规则 v${latest.rulesVersion}），新规则影响该申请`,
        progress: 100
      }
    }
    return {
      kind: 'submitted',
      label: `已提交 v${latest.versionNo}`,
      detail: `${formatTime(latest.submittedAt)} 锁定 · 总分 ${latest.percentTotal}`,
      progress: 100
    }
  }

  return { kind: 'todo', label: '未开始', detail: '尚未建立评审草稿', progress: 0 }
}

export function formatTime(iso: string): string {
  const date = new Date(iso)
  if (Number.isNaN(date.getTime())) return iso
  const pad = (value: number) => String(value).padStart(2, '0')
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())} ${pad(date.getHours())}:${pad(date.getMinutes())}`
}

export function formatClock(iso: string): string {
  const date = new Date(iso)
  if (Number.isNaN(date.getTime())) return '--:--:--'
  const pad = (value: number) => String(value).padStart(2, '0')
  return `${pad(date.getHours())}:${pad(date.getMinutes())}:${pad(date.getSeconds())}`
}
