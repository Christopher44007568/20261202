import type { ScoringRule } from '../types'

export const INFO_RULE_ID = 'rule-info-2026'
export const REGIONAL_RULE_ID = 'rule-regional-2026'

export function buildInitialRules(): ScoringRule[] {
  const infoRule: ScoringRule = {
    id: INFO_RULE_ID,
    version: 1,
    label: '信息科学部评审评分规则',
    publishedAt: '2026-11-01T09:00:00+08:00',
    publishedBy: '基金委评审组织组',
    changeNote: '批次启用：四维百分制评分规则',
    dimensions: [
      {
        key: 'value',
        name: '科学价值与意义',
        guidance: '考察选题面向的国家需求与科学问题是否明确，理论或应用价值是否突出，对学科发展的推动作用。',
        min: 0,
        max: 30,
        step: 1,
        weight: 1
      },
      {
        key: 'innovation',
        name: '创新性与学术贡献',
        guidance: '考察研究思路、方法或技术路线的新颖程度，与国内外同类工作相比的实质改进，预期成果的原创性。',
        min: 0,
        max: 25,
        step: 1,
        weight: 1
      },
      {
        key: 'plan',
        name: '研究方案与技术路线',
        guidance: '考察研究内容分解是否合理，技术路线是否可行，关键问题与风险是否有应对，实验设计与验证手段是否充分。',
        min: 0,
        max: 25,
        step: 1,
        weight: 1
      },
      {
        key: 'foundation',
        name: '研究基础与团队条件',
        guidance: '考察申请人及团队相关积累、前期预研、平台设备、数据与合作条件，以及完成项目的时间与组织保障。',
        min: 0,
        max: 20,
        step: 1,
        weight: 1
      }
    ]
  }

  const regionalRule: ScoringRule = {
    id: REGIONAL_RULE_ID,
    version: 1,
    label: '区域创新联合基金评审评分规则',
    publishedAt: '2026-11-05T09:00:00+08:00',
    publishedBy: '区域联合基金管委会',
    changeNote: '批次启用：四维百分制评分规则（强调区域需求与落地）',
    dimensions: [
      {
        key: 'regional_value',
        name: '区域需求与科学价值',
        guidance: '考察是否紧扣区域经济社会发展与产业实际需求，科学问题提炼是否准确，成果应用前景是否明确。',
        min: 0,
        max: 30,
        step: 1,
        weight: 1
      },
      {
        key: 'innovation',
        name: '创新性与技术优势',
        guidance: '考察方法、工艺或模式的创新点，与现有技术相比的优势，知识产权与可持续性。',
        min: 0,
        max: 25,
        step: 1,
        weight: 1
      },
      {
        key: 'plan',
        name: '实施方案与可行性',
        guidance: '考察研究任务、进度、方法与验证设计是否具体可行，多点/多场景验证安排是否合理，风险控制是否到位。',
        min: 0,
        max: 25,
        step: 1,
        weight: 1
      },
      {
        key: 'foundation',
        name: '团队基础与落地条件',
        guidance: '考察团队前期成果、示范基地、数据与合作渠道，以及地方配套和推广条件。',
        min: 0,
        max: 20,
        step: 1,
        weight: 1
      }
    ]
  }

  return [infoRule, regionalRule]
}
