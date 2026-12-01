import { buildSeedState } from '../src/data/seed'
import { detectConflicts } from '../src/domain/conflict'
import { validateDraft } from '../src/domain/validation'
import { createDraft, draftFromVersion } from '../src/domain/review'
import { diffRules, evaluateRuleImpact, latestRule } from '../src/domain/rules'
import type { ScoringRule } from '../src/types'

let failures = 0
function check(name: string, condition: boolean, detail = ''): void {
  if (condition) {
    console.log(`  ✓ ${name}`)
  } else {
    failures += 1
    console.error(`  ✗ ${name} ${detail}`)
  }
}

const state = buildSeedState()
console.log('1. 种子数据完整性')
check('2 个批次', state.batches.length === 2)
check('8 份申请', state.applications.length === 8)
check('2 套规则', state.rules.length === 2)
check('每份申请都有评审状态', state.applications.every((app) => Boolean(state.reviews[app.id])))
check('种子状态可 JSON 往返', JSON.parse(JSON.stringify(state)).applications.length === 8)

console.log('2. 利益冲突自动核查')
const app001 = state.applications.find((app) => app.id === 'app-001')!
const app004 = state.applications.find((app) => app.id === 'app-004')!
const app006 = state.applications.find((app) => app.id === 'app-006')!
const hits001 = detectConflicts(state.reviewer, app001)
const hits004 = detectConflicts(state.reviewer, app004)
const hits006 = detectConflicts(state.reviewer, app006)
check('app-001 无冲突命中', hits001.length === 0, JSON.stringify(hits001))
check('app-004 命中同单位+合作', hits004.some((h) => h.type === 'same_affiliation') && hits004.some((h) => h.type === 'co_author'), JSON.stringify(hits004.map((h) => h.type)))
check('app-006 命中同单位+师生', hits006.some((h) => h.type === 'former_student') && hits006.some((h) => h.type === 'same_affiliation'), JSON.stringify(hits006.map((h) => h.type)))

console.log('3. 提交校验阻断条件')
const infoRule = latestRule(state.rules, 'rule-info-2026')!
const regionalRule = latestRule(state.rules, 'rule-regional-2026')!

const issues002 = validateDraft(state.reviews['app-002'].draft!, infoRule, detectConflicts(state.reviewer, state.applications.find((a) => a.id === 'app-002')!))
check('app-002 缺评分被拦截', issues002.some((i) => i.code === 'missing_score' && i.dimensionKey === 'plan'), JSON.stringify(issues002.map((i) => i.code)))

const issues003 = validateDraft(state.reviews['app-003'].draft!, infoRule, detectConflicts(state.reviewer, state.applications.find((a) => a.id === 'app-003')!))
check('app-003 越界分数被拦截（35>30）', issues003.some((i) => i.code === 'out_of_range' && i.dimensionKey === 'value'), JSON.stringify(issues003.map((i) => [i.code, i.dimensionKey])))

const issues004 = validateDraft(state.reviews['app-004'].draft!, infoRule, hits004)
check('app-004 COI 矛盾被拦截', issues004.some((i) => i.code === 'coi_contradiction'), JSON.stringify(issues004.map((i) => i.code)))

const issues008 = validateDraft(state.reviews['app-008'].draft!, regionalRule, detectConflicts(state.reviewer, state.applications.find((a) => a.id === 'app-008')!))
check('app-008 完整草稿校验通过', issues008.length === 0, JSON.stringify(issues008, null, 1))

const app005 = state.applications.find((a) => a.id === 'app-005')!
const freshDraft = createDraft(app005, infoRule)
const freshIssues = validateDraft(freshDraft, infoRule, detectConflicts(state.reviewer, app005))
check('全新草稿存在缺分与未声明 COI', freshIssues.some((i) => i.code === 'missing_score') && freshIssues.some((i) => i.code === 'coi_undeclared'))

console.log('4. 规则变更影响的选择性')
const v2: ScoringRule = JSON.parse(JSON.stringify(infoRule))
v2.version = 2
v2.publishedAt = '2026-12-02T10:00:00+08:00'
v2.changeNote = '创新性满分 25→20；新增数据合规维度'
v2.dimensions = v2.dimensions.map((dim) => (dim.key === 'innovation' ? { ...dim, max: 20 } : dim))
v2.dimensions.push({ key: 'compliance', name: '数据合规与伦理', guidance: '考察数据来源、伦理审批与合规安排。', min: 0, max: 10, step: 1, weight: 1 })
const rulesAfter = [...state.rules, v2]
const affectedInfo = state.applications
  .filter((app) => app.batchId === 'batch-2026-info-01')
  .filter((app) => evaluateRuleImpact(rulesAfter, 'rule-info-2026', state.reviews[app.id])?.affected)
  .map((app) => app.id)
check('实质变更仅影响 001/002/003/004', JSON.stringify(affectedInfo) === JSON.stringify(['app-001', 'app-002', 'app-003', 'app-004']), JSON.stringify(affectedInfo))

const impact003 = evaluateRuleImpact(rulesAfter, 'rule-info-2026', state.reviews['app-003'])!
check('app-003 影响原因含新越界（innovation 22>20）', impact003.reasons.some((r) => r.includes('innovation') || r.includes('创新性')) && impact003.reasons.some((r) => r.includes('超出新范围')))
const impact001 = evaluateRuleImpact(rulesAfter, 'rule-info-2026', state.reviews['app-001'])!
check('app-001 已提交版本也被标记（需修订再确认）', impact001.affected && impact001.reasons.some((r) => r.includes('新增评分维度')))
check('app-005 无评审数据不受影响', evaluateRuleImpact(rulesAfter, 'rule-info-2026', state.reviews['app-005']) === null)
check('app-006 已回避不受规则影响', evaluateRuleImpact(rulesAfter, 'rule-info-2026', state.reviews['app-006']) === null)
check('第二批规则未改，app-008 不受影响', evaluateRuleImpact(rulesAfter, 'rule-regional-2026', state.reviews['app-008'])?.affected === false)

console.log('5. 纯文案规则变更不触发再确认')
const v2Text: ScoringRule = JSON.parse(JSON.stringify(infoRule))
v2Text.version = 2
v2Text.dimensions = v2Text.dimensions.map((dim) => (dim.key === 'value' ? { ...dim, guidance: '更新后的评分说明文案，口径不变。' } : dim))
const textDiff = diffRules(infoRule, v2Text)
check('文案差异判定为非实质性', textDiff.material === false)
check('app-001 文案变更无需重新确认', evaluateRuleImpact([...state.rules, v2Text], 'rule-info-2026', state.reviews['app-001'])?.affected === false)

console.log('6. 修订草稿从历史版本派生且快照隔离')
const v2Version = state.reviews['app-001'].versions.at(-1)!
const revisionDraft = draftFromVersion(app001, v2Version, infoRule)
check('修订目标版本号为 3', revisionDraft.targetVersionNo === 3 && revisionDraft.baseVersionNo === 2)
check('修订稿复制了历史评分依据', revisionDraft.scores['value'].rationale.includes('修订后'))
revisionDraft.scores['value'].score = 10
check('修改修订稿不影响历史快照', v2Version.scores['value'].score === 89 || v2Version.scores['value'].score === 27)

console.log('')
if (failures > 0) {
  console.error(`冒烟测试失败：${failures} 项`)
  process.exit(1)
}
console.log('全部领域逻辑冒烟测试通过 ✅')
