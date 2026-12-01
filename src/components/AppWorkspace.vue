<script setup lang="ts">
import { computed, nextTick, ref, watch } from 'vue'
import type { Application } from '../types'
import { state, acknowledgeRule, ensureDraft, ruleForBatch, startRevision, submitReview } from '../store/store'
import { detectConflicts } from '../domain/conflict'
import { computeTotals, evaluateRuleImpact } from '../domain/rules'
import { validateDraft } from '../domain/validation'
import { deriveAppStatus } from '../domain/review'
import StatusBadge from './StatusBadge.vue'
import MaterialPanel from './MaterialPanel.vue'
import ScoringPanel from './ScoringPanel.vue'
import CoiPanel from './CoiPanel.vue'
import ReviewActionBar from './ReviewActionBar.vue'
import ReviewSnapshot from './ReviewSnapshot.vue'
import RecusalPanel from './RecusalPanel.vue'
import VersionHistory from './VersionHistory.vue'
import Modal from './Modal.vue'

const attempted = ref(false)
const confirmOpen = ref(false)
const historyOpen = ref(false)

const app = computed<Application | null>(
  () => state.applications.find((item) => item.id === state.ui.selectedAppId) ?? null
)
const batch = computed(() =>
  app.value ? state.batches.find((item) => item.id === app.value!.batchId) : undefined
)
const rule = computed(() => (app.value ? ruleForBatch(app.value.batchId) : undefined))
const review = computed(() => (app.value ? state.reviews[app.value.id] : undefined))
const hits = computed(() => (app.value ? detectConflicts(state.reviewer, app.value) : []))
const impact = computed(() => {
  if (!app.value) return null
  const batch = state.batches.find((item) => item.id === app.value!.batchId)
  if (!batch) return null
  return evaluateRuleImpact(state.rules, batch.ruleId, state.reviews[app.value.id])
})
const draft = computed(() => review.value?.draft ?? null)
const latestVersion = computed(() => review.value?.versions.at(-1) ?? null)
const recusal = computed(() => review.value?.recusal ?? null)
const versions = computed(() => review.value?.versions ?? [])

const issues = computed(() =>
  draft.value && rule.value ? validateDraft(draft.value, rule.value, hits.value) : []
)

const status = computed(() => deriveAppStatus(review.value, impact.value, rule.value, hits.value))

const mode = computed<'empty' | 'recused' | 'edit' | 'submitted' | 'todo'>(() => {
  if (!app.value) return 'empty'
  if (recusal.value) return 'recused'
  if (draft.value) return 'edit'
  if (latestVersion.value) return 'submitted'
  return 'todo'
})

const ruleBanner = computed(() => {
  if (!impact.value?.affected) return null
  if (mode.value === 'edit' && draft.value && draft.value.ackedRuleVersion >= impact.value.latestVersion) {
    return null
  }
  return impact.value
})

const confirmTotals = computed(() =>
  rule.value && draft.value ? computeTotals(rule.value.dimensions, draft.value.scores) : null
)

const coiSummary = computed(() => {
  const coi = draft.value?.coi
  if (!coi) return ''
  if (coi.status === 'no_conflict') return '无利益冲突'
  if (coi.status === 'conflict') return `存在冲突（${coi.conflictTypes.length} 类）· ${coi.handling === 'recuse' ? '回避' : '豁免继续'}`
  return '未声明'
})

watch(
  () => state.ui.selectedAppId,
  () => {
    attempted.value = false
    confirmOpen.value = false
    nextTick(() => {
      document.querySelector('.main-scroll')?.scrollTo({ top: 0 })
    })
  }
)

function startReview(): void {
  if (app.value) ensureDraft(app.value.id)
}

function revise(): void {
  if (app.value) startRevision(app.value.id)
}

function acknowledge(): void {
  if (app.value) acknowledgeRule(app.value.id)
}

function scrollToErrors(): void {
  nextTick(() => {
    const target = document.querySelector('.dim-invalid, .coi-contradiction, .comment-card')
    target?.scrollIntoView({ behavior: 'smooth', block: 'center' })
  })
}

function onSubmitClick(): void {
  if (issues.value.length > 0) {
    attempted.value = true
    scrollToErrors()
    return
  }
  confirmOpen.value = true
}

function confirmSubmit(): void {
  if (!app.value) return
  const result = submitReview(app.value.id)
  confirmOpen.value = false
  if (!result.ok) {
    attempted.value = true
    scrollToErrors()
  } else {
    attempted.value = false
  }
}
</script>

<template>
  <div class="workspace-inner">
    <div v-if="mode === 'empty'" class="empty-workspace card">
      <svg viewBox="0 0 24 24" width="44" height="44" aria-hidden="true">
        <path fill="#b6c0d8" d="M4 4h16a2 2 0 0 1 2 2 v12a2 2 0 0 1-2 2H4a2 2 0 0 1-2-2V6a2 2 0 0 1 2-2zm2 4v2h12V8H6zm0 4v2h8v-2H6z"/>
      </svg>
      <h2>请选择一份申请</h2>
      <p>从左侧批次列表中选择申请，即可阅读匿名材料、评分并提交利益冲突声明。每份申请的草稿会独立保存在本机。</p>
    </div>

    <template v-else-if="app">
      <header class="workspace-head">
        <div class="head-main">
          <div class="head-code-row">
            <span class="app-code-tag">{{ app.code }}</span>
            <StatusBadge :status="status" />
            <span v-if="rule" class="rule-tag">评分规则 v{{ rule.version }}</span>
          </div>
          <h1 class="head-title">{{ app.title }}</h1>
          <p class="head-meta">
            {{ batch?.name }} · {{ app.discipline }} · 截止 {{ batch?.deadline }}
          </p>
        </div>
        <div class="head-actions">
          <button type="button" class="btn" @click="historyOpen = true">
            <svg class="icon" viewBox="0 0 20 20" aria-hidden="true">
              <path fill="currentColor" d="M10 3a7 7 0 1 1-6.3 4H2l2.6-3.2L7.2 7H5.4A5 5 0 1 0 10 5c1.4 0 2.7.6 3.6 1.5l1.4-1.4A7 7 0 0 0 10 3zm0 4v3.2l2.6 1.5.8-1.3-1.9-1.1V7h-1.5z"/>
            </svg>
            历史版本{{ versions.length ? `（${versions.length}）` : '' }}
          </button>
          <button v-if="mode === 'submitted'" type="button" class="btn btn-primary" @click="revise">
            发起修订
          </button>
        </div>
      </header>

      <div v-if="ruleBanner" class="rule-banner fade-up" role="alert">
        <span class="rule-banner-icon" aria-hidden="true">
          <svg viewBox="0 0 20 20" width="18" height="18"><path fill="currentColor" d="M10 1.5 12 4l2.8-.6.8 2.7 2.6 1.2-1.4 2.4 1.4 2.4-2.6 1.2-.8 2.7L12 15l-2 2.5-2-2.5-2.8.6-.8-2.7-2.6-1.2L3.2 9.3 1.8 6.9l2.6-1.2.8-2.7L8 3.4l2-1.9zm0 5.2a3.3 3.3 0 1 0 0 6.6 3.3 3.3 0 0 0 0-6.6z"/></svg>
        </span>
        <div class="rule-banner-body">
          <strong>
            评分规则已更新 v{{ ruleBanner.baselineVersion }} → v{{ ruleBanner.latestVersion }}，本申请属于受影响范围，需重新确认
          </strong>
          <ul>
            <li v-for="(reason, index) in ruleBanner.reasons" :key="index">{{ reason }}</li>
          </ul>
        </div>
        <button v-if="mode === 'edit'" type="button" class="btn btn-primary btn-sm rule-banner-btn" @click="acknowledge">
          我已按新规则复核
        </button>
        <button v-else type="button" class="btn btn-primary btn-sm rule-banner-btn" @click="revise">
          按新规则发起修订
        </button>
      </div>

      <div class="work-grid">
        <div class="col-material">
          <MaterialPanel :app="app" />
        </div>
        <div class="col-review">
          <RecusalPanel v-if="mode === 'recused' && recusal" :app-id="app.id" :record="recusal" />

          <template v-else-if="mode === 'edit' && draft && rule">
            <CoiPanel :app="app" :draft="draft" :hits="hits" :issues="issues" />
            <ScoringPanel :app-id="app.id" :rule="rule" :draft="draft" :issues="issues" />
            <ReviewActionBar
              :issues="issues"
              :attempted="attempted"
              :updated-at="draft.updatedAt"
              :version-no="draft.targetVersionNo"
              @submit="onSubmitClick"
            />
          </template>

          <template v-else-if="mode === 'submitted' && latestVersion">
            <ReviewSnapshot :version="latestVersion" />
            <div class="card submitted-cta">
              <div>
                <strong>当前版本已锁定为 v{{ latestVersion.versionNo }}</strong>
                <p class="tiny muted">历史提交版本只读保留；如需调整评分或声明，请发起修订生成新版本。</p>
              </div>
              <button type="button" class="btn btn-primary" @click="revise">发起修订</button>
            </div>
          </template>

          <div v-else-if="mode === 'todo'" class="card start-card">
            <span class="start-icon">
              <svg viewBox="0 0 24 24" width="30" height="30"><path fill="currentColor" d="M6 2a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8l-6-6H6zm7 1.5L17.5 9H13V3.5zM8 12h8v2H8v-2zm0 4h8v2H8v-2z"/></svg>
            </span>
            <h2>开始评审这份申请</h2>
            <p>系统将按当前评分规则创建独立草稿，自动保存到本机；完成 COI 声明与全部评分依据后即可锁定提交。</p>
            <button type="button" class="btn btn-primary" @click="startReview">创建评审草稿</button>
          </div>
        </div>
      </div>
    </template>

    <Modal :open="confirmOpen" title="确认锁定并提交评审？" width="580px" @close="confirmOpen = false">
      <div v-if="app && draft && rule && confirmTotals" class="confirm-body">
        <p class="confirm-app">{{ app.code }} · {{ app.title }}</p>
        <ul class="confirm-list">
          <li><span>提交版本</span><strong>v{{ draft.targetVersionNo }}（锁定后不可修改）</strong></li>
          <li><span>折算总分</span><strong>{{ confirmTotals.percentTotal }} 分（原始 {{ confirmTotals.rawTotal }}/{{ confirmTotals.rawMax }}）</strong></li>
          <li><span>利益冲突</span><strong>{{ coiSummary }}</strong></li>
          <li><span>评分规则</span><strong>{{ rule.label }} v{{ rule.version }}</strong></li>
        </ul>
        <p class="confirm-warn">提交后生成不可变只读快照并锁定当前评审；后续修改需通过“发起修订”产生新版本，所有历史版本保持只读可查。</p>
      </div>
      <template #footer>
        <button type="button" class="btn" @click="confirmOpen = false">再检查一下</button>
        <button type="button" class="btn btn-primary" @click="confirmSubmit">确认锁定提交</button>
      </template>
    </Modal>

    <VersionHistory :open="historyOpen" :app="app" @close="historyOpen = false" />
  </div>
</template>

<style scoped>
.workspace-inner {
  padding: 20px 24px 40px;
  max-width: 1480px;
  margin: 0 auto;
}
.empty-workspace {
  margin-top: 60px;
  padding: 56px 40px;
  text-align: center;
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 12px;
  color: var(--ink-500);
}
.empty-workspace h2 { color: var(--ink-900); font-size: 18px; }
.empty-workspace p { max-width: 460px; line-height: 1.8; font-size: 13.5px; }
.workspace-head {
  display: flex;
  align-items: flex-start;
  justify-content: space-between;
  gap: 18px;
  margin-bottom: 16px;
}
.head-main { min-width: 0; }
.head-code-row { display: flex; align-items: center; gap: 10px; flex-wrap: wrap; margin-bottom: 8px; }
.app-code-tag {
  font-size: 12.5px; font-weight: 800; letter-spacing: 1px; color: #fff;
  background: var(--brand-deep); border-radius: 7px; padding: 3px 10px;
}
.rule-tag {
  font-size: 11.5px; font-weight: 700; color: var(--teal);
  background: var(--teal-soft); border-radius: 999px; padding: 2px 10px;
}
.head-title { font-size: 22px; line-height: 1.45; font-weight: 800; color: var(--ink-900); }
.head-meta { font-size: 12.5px; color: var(--ink-400); margin-top: 6px; line-height: 1.6; }
.head-actions { display: flex; gap: 10px; flex: none; padding-top: 4px; }
.rule-banner {
  display: flex;
  align-items: flex-start;
  gap: 12px;
  padding: 14px 16px;
  border-radius: var(--radius);
  border: 1px solid #f0d9b8;
  background: linear-gradient(120deg, #fff7ea, #fdf0dd);
  margin-bottom: 16px;
  box-shadow: var(--shadow-sm);
}
.rule-banner-icon {
  width: 34px; height: 34px; border-radius: 10px; background: var(--amber); color: #fff;
  display: inline-flex; align-items: center; justify-content: center; flex: none;
}
.rule-banner-body { flex: 1; min-width: 0; }
.rule-banner-body strong { font-size: 13.5px; color: var(--amber); line-height: 1.5; display: block; }
.rule-banner-body ul { margin: 6px 0 0; padding-left: 18px; display: flex; flex-direction: column; gap: 3px; }
.rule-banner-body li { font-size: 12.5px; color: #7c4a12; line-height: 1.6; }
.rule-banner-btn { flex: none; margin-top: 2px; }
.work-grid {
  display: grid;
  grid-template-columns: minmax(0, 5fr) minmax(0, 6fr);
  gap: 18px;
  align-items: start;
}
.col-material { min-width: 0; }
.col-review { min-width: 0; display: flex; flex-direction: column; gap: 14px; }
.submitted-cta {
  padding: 16px 18px;
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 14px;
}
.submitted-cta strong { font-size: 14.5px; }
.submitted-cta p { margin-top: 4px; line-height: 1.6; }
.start-card {
  padding: 48px 32px;
  text-align: center;
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 12px;
}
.start-icon {
  width: 64px; height: 64px; border-radius: 18px; background: var(--brand-soft); color: var(--brand);
  display: inline-flex; align-items: center; justify-content: center;
}
.start-card h2 { font-size: 18px; }
.start-card p { max-width: 440px; font-size: 13.5px; line-height: 1.8; color: var(--ink-500); }
.confirm-body { display: flex; flex-direction: column; gap: 14px; }
.confirm-app { font-weight: 700; font-size: 14px; line-height: 1.6; color: var(--ink-900); }
.confirm-list { list-style: none; margin: 0; padding: 0; display: flex; flex-direction: column; gap: 9px; }
.confirm-list li {
  display: flex; justify-content: space-between; gap: 16px;
  font-size: 13px; padding: 9px 12px; border-radius: 8px; background: #f6f8fd; border: 1px solid var(--line);
}
.confirm-list span { color: var(--ink-500); flex: none; }
.confirm-list strong { text-align: right; color: var(--ink-900); }
.confirm-warn {
  font-size: 12.5px; line-height: 1.75; color: var(--amber);
  background: var(--amber-soft); border-radius: 8px; padding: 10px 12px;
}
@media (max-width: 1180px) {
  .work-grid { grid-template-columns: 1fr; }
  .workspace-inner { padding: 16px 16px 32px; }
}
@media (max-width: 720px) {
  .workspace-head { flex-direction: column; }
  .head-actions { width: 100%; }
  .head-actions .btn { flex: 1; }
  .rule-banner { flex-wrap: wrap; }
  .rule-banner-btn { width: 100%; }
}
</style>
