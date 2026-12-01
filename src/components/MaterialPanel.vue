<script setup lang="ts">
import type { Application } from '../types'

defineProps<{ app: Application }>()

const sections = [
  { key: 'abstract', title: '一、项目摘要', field: 'abstract' as const },
  { key: 'objectives', title: '二、研究目标与内容', field: 'objectives' as const },
  { key: 'methodology', title: '三、研究方案与技术路线', field: 'methodology' as const },
  { key: 'foundation', title: '四、研究基础与团队条件', field: 'foundation' as const }
]
</script>

<template>
  <section class="material-panel">
    <div class="anonymity-banner">
      <span class="anon-icon" aria-hidden="true">
        <svg viewBox="0 0 24 24" width="18" height="18">
          <path fill="currentColor" d="M12 2a5 5 0 0 1 5 5v3h1a2 2 0 0 1 2 2v8a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2v-8a2 2 0 0 1 2-2h1V7a5 5 0 0 1 5-5zm3 8V7a3 3 0 1 0-6 0v3h6z"/>
        </svg>
      </span>
      <div class="anon-text">
        <strong>匿名评审材料</strong>
        <span>申请人姓名、单位与团队身份信息已脱敏；系统仅在本机使用封存身份做利益冲突核查，不会在材料中展示。</span>
      </div>
      <span class="badge badge-teal badge-plain anon-tag">双盲 · 离线</span>
    </div>

    <div class="card material-head">
      <div class="material-code-row">
        <span class="app-code-tag">{{ app.code }}</span>
        <span class="badge badge-gray badge-plain">{{ app.discipline }}</span>
      </div>
      <h2 class="material-title">{{ app.title }}</h2>
      <div class="material-meta-grid">
        <div class="meta-item">
          <span class="meta-label">申请负责人</span>
          <span class="meta-value masked">████████（已匿名）</span>
        </div>
        <div class="meta-item">
          <span class="meta-label">申请单位</span>
          <span class="meta-value masked">████████（已匿名）</span>
        </div>
        <div class="meta-item">
          <span class="meta-label">研究周期</span>
          <span class="meta-value">{{ app.duration }}</span>
        </div>
        <div class="meta-item">
          <span class="meta-label">申请经费</span>
          <span class="meta-value">{{ app.budgetWan }} 万元</span>
        </div>
      </div>
      <div class="keyword-row">
        <span class="meta-label">关键词</span>
        <div class="keywords">
          <span v-for="keyword in app.keywords" :key="keyword" class="keyword">{{ keyword }}</span>
        </div>
      </div>
    </div>

    <article v-for="section in sections" :key="section.key" class="card material-section fade-up">
      <h3 class="section-title"><span class="index">§</span>{{ section.title }}</h3>
      <p class="material-paragraph">{{ app[section.field] }}</p>
    </article>

    <div class="material-end muted tiny">— 材料完 · 请对照评分规则逐项给出分数与评分依据 —</div>
  </section>
</template>

<style scoped>
.material-panel {
  display: flex;
  flex-direction: column;
  gap: 14px;
  min-width: 0;
}
.anonymity-banner {
  display: flex;
  align-items: center;
  gap: 12px;
  padding: 12px 16px;
  border-radius: var(--radius);
  border: 1px solid #bfe3e6;
  background: linear-gradient(120deg, var(--teal-soft), #f0fafb);
}
.anon-icon {
  width: 36px;
  height: 36px;
  border-radius: 10px;
  background: var(--teal);
  color: #fff;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  flex: none;
}
.anon-text {
  display: flex;
  flex-direction: column;
  gap: 2px;
  flex: 1;
  font-size: 12.5px;
  line-height: 1.55;
  color: #23545b;
}
.anon-text strong { font-size: 13.5px; color: var(--teal); }
.anon-tag { flex: none; }
.material-head { padding: 18px 20px; }
.material-code-row {
  display: flex;
  align-items: center;
  gap: 10px;
  margin-bottom: 10px;
}
.app-code-tag {
  font-size: 12.5px;
  font-weight: 800;
  letter-spacing: 1px;
  color: #fff;
  background: var(--brand-deep);
  border-radius: 7px;
  padding: 3px 10px;
}
.material-title {
  font-size: 20px;
  line-height: 1.5;
  font-weight: 800;
  color: var(--ink-900);
  margin-bottom: 16px;
}
.material-meta-grid {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 10px 18px;
  padding: 14px 0;
  border-top: 1px dashed var(--line-strong);
  border-bottom: 1px dashed var(--line-strong);
}
.meta-item {
  display: flex;
  flex-direction: column;
  gap: 3px;
  min-width: 0;
}
.meta-label {
  font-size: 11.5px;
  color: var(--ink-400);
  font-weight: 600;
}
.meta-value {
  font-size: 13.5px;
  font-weight: 600;
  color: var(--ink-700);
}
.masked {
  letter-spacing: 2px;
  color: var(--ink-400);
  font-family: ui-monospace, "SFMono-Regular", Menlo, monospace;
}
.keyword-row {
  display: flex;
  align-items: flex-start;
  gap: 10px;
  margin-top: 14px;
}
.keyword-row .meta-label { padding-top: 5px; flex: none; }
.keywords { display: flex; flex-wrap: wrap; gap: 7px; }
.keyword {
  font-size: 12px;
  font-weight: 600;
  color: var(--brand-deep);
  background: var(--brand-soft);
  border-radius: 6px;
  padding: 3px 9px;
}
.material-section { padding: 18px 20px; }
.material-section .section-title { margin-bottom: 12px; }
.material-paragraph {
  font-size: 14px;
  line-height: 1.95;
  color: #33405f;
  text-align: justify;
  white-space: pre-wrap;
}
.material-end {
  text-align: center;
  padding: 6px 0 18px;
}
@media (max-width: 720px) {
  .material-meta-grid { grid-template-columns: 1fr; }
  .anon-tag { display: none; }
}
</style>
