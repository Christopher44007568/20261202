<script setup lang="ts">
import { computed } from 'vue'
import type { ReviewVersion } from '../types'
import { conflictLabel } from '../domain/conflict'
import { formatTime } from '../domain/review'

const props = defineProps<{ version: ReviewVersion }>()

const coiText = computed(() => {
  const coi = props.version.coi
  if (coi.status === 'no_conflict') return '声明：不存在利益冲突'
  if (coi.status === 'conflict') {
    const types = coi.conflictTypes.map((type) => conflictLabel(type)).join('、') || '未选择类型'
    const handling =
      coi.handling === 'recuse'
        ? '处理方式：申请回避'
        : coi.handling === 'waiver'
          ? `处理方式：豁免继续（${coi.waiverRef}）`
          : '处理方式：未选择'
    return `声明：存在利益冲突（${types}）；${handling}`
  }
  return '声明：未声明'
})
</script>

<template>
  <div class="snapshot">
    <div class="readonly-banner">
      <svg viewBox="0 0 20 20" width="15" height="15" aria-hidden="true">
        <path fill="currentColor" d="M14 8V6a4 4 0 0 0-8 0v2H4a1 1 0 0 0-1 1v8a1 1 0 0 0 1 1h12a1 1 0 0 0 1-1V9a1 1 0 0 0-1-1h-2zM8 6a2 2 0 1 1 4 0v2H8V6z"/>
      </svg>
      历史提交快照（v{{ version.versionNo }}）· 已锁定，内容只读，不可修改
    </div>

    <div class="snapshot-meta">
      <span><label>提交时间</label>{{ formatTime(version.submittedAt) }}</span>
      <span><label>评审人</label>{{ version.reviewerName }}</span>
      <span><label>评分规则</label>{{ version.rulesSnapshot.label }} v{{ version.rulesVersion }}</span>
      <span class="snapshot-total">
        <label>折算总分</label>
        <strong>{{ version.percentTotal }}</strong>
        <em>（原始 {{ version.rawTotal }} 分）</em>
      </span>
    </div>

    <div class="snapshot-dims">
      <article v-for="dim in version.rulesSnapshot.dimensions" :key="dim.key" class="snap-dim card">
        <header>
          <h4>{{ dim.name }}</h4>
          <span class="snap-score">{{ version.scores[dim.key]?.score ?? '—' }}<small>/{{ dim.max }}</small></span>
        </header>
        <p class="snap-rationale">{{ version.scores[dim.key]?.rationale || '（无评分依据记录）' }}</p>
      </article>
    </div>

    <section class="card snap-coi">
      <h4>利益冲突声明</h4>
      <p class="coi-summary">{{ coiText }}</p>
      <p v-if="version.coi.detail" class="coi-detail">{{ version.coi.detail }}</p>
    </section>

    <section class="card snap-comment">
      <h4>综合评价</h4>
      <p>{{ version.overallComment }}</p>
    </section>
  </div>
</template>

<style scoped>
.snapshot { display: flex; flex-direction: column; gap: 14px; }
.readonly-banner {
  display: flex;
  align-items: center;
  gap: 8px;
  padding: 9px 13px;
  border-radius: 8px;
  background: var(--green-soft);
  color: var(--green);
  font-size: 12.5px;
  font-weight: 700;
  border: 1px solid #bfe3d0;
}
.snapshot-meta {
  display: grid;
  grid-template-columns: repeat(4, minmax(0, 1fr));
  gap: 10px;
  padding: 12px 14px;
  border-radius: var(--radius-sm);
  background: #f6f8fd;
  border: 1px solid var(--line);
}
.snapshot-meta span { display: flex; flex-direction: column; gap: 3px; font-size: 12.5px; color: var(--ink-700); min-width: 0; }
.snapshot-meta label { font-size: 11px; color: var(--ink-400); font-weight: 600; }
.snapshot-total strong { font-size: 22px; color: var(--brand-deep); line-height: 1; }
.snapshot-total em { font-style: normal; font-size: 11px; color: var(--ink-400); }
.snapshot-dims { display: flex; flex-direction: column; gap: 10px; }
.snap-dim { padding: 13px 16px; }
.snap-dim header { display: flex; align-items: center; justify-content: space-between; gap: 10px; margin-bottom: 7px; }
.snap-dim h4 { font-size: 14px; font-weight: 700; }
.snap-score { font-size: 20px; font-weight: 800; color: var(--brand-deep); font-variant-numeric: tabular-nums; }
.snap-score small { font-size: 12px; color: var(--ink-400); font-weight: 600; }
.snap-rationale {
  font-size: 13px;
  line-height: 1.8;
  color: #3a4767;
  background: #f8f9fd;
  border-left: 3px solid var(--brand-soft);
  border-radius: 0 8px 8px 0;
  padding: 8px 12px;
}
.snap-coi, .snap-comment { padding: 13px 16px; }
.snap-coi h4, .snap-comment h4 { font-size: 14px; font-weight: 700; margin-bottom: 8px; }
.coi-summary { font-size: 13px; font-weight: 700; color: var(--ink-700); line-height: 1.6; }
.coi-detail { font-size: 13px; color: var(--ink-500); line-height: 1.75; margin-top: 6px; }
.snap-comment p { font-size: 13.5px; line-height: 1.9; color: #33405f; white-space: pre-wrap; }
@media (max-width: 720px) {
  .snapshot-meta { grid-template-columns: repeat(2, 1fr); }
}
</style>
