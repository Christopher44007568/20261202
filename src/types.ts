/** 领域模型类型定义：离线研究基金评审工作区 */

export type ConflictType =
  | 'same_affiliation'
  | 'co_author'
  | 'former_student'
  | 'relative'
  | 'financial'
  | 'other'

export type CoiStatus = 'undeclared' | 'no_conflict' | 'conflict'

export type CoiHandling = 'none' | 'recuse' | 'waiver'

/** 评分维度（评分规则的一部分） */
export interface ScoreDimension {
  key: string
  name: string
  guidance: string
  min: number
  max: number
  step: number
  weight: number
}

/** 某一版本的评分规则；每次发布新版本都会追加保留 */
export interface ScoringRule {
  id: string
  version: number
  label: string
  publishedAt: string
  publishedBy: string
  changeNote: string
  dimensions: ScoreDimension[]
}

/** 单维度评分 + 评分依据 */
export interface ScoreEntry {
  score: number | null
  rationale: string
}

/** 利益冲突声明 */
export interface CoiDeclaration {
  status: CoiStatus
  conflictTypes: ConflictType[]
  detail: string
  handling: CoiHandling
  waiverRef: string
  declaredAt: string | null
}

/** 评审人档案（用于前端冲突自动核查） */
export interface ReviewerProfile {
  id: string
  name: string
  title: string
  affiliation: string
  collaborators: string[]
  formerStudents: string[]
}

/** 申请中仅用于冲突核查的脱敏前身份信息，不在材料区直接展示 */
export interface ApplicationIdentity {
  piName: string
  piAffiliation: string
  team: string[]
}

/** 匿名申请材料 */
export interface Application {
  id: string
  batchId: string
  code: string
  title: string
  discipline: string
  keywords: string[]
  duration: string
  budgetWan: number
  abstract: string
  objectives: string
  methodology: string
  foundation: string
  identity: ApplicationIdentity
}

/** 评审批次 */
export interface Batch {
  id: string
  code: string
  name: string
  deadline: string
  description: string
  ruleId: string
}

/** 可编辑的评审草稿：每份申请独立保存 */
export interface ReviewDraft {
  appId: string
  batchId: string
  /** 目标修订号：首次评审为 1，修订稿为上一版本号 + 1 */
  targetVersionNo: number
  /** 草稿所基于的已提交版本号（首次为 0） */
  baseVersionNo: number
  /** 草稿编辑所依据的规则版本 */
  rulesVersion: number
  /** 评审人已明确确认过的规则版本（用于规则变更再确认） */
  ackedRuleVersion: number
  scores: Record<string, ScoreEntry>
  coi: CoiDeclaration
  overallComment: string
  createdAt: string
  updatedAt: string
}

/** 已锁定的历史提交版本（不可变快照） */
export interface ReviewVersion {
  versionNo: number
  submittedAt: string
  reviewerId: string
  reviewerName: string
  rulesVersion: number
  rulesSnapshot: ScoringRule
  scores: Record<string, ScoreEntry>
  coi: CoiDeclaration
  overallComment: string
  rawTotal: number
  weightedTotal: number
  percentTotal: number
}

/** 回避记录（终态） */
export interface RecusalRecord {
  at: string
  reason: string
  conflictTypes: ConflictType[]
}

/** 每份申请在当前评审人下的全部状态 */
export interface AppReviewState {
  appId: string
  draft: ReviewDraft | null
  versions: ReviewVersion[]
  recusal: RecusalRecord | null
}

/** 持久化的工作区状态 */
export interface WorkspaceState {
  schemaVersion: number
  meta: {
    workspaceName: string
    updatedAt: string
    lastTabId: string
  }
  reviewer: ReviewerProfile
  batches: Batch[]
  applications: Application[]
  /** 同一 ruleId 的全部已发布版本，按 version 升序 */
  rules: ScoringRule[]
  reviews: Record<string, AppReviewState>
  ui: {
    selectedBatchId: string
    selectedAppId: string | null
    query: string
    filter: AppFilter
  }
}

export type AppFilter = 'all' | 'todo' | 'draft' | 'reconfirm' | 'submitted' | 'recused'

/** 校验问题 */
export interface ValidationIssue {
  code: 'missing_score' | 'out_of_range' | 'missing_rationale' | 'coi_undeclared' | 'coi_contradiction' | 'coi_incomplete' | 'coi_recuse_blocked' | 'comment_missing'
  dimensionKey?: string
  message: string
}

/** 冲突核查命中项 */
export interface ConflictHit {
  type: ConflictType
  severity: 'hard' | 'soft'
  label: string
  detail: string
}

/** 规则字段级差异 */
export interface RuleDiff {
  fromVersion: number
  toVersion: number
  added: ScoreDimension[]
  removed: ScoreDimension[]
  changed: RuleFieldChange[]
  material: boolean
  summary: string[]
}

export interface RuleFieldChange {
  dimensionKey: string
  dimensionName: string
  field: keyof ScoreDimension
  fieldLabel: string
  from: string
  to: string
}

/** 申请受规则变更影响的评估结果 */
export interface RuleImpact {
  affected: boolean
  baselineVersion: number
  latestVersion: number
  reasons: string[]
  diff: RuleDiff | null
}

export type AppStatusKind =
  | 'recused'
  | 'submitted'
  | 'reconfirm'
  | 'draft'
  | 'todo'

export interface AppStatus {
  kind: AppStatusKind
  label: string
  detail: string
  progress: number
}
