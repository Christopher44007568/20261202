import type { WorkspaceState } from '../types'
import { batchOneApplications } from './materials-b1'
import { batchOneApplicationsRest } from './materials-b1-rest'
import { batchTwoApplications } from './materials-b2'
import { buildInitialRules, INFO_RULE_ID, REGIONAL_RULE_ID } from './rules-seed'
import { buildSeedReviews } from './seed-reviews'

export const SCHEMA_VERSION = 1
export const STORAGE_KEY = 'fund-review-workspace:v1'

export function buildSeedState(): WorkspaceState {
  const rules = buildInitialRules()
  const applications = [
    ...batchOneApplications,
    ...batchOneApplicationsRest,
    ...batchTwoApplications
  ]

  return {
    schemaVersion: SCHEMA_VERSION,
    meta: {
      workspaceName: '研基评审工作台',
      updatedAt: '2026-12-02T08:30:00+08:00',
      lastTabId: `seed-${Math.random().toString(36).slice(2, 8)}`
    },
    reviewer: {
      id: 'rev-lin-01',
      name: '林知远',
      title: '教授 · 博士生导师',
      affiliation: '云洲大学 计算机学院',
      collaborators: ['陈默', '周岚'],
      formerStudents: ['赵启']
    },
    batches: [
      {
        id: 'batch-2026-info-01',
        code: 'JJ-2026-INFO-01',
        name: '2026 年度信息科学部基金评审 · 第一批',
        deadline: '2026-12-20 18:00',
        description: '含人工智能、网络安全、自然语言处理、计算生物学等方向共 6 份匿名申请。',
        ruleId: INFO_RULE_ID
      },
      {
        id: 'batch-2026-regional-02',
        code: 'JJ-2026-REG-02',
        name: '2026 区域创新联合基金 · 华东片区第二批',
        deadline: '2026-12-25 18:00',
        description: '面向区域需求的农业与地球科学方向共 2 份匿名申请。',
        ruleId: REGIONAL_RULE_ID
      }
    ],
    applications,
    rules,
    reviews: buildSeedReviews(rules),
    ui: {
      selectedBatchId: 'batch-2026-info-01',
      selectedAppId: 'app-004',
      query: '',
      filter: 'all'
    }
  }
}
