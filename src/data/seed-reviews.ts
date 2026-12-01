import type { AppReviewState, ReviewDraft, ReviewVersion, ScoreEntry } from '../types'
import { INFO_RULE_ID, REGIONAL_RULE_ID } from './rules-seed'

const REVIEWER_ID = 'rev-lin-01'
const REVIEWER_NAME = '林知远'

function entry(score: number | null, rationale: string): ScoreEntry {
  return { score, rationale }
}

function snapshotOf(rules: ReviewVersion['rulesSnapshot']): ReviewVersion['rulesSnapshot'] {
  return structuredClone(rules)
}

/** app-001：已完成两轮评审，v1 与 v2 均为只读历史版本 */
function app001Versions(infoRule: ReviewVersion['rulesSnapshot']): ReviewVersion[] {
  const v1: ReviewVersion = {
    versionNo: 1,
    submittedAt: '2026-11-18T14:20:00+08:00',
    reviewerId: REVIEWER_ID,
    reviewerName: REVIEWER_NAME,
    rulesVersion: 1,
    rulesSnapshot: snapshotOf(infoRule),
    scores: {
      value: entry(26, '选题面向多模态对齐的高成本与幻觉问题，科学问题明确，对行业有实际价值，给 26 分。'),
      innovation: entry(20, '分层对齐与混合偏好优化有一定新意，但 DPO/GRPO 组合与已有工作差异描述不够充分，给 20 分。'),
      plan: entry(21, '技术路线完整，闭环评测设计合理；奖励模型过拟合风险有应对，但缺少计算预算明细，给 21 分。'),
      foundation: entry(17, '团队论文与开源数据集基础扎实，GPU 与企业渠道具备，前期召回率提升结果有说服力，给 17 分。')
    },
    coi: {
      status: 'no_conflict',
      conflictTypes: [],
      detail: '本人与该申请负责人及团队无合作、师生或同单位关系，未发现利益冲突。',
      handling: 'none',
      waiverRef: '',
      declaredAt: '2026-11-18T13:50:00+08:00'
    },
    overallComment:
      '选题重要且路线可行，团队基础较好。建议补充与主流对齐方法的定量对比，并细化工业质检场景的数据合规安排。综合评价为优先资助档位。',
    rawTotal: 84,
    weightedTotal: 84,
    percentTotal: 84
  }

  const v2: ReviewVersion = {
    versionNo: 2,
    submittedAt: '2026-11-26T10:05:00+08:00',
    reviewerId: REVIEWER_ID,
    reviewerName: REVIEWER_NAME,
    rulesVersion: 1,
    rulesSnapshot: snapshotOf(infoRule),
    scores: {
      value: entry(27, '修订后补充了国家需求与评测基准的定位，科学价值突出，维持高分并上调至 27。'),
      innovation: entry(22, '修订稿明确了质量驱动分层对齐与现有偏好优化的本质差异，创新贡献更清晰，上调至 22。'),
      plan: entry(22, '补充了计算预算与消融实验矩阵，风险应对具体可行，上调至 22。'),
      foundation: entry(18, '企业数据渠道与前期 11.3% 召回提升实验支撑充分，给 18 分。')
    },
    coi: {
      status: 'no_conflict',
      conflictTypes: [],
      detail: '复核修订稿期间再次核查，本人与该申请无任何利益冲突，声明有效。',
      handling: 'none',
      waiverRef: '',
      declaredAt: '2026-11-26T09:40:00+08:00'
    },
    overallComment:
      '修订稿针对性回应了首轮意见：对比实验设计更完整，评测基准与场景验证清晰，方案可执行性强。建议予以资助，并在执行中关注对齐成本的实际下降指标。',
    rawTotal: 89,
    weightedTotal: 89,
    percentTotal: 89
  }
  return [v1, v2]
}

/** app-002：草稿缺少“研究方案”评分 */
function app002Draft(): ReviewDraft {
  return {
    appId: 'app-002',
    batchId: 'batch-2026-info-01',
    targetVersionNo: 1,
    baseVersionNo: 0,
    rulesVersion: 1,
    ackedRuleVersion: 1,
    scores: {
      value: entry(24, '面向多中心医疗数据不能汇聚的痛点，隐私计算与糖尿病诊断结合具有明确应用价值，给 24 分。'),
      innovation: entry(18, '自适应噪声与安全聚合组合有新意，但与现有联邦差分隐私工作的边界需进一步说明，给 18 分。'),
      plan: entry(null, ''),
      foundation: entry(16, '团队交叉背景与四家医院数据协议是明显优势，攻击评测工具链完备，给 16 分。')
    },
    coi: {
      status: 'no_conflict',
      conflictTypes: [],
      detail: '本人与申请人苏晚及团队成员无合作或亲属关系，与申请单位无任职重叠。',
      handling: 'none',
      waiverRef: '',
      declaredAt: '2026-11-29T20:11:00+08:00'
    },
    overallComment: '选题意义明确，医疗数据渠道真实可靠；研究方案部分尚需仔细阅读技术路线后补充评分。',
    createdAt: '2026-11-29T20:10:00+08:00',
    updatedAt: '2026-11-30T21:14:00+08:00'
  }
}

/** app-003：草稿存在越界分数（科学价值 35 > 满分 30） */
function app003Draft(): ReviewDraft {
  return {
    appId: 'app-003',
    batchId: 'batch-2026-info-01',
    targetVersionNo: 1,
    baseVersionNo: 0,
    rulesVersion: 1,
    ackedRuleVersion: 1,
    scores: {
      value: entry(35, '低资源语言翻译对语言保护和“一带一路”交流意义重大，材料论证充分，本应给满分档，误填 35。'),
      innovation: entry(22, '语言学约束与大模型生成结合的数据增强思路新颖，语法筛选机制有特色，给 22 分。'),
      plan: entry(20, '四阶段路线清晰，自动指标加母语者评估可靠；主动学习标注流程的质量控制可再细化，给 20 分。'),
      foundation: entry(18, '已有 8 万句对语料与民族院校合作，前期结果扎实，团队结构合理，给 18 分。')
    },
    coi: {
      status: 'no_conflict',
      conflictTypes: [],
      detail: '本人与申请人陆则明及团队无合作、师生关系，单位之间无隶属或合作利益。',
      handling: 'none',
      waiverRef: '',
      declaredAt: '2026-12-01T15:02:00+08:00'
    },
    overallComment:
      '项目紧扣低资源语言保护需求，方法与数据基础良好，预期指标合理。注意核对评分录入范围，修正后可提交。',
    createdAt: '2026-12-01T15:00:00+08:00',
    updatedAt: '2026-12-01T16:40:00+08:00'
  }
}

/** app-004：评分完整，但 COI 声明“无冲突”与自动核查（同单位+合作者）矛盾 */
function app004Draft(): ReviewDraft {
  return {
    appId: 'app-004',
    batchId: 'batch-2026-info-01',
    targetVersionNo: 1,
    baseVersionNo: 0,
    rulesVersion: 1,
    ackedRuleVersion: 1,
    scores: {
      value: entry(28, '可解释性是蛋白质图模型可信应用的关键瓶颈，选题兼具科学深度与实验闭环价值，给 28 分。'),
      innovation: entry(24, '残基接触图上的因果子图归因结合结构先验，方法原创性强，给 24 分。'),
      plan: entry(23, '预测—归因—湿实验闭环设计严谨，两种酶突变验证有说服力，风险预案充分，给 23 分。'),
      foundation: entry(19, '申请人期刊论文与开源工具影响力突出，共享实验平台落实，给 19 分。')
    },
    coi: {
      status: 'no_conflict',
      conflictTypes: [],
      detail: '初读材料时未注意到负责人信息，暂按无冲突填写，待核查。',
      handling: 'none',
      waiverRef: '',
      declaredAt: '2026-12-01T18:50:00+08:00'
    },
    overallComment:
      '研究质量高、验证闭环完整，属于优先支持项目。但评审人需先处理与申请团队的利益冲突关系，再决定是否继续评审。',
    createdAt: '2026-12-01T18:48:00+08:00',
    updatedAt: '2026-12-01T19:02:00+08:00'
  }
}

/** app-008：第二批中一份已完整、可直接提交的草稿 */
function app008Draft(regionalRule: ReviewVersion['rulesSnapshot']): ReviewDraft {
  return {
    appId: 'app-008',
    batchId: 'batch-2026-regional-02',
    targetVersionNo: 1,
    baseVersionNo: 0,
    rulesVersion: regionalRule.version,
    ackedRuleVersion: regionalRule.version,
    scores: {
      regional_value: entry(26, '紧扣长三角城市群热岛与规划降温需求，区域针对性强，遥感长时序数据集价值高，给 26 分。'),
      innovation: entry(21, '多源融合反演加因果归因与情景模拟的组合有新意，双重差分用于驱动归因较扎实，给 21 分。'),
      plan: entry(22, '数据、方法、情景验证链条完整，FLUS 情景与规划衔接可行，进度安排合理，给 22 分。'),
      foundation: entry(17, '20 年数据积累、算力与规划部门渠道是突出保障，前期制图成果被规划引用，给 17 分。')
    },
    coi: {
      status: 'no_conflict',
      conflictTypes: [],
      detail: '本人与申请人温若谷及团队成员无合作、师生或亲属关系，与江南师范大学无任职重叠。',
      handling: 'none',
      waiverRef: '',
      declaredAt: '2026-12-01T19:30:00+08:00'
    },
    overallComment:
      '项目区域需求明确、数据基础雄厚、技术路线可行，归因与规划情景结合具有实际应用价值，建议资助。',
    createdAt: '2026-12-01T19:28:00+08:00',
    updatedAt: '2026-12-01T20:15:00+08:00'
  }
}

export function buildSeedReviews(rules: ReviewVersion['rulesSnapshot'][]): Record<string, AppReviewState> {
  const infoRule = rules.find((rule) => rule.id === INFO_RULE_ID)!
  const regionalRule = rules.find((rule) => rule.id === REGIONAL_RULE_ID)!

  const reviews: Record<string, AppReviewState> = {
    'app-001': { appId: 'app-001', draft: null, versions: app001Versions(infoRule), recusal: null },
    'app-002': { appId: 'app-002', draft: app002Draft(), versions: [], recusal: null },
    'app-003': { appId: 'app-003', draft: app003Draft(), versions: [], recusal: null },
    'app-004': { appId: 'app-004', draft: app004Draft(), versions: [], recusal: null },
    'app-005': { appId: 'app-005', draft: null, versions: [], recusal: null },
    'app-006': {
      appId: 'app-006',
      draft: null,
      versions: [],
      recusal: {
        at: '2026-11-25T09:30:00+08:00',
        reason: '申请负责人赵启为我曾经指导的硕士研究生，且其申请单位与我现任任职单位相同，存在明确利益冲突，按评审回避规定登记回避，不参与该申请的评分。',
        conflictTypes: ['same_affiliation', 'former_student']
      }
    },
    'app-007': { appId: 'app-007', draft: null, versions: [], recusal: null },
    'app-008': { appId: 'app-008', draft: app008Draft(regionalRule), versions: [], recusal: null }
  }
  return reviews
}
