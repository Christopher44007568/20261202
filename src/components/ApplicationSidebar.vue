<script setup lang="ts">
import { computed } from 'vue'
import type { AppFilter, Application, AppStatus } from '../types'
import { state, selectApp, setQuery, setFilter, ruleForBatch } from '../store/store'
import { detectConflicts } from '../domain/conflict'
import { deriveAppStatus } from '../domain/review'
import { evaluateRuleImpact } from '../domain/rules'
import StatusBadge from './StatusBadge.vue'

const batch = computed(() => state.batches.find((item) => item.id === state.ui.selectedBatchId))
const rule = computed(() => (batch.value ? ruleForBatch(batch.value.id) : undefined))

interface AppRow {
  app: Application
  status: AppStatus
  total: number | null
  hasCoiIssue: boolean
}

const rows = computed<AppRow[]>(() => {
  if (!batch.value) return []
  return state.applications
    .filter((app) => app.batchId === batch.value!.id)
    .map((app) => {
      const review = state.reviews[app.id]
      const hits = detectConflicts(state.reviewer, app)
      const impact = batch.value
        ? evaluateRuleImpact(state.rules, batch.value.ruleId, review)
        : null
      const status = deriveAppStatus(review, impact, rule.value, hits)
      const latest = review?.versions.at(-1)
      const draftCoiBad = review?.draft?.coi.status === 'no_conflict' && hits.some((h) => h.severity === 'hard')
      return {
        app,
        status,
        total: latest ? latest.percentTotal : null,
        hasCoiIssue: Boolean(draftCoiBad)
      }
    })
})

const filteredRows = computed<AppRow[]>(() => {
  const keyword = state.ui.query.trim().toLowerCase()
  return rows.value.filter((row) => {
    if (state.ui.filter !== 'all' && row.status.kind !== state.ui.filter) return false
    if (!keyword) return true
    const haystack = [row.app.code, row.app.title, row.app.discipline, ...row.app.keywords]
      .join(' ')
      .toLowerCase()
    return haystack.includes(keyword)
  })
})

const counts = computed<Record<AppFilter, number>>(() => {
  const result: Record<AppFilter, number> = { all: rows.value.length, todo: 0, draft: 0, reconfirm: 0, submitted: 0, recused: 0 }
  for (const row of rows.value) result[row.status.kind] += 1
  return result
})

const completedCount = computed(() => counts.value.submitted + counts.value.recused)
const progressPercent = computed(() =>
  rows.value.length ? Math.round((completedCount.value / rows.value.length) * 100) : 0
)

const filters: { key: AppFilter; label: string }[] = [
  { key: 'all', label: '全部' },
  { key: 'todo', label: '待开始' },
  { key: 'draft', label: '草稿' },
  { key: 'reconfirm', label: '待确认' },
  { key: 'submitted', label: '已提交' },
  { key: 'recused', label: '已回避' }
]

function isSelected(appId: string): boolean {
  return state.ui.selectedAppId === appId
}
</script>

<template>
  <aside class="sidebar">
    <section v-if="batch" class="batch-card card">
      <div class="batch-head">
        <span class="batch-code badge badge-plain badge-blue">{{ batch.code }}</span>
        <span class="batch-deadline tiny muted">截止 {{ batch.deadline }}</span>
      </div>
      <h2 class="batch-name">{{ batch.name }}</h2>
      <p class="batch-desc">{{ batch.description }}</p>
      <div class="progress-row">
        <div class="progress-track">
          <div class="progress-fill" :style="{ width: `${progressPercent}%` }"></div>
        </div>
        <span class="progress-text">{{ completedCount }}/{{ rows.length }} 办结</span>
      </div>
    </section>

    <div class="search-box">
      <svg class="search-icon" viewBox="0 0 20 20" width="15" height="15" aria-hidden="true">
        <path fill="currentColor" d="M13.5 12.1 16 14.6l-1.4 1.4-2.5-2.5a7 7 0 1 1 1.4-1.4zM9 14a5 5 0 1 0 0-10 5 5 0 0 0 0 10z"/>
      </svg>
      <input
        class="input search-input"
        type="search"
        placeholder="搜索编号 / 标题 / 关键词"
        :value="state.ui.query"
        @input="setQuery(($event.target as HTMLInputElement).value)"
      />
    </div>

    <div class="filter-chips" role="tablist" aria-label="按状态筛选申请">
      <button
        v-for="filter in filters"
        :key="filter.key"
        type="button"
        class="filter-chip"
        :class="{ active: state.ui.filter === filter.key }"
        @click="setFilter(filter.key)"
      >
        {{ filter.label }}
        <span class="chip-count">{{ counts[filter.key] }}</span>
      </button>
    </div>

    <nav class="app-list" aria-label="申请列表">
      <button
        v-for="row in filteredRows"
        :key="row.app.id"
        type="button"
        class="app-item"
        :class="{ selected: isSelected(row.app.id) }"
        @click="selectApp(row.app.id)"
      >
        <div class="app-item-top">
          <span class="app-code">{{ row.app.code }}</span>
          <StatusBadge :status="row.status" :pulse="true" />
        </div>
        <h3 class="app-title">{{ row.app.title }}</h3>
        <div class="app-item-meta">
          <span class="meta-discipline">{{ row.app.discipline }}</span>
          <span v-if="row.total !== null" class="meta-score">{{ row.total }} 分</span>
          <span v-else-if="row.status.kind === 'draft'" class="meta-progress">{{ row.status.progress }}%</span>
        </div>
        <div class="app-item-flags">
          <span v-if="row.hasCoiIssue" class="flag flag-coi" title="利益冲突声明与自动核查结果矛盾">
            <svg viewBox="0 0 20 20" width="12" height="12"><path fill="currentColor" d="M10 2 1.5 17h17L10 2zm0 5c.5 0 .9.4.9.9v4.2a.9.9 0 1 1-1.8 0V7.9c0-.5.4-.9.9-.9zm0 8.2a1.1 1.1 0 1 1 0 2.2 1.1 1.1 0 0 1 0-2.2z"/></svg>
            冲突待处理
          </span>
          <span v-if="row.status.kind === 'reconfirm'" class="flag flag-rule">
            <svg viewBox="0 0 20 20" width="12" height="12"><path fill="currentColor" d="M10 1.5 12 4l2.8-.6.8 2.7 2.6 1.2-1.4 2.4 1.4 2.4-2.6 1.2-.8 2.7L12 15l-2 2.5-2-2.5-2.8.6-.8-2.7-2.6-1.2L3.2 9.3 1.8 6.9l2.6-1.2.8-2.7L8 3.4l2-1.9zm0 5.2a3.3 3.3 0 1 0 0 6.6 3.3 3.3 0 0 0 0-6.6z"/></svg>
            规则变更
          </span>
          <span v-if="row.status.kind === 'submitted'" class="flag flag-locked">
            <svg viewBox="0 0 20 20" width="12" height="12"><path fill="currentColor" d="M14 8V6a4 4 0 0 0-8 0v2H4a1 1 0 0 0-1 1v8a1 1 0 0 0 1 1h12a1 1 0 0 0 1-1V9a1 1 0 0 0-1-1h-2zM8 6a2 2 0 1 1 4 0v2H8V6z"/></svg>
            已锁定
          </span>
        </div>
      </button>
      <div v-if="filteredRows.length === 0" class="empty-list">
        没有符合筛选条件的申请
      </div>
    </nav>
  </aside>
</template>

<style scoped>
.sidebar {
  width: var(--sidebar-w);
  flex: none;
  height: calc(100vh - var(--topbar-h));
  position: sticky;
  top: var(--topbar-h);
  display: flex;
  flex-direction: column;
  gap: 12px;
  padding: 16px 14px 16px 18px;
  overflow-y: auto;
}
.batch-card {
  padding: 14px 16px;
  background: linear-gradient(160deg, #ffffff, #f3f6fe);
}
.batch-head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
  margin-bottom: 8px;
}
.batch-code { font-size: 11.5px; letter-spacing: 0.4px; }
.batch-name {
  font-size: 15px;
  line-height: 1.45;
  font-weight: 700;
  margin-bottom: 6px;
}
.batch-desc {
  font-size: 12.5px;
  color: var(--ink-500);
  line-height: 1.6;
  margin-bottom: 12px;
}
.progress-row {
  display: flex;
  align-items: center;
  gap: 10px;
}
.progress-track {
  flex: 1;
  height: 7px;
  border-radius: 999px;
  background: #e3e8f5;
  overflow: hidden;
}
.progress-fill {
  height: 100%;
  border-radius: 999px;
  background: linear-gradient(90deg, #3a5cc9, #177245);
  transition: width 0.4s ease;
}
.progress-text {
  font-size: 12px;
  font-weight: 700;
  color: var(--ink-700);
  white-space: nowrap;
}
.search-box {
  position: relative;
}
.search-icon {
  position: absolute;
  left: 11px;
  top: 50%;
  transform: translateY(-50%);
  color: var(--ink-400);
  pointer-events: none;
}
.search-input {
  padding-left: 33px;
  border-radius: 999px;
}
.filter-chips {
  display: flex;
  flex-wrap: wrap;
  gap: 6px;
}
.filter-chip {
  display: inline-flex;
  align-items: center;
  gap: 5px;
  border: 1px solid var(--line);
  background: var(--surface);
  color: var(--ink-500);
  border-radius: 999px;
  padding: 4px 10px;
  font-size: 12px;
  font-weight: 600;
  transition: all 0.15s ease;
}
.filter-chip:hover { border-color: var(--brand); color: var(--brand); }
.filter-chip.active {
  background: var(--brand);
  border-color: var(--brand);
  color: #fff;
}
.chip-count {
  font-size: 11px;
  background: rgba(0, 0, 0, 0.07);
  border-radius: 999px;
  padding: 0 6px;
  line-height: 1.7;
}
.filter-chip.active .chip-count { background: rgba(255, 255, 255, 0.25); }
.app-list {
  display: flex;
  flex-direction: column;
  gap: 10px;
  padding-right: 2px;
}
.app-item {
  text-align: left;
  width: 100%;
  border: 1px solid var(--line);
  background: var(--surface);
  border-radius: var(--radius);
  padding: 12px 14px;
  display: flex;
  flex-direction: column;
  gap: 7px;
  transition: border-color 0.15s ease, box-shadow 0.15s ease, transform 0.08s ease;
  box-shadow: var(--shadow-sm);
}
.app-item:hover {
  border-color: var(--brand);
  box-shadow: var(--shadow-md);
}
.app-item.selected {
  border-color: var(--brand);
  box-shadow: 0 0 0 2px rgba(47, 75, 179, 0.18), var(--shadow-md);
  background: linear-gradient(165deg, #ffffff, #f5f8ff);
}
.app-item-top {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
}
.app-code {
  font-size: 12px;
  font-weight: 700;
  color: var(--brand-deep);
  letter-spacing: 0.5px;
}
.app-title {
  font-size: 13.5px;
  font-weight: 700;
  line-height: 1.5;
  color: var(--ink-900);
  display: -webkit-box;
  -webkit-line-clamp: 2;
  -webkit-box-orient: vertical;
  overflow: hidden;
}
.app-item-meta {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
  font-size: 11.5px;
  color: var(--ink-400);
}
.meta-discipline {
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}
.meta-score {
  font-weight: 800;
  color: var(--green);
  flex: none;
}
.meta-progress {
  font-weight: 700;
  color: var(--brand);
  flex: none;
}
.app-item-flags {
  display: flex;
  flex-wrap: wrap;
  gap: 6px;
}
.flag {
  display: inline-flex;
  align-items: center;
  gap: 3px;
  font-size: 11px;
  font-weight: 700;
  padding: 2px 7px;
  border-radius: 6px;
}
.flag-coi { background: var(--red-soft); color: var(--red); }
.flag-rule { background: var(--amber-soft); color: var(--amber); }
.flag-locked { background: var(--green-soft); color: var(--green); }
.empty-list {
  text-align: center;
  color: var(--ink-400);
  font-size: 13px;
  padding: 32px 0;
}
</style>
