import type { Application, ConflictHit, ConflictType, ReviewerProfile } from '../types'

const CONFLICT_LABELS: Record<ConflictType, string> = {
  same_affiliation: '同一任职单位',
  co_author: '近年合作发表',
  former_student: '师生关系',
  relative: '亲属关系',
  financial: '经济利益关联',
  other: '其他利益关联'
}

export function conflictLabel(type: ConflictType): string {
  return CONFLICT_LABELS[type]
}

function normalize(text: string): string {
  return text.replace(/\s+/g, '').toLowerCase()
}

/** 提取单位核心名称，便于“云洲大学计算机学院”与“云洲大学 计算机学院”匹配 */
function affiliationCore(name: string): string {
  return normalize(name).replace(/(学院|学系|系|大学|研究院|研究所|实验室)$/g, '')
}

function nameMatches(candidate: string, target: string): boolean {
  const a = normalize(candidate)
  const b = normalize(target)
  if (!a || !b) return false
  return a === b || a.includes(b) || b.includes(a)
}

/**
 * 前端利益冲突自动核查：
 * 依据评审人档案与申请的脱敏前身份信息进行确定性匹配。
 * 材料界面始终只展示匿名信息，匹配结果用于声明一致性校验。
 */
export function detectConflicts(reviewer: ReviewerProfile, app: Application): ConflictHit[] {
  const hits: ConflictHit[] = []
  const identity = app.identity

  const reviewerAff = normalize(reviewer.affiliation)
  const appAff = normalize(identity.piAffiliation)
  const reviewerCore = affiliationCore(reviewer.affiliation)
  const appCore = affiliationCore(identity.piAffiliation)
  if (
    reviewerAff &&
    appAff &&
    (reviewerAff.includes(appAff) || appAff.includes(reviewerAff) ||
      (reviewerCore.length >= 2 && appCore.length >= 2 &&
        (reviewerCore.includes(appCore) || appCore.includes(reviewerCore))))
  ) {
    hits.push({
      type: 'same_affiliation',
      severity: 'hard',
      label: CONFLICT_LABELS.same_affiliation,
      detail: `申请负责人单位「${identity.piAffiliation}」与评审人任职单位「${reviewer.affiliation}」存在归属重叠。`
    })
  }

  const people = [identity.piName, ...identity.team]
  for (const collaborator of reviewer.collaborators) {
    if (people.some((person) => nameMatches(person, collaborator))) {
      hits.push({
        type: 'co_author',
        severity: 'hard',
        label: CONFLICT_LABELS.co_author,
        detail: `申请团队成员中包含评审人近年合作者「${collaborator}」。`
      })
      break
    }
  }

  for (const student of reviewer.formerStudents) {
    if (people.some((person) => nameMatches(person, student))) {
      hits.push({
        type: 'former_student',
        severity: 'hard',
        label: CONFLICT_LABELS.former_student,
        detail: `申请负责人或团队成员「${student}」为评审人指导过的学生。`
      })
      break
    }
  }

  return hits
}

export function hardConflictTypes(hits: ConflictHit[]): ConflictType[] {
  return hits.filter((hit) => hit.severity === 'hard').map((hit) => hit.type)
}
