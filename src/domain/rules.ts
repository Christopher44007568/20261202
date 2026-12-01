import type {
  AppReviewState,
  RuleDiff,
  RuleFieldChange,
  RuleImpact,
  ScoreDimension,
  ScoringRule
} from '../types'

export function latestRule(rules: ScoringRule[], ruleId: string): ScoringRule | undefined {
  const versions = rules.filter((rule) => rule.id === ruleId).sort((a, b) => a.version - b.version)
  return versions[versions.length - 1]
}

const FIELD_LABELS: Record<keyof ScoreDimension, string> = {
  key: '维度标识',
  name: '维度名称',
  guidance: '评分说明',
  min: '最低分',
  max: '最高分',
  step: '步长',
  weight: '权重系数'
}

function formatValue(field: keyof ScoreDimension, value: string | number): string {
  if (field === 'weight') return `×${value}`
  return String(value)
}

/** 比较两个规则版本，产出结构化差异与是否为实质性变更 */
export function diffRules(oldRule: ScoringRule, newRule: ScoringRule): RuleDiff {
  const oldMap = new Map(oldRule.dimensions.map((dim) => [dim.key, dim]))
  const newMap = new Map(newRule.dimensions.map((dim) => [dim.key, dim]))

  const added = newRule.dimensions.filter((dim) => !oldMap.has(dim.key))
  const removed = oldRule.dimensions.filter((dim) => !newMap.has(dim.key))
  const changed: RuleFieldChange[] = []

  for (const newDim of newRule.dimensions) {
    const oldDim = oldMap.get(newDim.key)
    if (!oldDim) continue
    ;(['name', 'guidance', 'min', 'max', 'step', 'weight'] as const).forEach((field) => {
      if (oldDim[field] !== newDim[field]) {
        changed.push({
          dimensionKey: newDim.key,
          dimensionName: newDim.name,
          field,
          fieldLabel: FIELD_LABELS[field],
          from: formatValue(field, oldDim[field]),
          to: formatValue(field, newDim[field])
        })
      }
    })
  }

  const structural = added.length > 0 || removed.length > 0
  const numericChange = changed.some((change) =>
    ['min', 'max', 'step', 'weight'].includes(change.field)
  )
  const material = structural || numericChange

  const summary: string[] = []
  added.forEach((dim) => summary.push(`新增评分维度「${dim.name}」（0–${dim.max} 分）`))
  removed.forEach((dim) => summary.push(`删除评分维度「${dim.name}」`))
  changed
    .filter((change) => ['name', 'min', 'max', 'step', 'weight'].includes(change.field))
    .forEach((change) => {
      summary.push(`「${change.dimensionName}」${change.fieldLabel}：${change.from} → ${change.to}`)
    })
  if (!material) {
    changed
      .filter((change) => change.field === 'guidance')
      .forEach((change) => summary.push(`更新「${change.dimensionName}」评分说明`))
  }
  if (summary.length === 0) summary.push('规则内容无实质变化')

  return {
    fromVersion: oldRule.version,
    toVersion: newRule.version,
    added,
    removed,
    changed,
    material,
    summary
  }
}

export interface ScoreTotals {
  rawTotal: number
  rawMax: number
  weightedTotal: number
  weightedMax: number
  percentTotal: number
}

export function computeTotals(
  dimensions: ScoreDimension[],
  scores: Record<string, { score: number | null }>
): ScoreTotals {
  let rawTotal = 0
  let rawMax = 0
  let weightedTotal = 0
  let weightedMax = 0
  for (const dim of dimensions) {
    rawMax += dim.max
    weightedMax += dim.max * dim.weight
    const entry = scores[dim.key]
    if (entry && typeof entry.score === 'number' && Number.isFinite(entry.score)) {
      rawTotal += entry.score
      weightedTotal += entry.score * dim.weight
    }
  }
  const percentTotal = weightedMax > 0 ? Math.round((weightedTotal / weightedMax) * 1000) / 10 : 0
  return { rawTotal, rawMax, weightedTotal: Math.round(weightedTotal * 100) / 100, weightedMax, percentTotal }
}

function findRuleVersion(rules: ScoringRule[], ruleId: string, version: number): ScoringRule | undefined {
  return rules.find((rule) => rule.id === ruleId && rule.version === version)
}

/**
 * 评估某份申请是否受规则新版本影响。
 * 判定依据是该申请已有的草稿或最近一次提交所基于的规则版本：
 * - 从无评审数据的申请直接使用新规则，不需要重新确认；
 * - 仅文案类变更不构成实质影响；
 * - 结构/分值/权重变更时，进一步核对已有评分是否失效或缺失。
 */
export function evaluateRuleImpact(
  rules: ScoringRule[],
  ruleId: string,
  review: AppReviewState | undefined
): RuleImpact | null {
  const current = latestRule(rules, ruleId)
  if (!current) return null
  if (review?.recusal) return null

  const baselineVersion = review?.draft?.rulesVersion ?? review?.versions.at(-1)?.rulesVersion ?? null
  if (baselineVersion === null) return null
  if (baselineVersion === current.version) {
    return { affected: false, baselineVersion, latestVersion: current.version, reasons: [], diff: null }
  }

  const oldRule = findRuleVersion(rules, ruleId, baselineVersion)
  if (!oldRule) {
    return {
      affected: true,
      baselineVersion,
      latestVersion: current.version,
      reasons: [`该申请基于规则 v${baselineVersion}，当前已发布 v${current.version}，请按新规则复核`],
      diff: null
    }
  }

  const diff = diffRules(oldRule, current)
  if (!diff.material) {
    return {
      affected: false,
      baselineVersion,
      latestVersion: current.version,
      reasons: ['本次仅调整评分说明文案，评分口径未变，无需重新确认'],
      diff
    }
  }

  const reasons = [...diff.summary]
  const artifactScores = review?.draft?.scores ?? review?.versions.at(-1)?.scores ?? {}

  for (const removed of diff.removed) {
    const entry = artifactScores[removed.key]
    if (entry && typeof entry.score === 'number') {
      reasons.push(`原评分中「${removed.name}」得分为 ${entry.score}，该维度已删除`)
    }
  }
  for (const added of diff.added) {
    const entry = artifactScores[added.key]
    if (!entry || entry.score === null || entry.score === undefined) {
      reasons.push(`新增维度「${added.name}」尚缺评分`)
    }
  }
  for (const change of diff.changed) {
    if (change.field !== 'min' && change.field !== 'max') continue
    const dim = current.dimensions.find((item) => item.key === change.dimensionKey)
    const entry = artifactScores[change.dimensionKey]
    if (dim && entry && typeof entry.score === 'number') {
      if (entry.score < dim.min || entry.score > dim.max) {
        reasons.push(`「${dim.name}」原评分 ${entry.score} 超出新范围 ${dim.min}–${dim.max}`)
      }
    }
  }

  return { affected: true, baselineVersion, latestVersion: current.version, reasons, diff }
}

/** 批量计算受影响申请 id（供发布规则后的提示与列表标记） */
export function affectedAppIds(
  rules: ScoringRule[],
  ruleId: string,
  reviews: Record<string, AppReviewState>,
  appIds: string[]
): string[] {
  return appIds.filter((appId) => evaluateRuleImpact(rules, ruleId, reviews[appId])?.affected === true)
}
