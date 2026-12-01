<script setup lang="ts">
import { computed } from 'vue'
import type { ReviewDraft, ScoringRule, ValidationIssue } from '../types'
import { setOverallComment, setRationale, setScoreValue } from '../store/store'
import { computeTotals } from '../domain/rules'

const props = defineProps<{
  appId: string
  rule: ScoringRule
  draft: ReviewDraft
  issues: ValidationIssue[]
}>()

const issueMap = computed(() => {
  const map = new Map<string, ValidationIssue[]>()
  for (const issue of props.issues) {
    if (!issue.dimensionKey) continue
    const list = map.get(issue.dimensionKey) ?? []
    list.push(issue)
    map.set(issue.dimensionKey, list)
  }
  return map
})

const totals = computed(() => computeTotals(props.rule.dimensions, props.draft.scores))

function entryOf(key: string) {
  return props.draft.scores[key] ?? { score: null, rationale: '' }
}

function parseScore(raw: string): number | null {
  if (raw.trim() === '') return null
  const value = Number(raw)
  return Number.isFinite(value) ? value : null
}

function onNumberInput(key: string, event: Event): void {
  const raw = (event.target as HTMLInputElement).value
  setScoreValue(props.appId, key, parseScore(raw))
}

function onRangeInput(key: string, event: Event): void {
  const value = Number((event.target as HTMLInputElement).value)
  setScoreValue(props.appId, key, Number.isFinite(value) ? value : null)
}

function stepScore(key: string, dim: ScoringRule['dimensions'][number], delta: number): void {
  const current = entryOf(key).score
  const base = current === null ? dim.min : current
  const next = Math.round((base + delta * dim.step) * 1000) / 1000
  setScoreValue(props.appId, key, Math.min(dim.max, Math.max(dim.min, next)))
}

function hasRangeIssue(key: string): boolean {
  return (issueMap.value.get(key) ?? []).some((issue) => issue.code === 'out_of_range')
}

function hasRationaleIssue(key: string): boolean {
  return (issueMap.value.get(key) ?? []).some((issue) => issue.code === 'missing_rationale')
}
</script>

<template>
  <section class="scoring-panel">
    <div class="card scoring-header">
      <div>
        <h2 class="section-title"><span class="index">评</span>评分规则与逐项打分</h2>
        <p class="scoring-sub muted tiny">
          依据 {{ rule.label }} v{{ rule.version }}（{{ rule.changeNote }}）· 每项得分须在允许范围内，并填写评分依据
        </p>
      </div>
      <div class="total-box" aria-live="polite">
        <div class="total-percent">{{ totals.percentTotal }}<small>分</small></div>
        <div class="total-raw tiny muted">原始合计 {{ totals.rawTotal }} / {{ totals.rawMax }} 分</div>
      </div>
    </div>

    <article
      v-for="(dim, index) in rule.dimensions"
      :key="dim.key"
      class="card dimension-card"
      :class="{ 'dim-invalid': hasRangeIssue(dim.key) }"
      :data-dim-key="dim.key"
    >
      <header class="dim-head">
        <div class="dim-title-wrap">
          <span class="dim-index">{{ index + 1 }}</span>
          <div>
            <h3>{{ dim.name }}</h3>
            <p class="dim-guidance">{{ dim.guidance }}</p>
          </div>
        </div>
        <div class="dim-range-tag">
          <span>满分 <strong>{{ dim.max }}</strong></span>
          <span class="range-sep">/</span>
          <span>下限 {{ dim.min }}</span>
          <span v-if="dim.weight !== 1" class="weight-tag">权重 ×{{ dim.weight }}</span>
        </div>
      </header>

      <div class="score-row">
        <button type="button" class="step-btn" :aria-label="`降低${dim.name}分数`" @click="stepScore(dim.key, dim, -1)">−</button>
        <input
          class="input score-number"
          :class="{ invalid: hasRangeIssue(dim.key) }"
          type="number"
          :min="dim.min"
          :max="dim.max"
          :step="dim.step"
          :value="entryOf(dim.key).score ?? ''"
          :aria-label="`${dim.name}得分`"
          @input="onNumberInput(dim.key, $event)"
        />
        <button type="button" class="step-btn" :aria-label="`提高${dim.name}分数`" @click="stepScore(dim.key, dim, 1)">+</button>
        <input
          class="range-slider"
          type="range"
          :min="dim.min"
          :max="dim.max"
          :step="dim.step"
          :value="entryOf(dim.key).score ?? dim.min"
          :aria-label="`${dim.name}滑块`"
          @input="onRangeInput(dim.key, $event)"
        />
        <span class="score-state" :class="{
          'state-ok': entryOf(dim.key).score !== null && !hasRangeIssue(dim.key),
          'state-err': hasRangeIssue(dim.key),
          'state-empty': entryOf(dim.key).score === null
        }">
          {{ entryOf(dim.key).score === null ? '未评分' : hasRangeIssue(dim.key) ? '越界' : '有效' }}
        </span>
      </div>

      <ul v-if="issueMap.get(dim.key)" class="dim-errors">
        <li v-for="(issue, i) in issueMap.get(dim.key)" :key="i" :class="{ 'err-range': issue.code === 'out_of_range' }">
          {{ issue.message }}
        </li>
      </ul>

      <div class="rationale-wrap">
        <label class="rationale-label" :class="{ 'label-invalid': hasRationaleIssue(dim.key) }">
          评分依据 <span class="required">*</span>
          <span class="rationale-hint">引用材料中的具体内容、数据或论证，说明给分理由（≥6 字）</span>
        </label>
        <textarea
          class="textarea rationale-input"
          :class="{ invalid: hasRationaleIssue(dim.key) }"
          rows="3"
          :placeholder="`例如：材料第§三部分提出……，预实验指标……，因此本维度给 …… 分`"
          :value="entryOf(dim.key).rationale"
          @input="setRationale(appId, dim.key, ($event.target as HTMLTextAreaElement).value)"
        ></textarea>
        <div class="rationale-foot">
          <span v-if="hasRationaleIssue(dim.key)" class="rationale-err">请填写评分依据</span>
          <span v-else class="rationale-ok">依据已记录，将随版本快照永久保存</span>
          <span class="char-count">{{ entryOf(dim.key).rationale.trim().length }} 字</span>
        </div>
      </div>
    </article>

    <article class="card comment-card">
      <h3 class="section-title"><span class="index">综</span>综合评价与资助建议</h3>
      <textarea
        class="textarea comment-input"
        rows="4"
        placeholder="总体评价：突出优势、主要不足、风险与资助建议（≥10 字）。该评价将与逐项评分、COI 声明一起锁定为提交版本。"
        :value="draft.overallComment"
        @input="setOverallComment(appId, ($event.target as HTMLTextAreaElement).value)"
      ></textarea>
      <div class="rationale-foot">
        <span :class="draft.overallComment.trim().length >= 10 ? 'rationale-ok' : 'rationale-err'">
          {{ draft.overallComment.trim().length >= 10 ? '综合评价已填写' : '请填写不少于 10 字的综合评价' }}
        </span>
        <span class="char-count">{{ draft.overallComment.trim().length }} 字</span>
      </div>
    </article>
  </section>
</template>

<style scoped>
.scoring-panel {
  display: flex;
  flex-direction: column;
  gap: 14px;
  min-width: 0;
}
.scoring-header {
  padding: 16px 20px;
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 16px;
  background: linear-gradient(120deg, #ffffff, #f2f5fe);
}
.scoring-sub { margin-top: 6px; line-height: 1.5; }
.total-box { text-align: right; flex: none; }
.total-percent {
  font-size: 34px;
  font-weight: 800;
  color: var(--brand-deep);
  line-height: 1;
  font-variant-numeric: tabular-nums;
}
.total-percent small { font-size: 14px; font-weight: 700; margin-left: 2px; }
.total-raw { margin-top: 4px; }
.dimension-card { padding: 16px 18px; }
.dim-invalid { border-color: #e6a3a7; box-shadow: 0 0 0 2px rgba(180, 35, 42, 0.08); }
.dim-head {
  display: flex;
  align-items: flex-start;
  justify-content: space-between;
  gap: 14px;
  margin-bottom: 12px;
}
.dim-title-wrap { display: flex; gap: 11px; min-width: 0; }
.dim-index {
  width: 26px;
  height: 26px;
  border-radius: 8px;
  background: var(--brand-soft);
  color: var(--brand-deep);
  font-weight: 800;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  flex: none;
  font-size: 13px;
}
.dim-head h3 { font-size: 15px; font-weight: 700; margin-bottom: 4px; }
.dim-guidance {
  font-size: 12.5px;
  color: var(--ink-500);
  line-height: 1.65;
}
.dim-range-tag {
  display: flex;
  align-items: center;
  gap: 6px;
  flex: none;
  font-size: 12px;
  color: var(--ink-500);
  background: #f3f5fb;
  border: 1px solid var(--line);
  border-radius: 8px;
  padding: 5px 10px;
}
.dim-range-tag strong { color: var(--brand-deep); font-size: 14px; }
.range-sep { color: var(--ink-300); }
.weight-tag {
  background: var(--violet-soft);
  color: var(--violet);
  border-radius: 6px;
  padding: 1px 6px;
  font-weight: 700;
}
.score-row {
  display: flex;
  align-items: center;
  gap: 10px;
  flex-wrap: wrap;
}
.step-btn {
  width: 32px;
  height: 32px;
  border-radius: 8px;
  border: 1px solid var(--line-strong);
  background: #fff;
  color: var(--brand-deep);
  font-size: 18px;
  font-weight: 700;
  line-height: 1;
  transition: all 0.12s ease;
}
.step-btn:hover { background: var(--brand-soft); border-color: var(--brand); }
.score-number {
  width: 86px;
  text-align: center;
  font-size: 17px;
  font-weight: 800;
  padding: 6px 8px;
  font-variant-numeric: tabular-nums;
}
.range-slider {
  flex: 1;
  min-width: 160px;
  accent-color: var(--brand);
  height: 28px;
}
.score-state {
  font-size: 12px;
  font-weight: 700;
  border-radius: 999px;
  padding: 3px 10px;
  flex: none;
}
.state-ok { background: var(--green-soft); color: var(--green); }
.state-err { background: var(--red-soft); color: var(--red); }
.state-empty { background: #eef1f7; color: var(--ink-400); }
.dim-errors {
  list-style: none;
  margin: 10px 0 0;
  padding: 0;
  display: flex;
  flex-direction: column;
  gap: 4px;
}
.dim-errors li {
  font-size: 12.5px;
  color: var(--red);
  background: var(--red-soft);
  border-radius: 7px;
  padding: 6px 10px;
  line-height: 1.5;
}
.rationale-wrap { margin-top: 12px; }
.rationale-label {
  display: block;
  font-size: 13px;
  font-weight: 700;
  color: var(--ink-700);
  margin-bottom: 6px;
}
.rationale-label.label-invalid { color: var(--red); }
.required { color: var(--red); }
.rationale-hint {
  font-weight: 400;
  color: var(--ink-400);
  font-size: 11.5px;
  margin-left: 8px;
}
.rationale-input { min-height: 64px; }
.rationale-foot {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
  margin-top: 5px;
  font-size: 11.5px;
}
.rationale-ok { color: var(--green); }
.rationale-err { color: var(--red); font-weight: 700; }
.char-count { color: var(--ink-400); font-variant-numeric: tabular-nums; }
.comment-card { padding: 16px 18px; }
.comment-card .section-title { margin-bottom: 12px; }
</style>
