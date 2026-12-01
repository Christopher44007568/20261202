import type {
  ConflictHit,
  ReviewDraft,
  ScoringRule,
  ValidationIssue
} from '../types'
import { hardConflictTypes } from './conflict'

const RATIONALE_MIN_LENGTH = 6
const COMMENT_MIN_LENGTH = 10
const COI_DETAIL_MIN_LENGTH = 10

/**
 * 提交前校验。任何一条 issue 都会阻止申请完成（锁定提交）。
 * 覆盖：评分缺失、分值/步长越界、评分依据缺失、COI 未声明/与自动核查矛盾/声明不完整。
 */
export function validateDraft(
  draft: ReviewDraft,
  rule: ScoringRule,
  hits: ConflictHit[]
): ValidationIssue[] {
  const issues: ValidationIssue[] = []

  for (const dim of rule.dimensions) {
    const entry = draft.scores[dim.key]
    const score = entry?.score

    if (score === null || score === undefined || !Number.isFinite(score)) {
      issues.push({
        code: 'missing_score',
        dimensionKey: dim.key,
        message: `「${dim.name}」尚未评分（范围 ${dim.min}–${dim.max} 分）`
      })
      continue
    }

    if (score < dim.min || score > dim.max) {
      issues.push({
        code: 'out_of_range',
        dimensionKey: dim.key,
        message: `「${dim.name}」得分 ${score} 超出允许范围 ${dim.min}–${dim.max}`
      })
    } else if (dim.step > 0) {
      const steps = Math.round((score - dim.min) / dim.step)
      const snapped = Math.round((dim.min + steps * dim.step) * 1000) / 1000
      if (Math.abs(snapped - score) > 1e-6) {
        issues.push({
          code: 'out_of_range',
          dimensionKey: dim.key,
          message: `「${dim.name}」得分 ${score} 不符合步长 ${dim.step}（应为 ${dim.min} 起的 ${dim.step} 整数倍）`
        })
      }
    }

    const rationale = entry?.rationale?.trim() ?? ''
    if (rationale.length < RATIONALE_MIN_LENGTH) {
      issues.push({
        code: 'missing_rationale',
        dimensionKey: dim.key,
        message: `「${dim.name}」缺少评分依据（至少 ${RATIONALE_MIN_LENGTH} 个字符，需引用材料要点）`
      })
    }
  }

  if (draft.overallComment.trim().length < COMMENT_MIN_LENGTH) {
    issues.push({
      code: 'comment_missing',
      message: `综合评价过短（至少 ${COMMENT_MIN_LENGTH} 个字符）`
    })
  }

  const coi = draft.coi
  if (coi.status === 'undeclared') {
    issues.push({ code: 'coi_undeclared', message: '尚未提交利益冲突声明，无法完成评审' })
    return issues
  }

  const hardTypes = hardConflictTypes(hits)
  if (coi.status === 'no_conflict' && hardTypes.length > 0) {
    const labels = hits
      .filter((hit) => hit.severity === 'hard')
      .map((hit) => hit.label)
      .join('、')
    issues.push({
      code: 'coi_contradiction',
      message: `利益冲突声明与系统核查结果矛盾：自动核查发现${labels}关联，请改为“存在利益冲突”并如实选择处理方式，或申请回避`
    })
  }

  if (coi.status === 'conflict') {
    if (coi.conflictTypes.length === 0) {
      issues.push({ code: 'coi_incomplete', message: '已声明存在利益冲突，但未选择冲突类型' })
    }
    if (coi.detail.trim().length < COI_DETAIL_MIN_LENGTH) {
      issues.push({ code: 'coi_incomplete', message: `请填写利益冲突说明（至少 ${COI_DETAIL_MIN_LENGTH} 个字符）` })
    }
    if (coi.handling === 'none') {
      issues.push({ code: 'coi_incomplete', message: '请选择冲突处理方式：申请回避，或凭豁免继续评审' })
    } else if (coi.handling === 'waiver' && coi.waiverRef.trim().length < 2) {
      issues.push({ code: 'coi_incomplete', message: '选择“豁免继续”时，请填写豁免批准编号或批准人' })
    } else if (coi.handling === 'recuse') {
      issues.push({
        code: 'coi_recuse_blocked',
        message: '该申请选择了“申请回避”：请使用“确认回避”完成回避登记，回避后无需评分，不能提交评分评审'
      })
    }
  }

  return issues
}

export function hasBlockingIssues(issues: ValidationIssue[]): boolean {
  return issues.length > 0
}

/** 校验问题在评分面板中的维度锚点映射 */
export function issueDimensionKeys(issues: ValidationIssue[]): Set<string> {
  return new Set(issues.map((issue) => issue.dimensionKey).filter((key): key is string => Boolean(key)))
}
