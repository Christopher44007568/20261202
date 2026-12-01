<script setup lang="ts">
import { computed } from 'vue'
import {
  exportBackup,
  resetWorkspace,
  ruleForBatch,
  selectBatch,
  state
} from '../store/store'

const emit = defineEmits<{ (event: 'open-rules'): void }>()

const currentRule = computed(() => ruleForBatch(state.ui.selectedBatchId))

function onBatchChange(event: Event): void {
  const target = event.target as HTMLSelectElement
  selectBatch(target.value)
}

function onReset(): void {
  if (window.confirm('确定恢复初始演示数据吗？\n当前浏览器中的全部草稿、提交版本与规则修订都会被重置为种子数据。')) {
    resetWorkspace()
  }
}
</script>

<template>
  <header class="topbar">
    <div class="brand">
      <span class="brand-mark" aria-hidden="true">
        <svg viewBox="0 0 24 24" width="22" height="22">
          <path fill="#fff" d="M12 2 3 6.5v11L12 22l9-4.5v-11L12 2zm0 2.3 6.6 3.3L12 10.9 5.4 7.6 12 4.3zM5 9.3l6 3v7.4l-6-3V9.3zm14 0v7.4l-6 3v-7.4l6-3z"/>
        </svg>
      </span>
      <div class="brand-text">
        <strong>研基评审工作台</strong>
        <span>Offline Fund Review Workspace · 数据仅存本机浏览器</span>
      </div>
    </div>

    <div class="batch-switch">
      <label for="batch-select" class="batch-label">评审批次</label>
      <div class="select-wrap">
        <select id="batch-select" class="select batch-select" :value="state.ui.selectedBatchId" @change="onBatchChange">
          <option v-for="batch in state.batches" :key="batch.id" :value="batch.id">
            {{ batch.name }}（{{ batch.code }}）
          </option>
        </select>
        <svg class="select-caret" viewBox="0 0 20 20" width="14" height="14" aria-hidden="true">
          <path fill="currentColor" d="M5.5 7.5 10 12l4.5-4.5z"/>
        </svg>
      </div>
    </div>

    <div class="top-actions">
      <span class="save-state" title="所有编辑都会即时写入浏览器本地存储，刷新或切换申请不会丢失">
        <span class="save-dot"></span>
        本地自动保存
      </span>
      <button class="btn" type="button" @click="emit('open-rules')">
        <svg class="icon" viewBox="0 0 20 20" aria-hidden="true">
          <path fill="currentColor" d="M10 1.5 12 4l2.8-.6.8 2.7 2.6 1.2-1.4 2.4 1.4 2.4-2.6 1.2-.8 2.7L12 15l-2 2.5-2-2.5-2.8.6-.8-2.7-2.6-1.2L3.2 9.3 1.8 6.9l2.6-1.2.8-2.7L8 3.4l2-1.9zm0 5.2a3.3 3.3 0 1 0 0 6.6 3.3 3.3 0 0 0 0-6.6z"/>
        </svg>
        评分规则
        <span v-if="currentRule" class="rule-ver">v{{ currentRule.version }}</span>
      </button>
      <button class="btn btn-ghost" type="button" title="导出完整工作区 JSON 备份" @click="exportBackup">
        <svg class="icon" viewBox="0 0 20 20" aria-hidden="true">
          <path fill="currentColor" d="M10 2a1 1 0 0 1 1 1v8.6l2.3-2.3 1.4 1.4-4.7 4.7-4.7-4.7 1.4-1.4L9 11.6V3a1 1 0 0 1 1-1zM3 15a1 1 0 0 1 1-1h12a1 1 0 1 1 0 2H4a1 1 0 0 1-1-1z"/>
        </svg>
        备份
      </button>
      <button class="btn btn-ghost" type="button" title="重置为演示种子数据" @click="onReset">
        <svg class="icon" viewBox="0 0 20 20" aria-hidden="true">
          <path fill="currentColor" d="M10 3a7 7 0 1 1-6.3 4H2l2.6-3.2L7.2 7H5.4A5 5 0 1 0 10 5c1.4 0 2.7.6 3.6 1.5l1.4-1.4A7 7 0 0 0 10 3z"/>
        </svg>
        重置
      </button>
      <div class="reviewer-chip" :title="`${state.reviewer.title}｜${state.reviewer.affiliation}`">
        <span class="avatar">{{ state.reviewer.name.slice(0, 1) }}</span>
        <span class="reviewer-meta">
          <strong>{{ state.reviewer.name }}</strong>
          <small>{{ state.reviewer.affiliation }}</small>
        </span>
      </div>
    </div>
  </header>
</template>

<style scoped>
.topbar {
  height: var(--topbar-h);
  display: flex;
  align-items: center;
  gap: 18px;
  padding: 0 20px;
  background: linear-gradient(100deg, #16203a 0%, #1f3480 58%, #2f4bb3 100%);
  color: #fff;
  position: sticky;
  top: 0;
  z-index: 50;
  box-shadow: 0 2px 14px rgba(15, 23, 42, 0.25);
}
.brand {
  display: flex;
  align-items: center;
  gap: 11px;
  flex: none;
}
.brand-mark {
  width: 38px;
  height: 38px;
  border-radius: 11px;
  background: rgba(255, 255, 255, 0.14);
  border: 1px solid rgba(255, 255, 255, 0.22);
  display: inline-flex;
  align-items: center;
  justify-content: center;
}
.brand-text {
  display: flex;
  flex-direction: column;
  gap: 1px;
}
.brand-text strong {
  font-size: 16.5px;
  letter-spacing: 0.5px;
}
.brand-text span {
  font-size: 11px;
  color: rgba(255, 255, 255, 0.66);
}
.batch-switch {
  display: flex;
  align-items: center;
  gap: 9px;
  min-width: 0;
  flex: 1;
  justify-content: center;
}
.batch-label {
  font-size: 12px;
  color: rgba(255, 255, 255, 0.72);
  flex: none;
}
.select-wrap {
  position: relative;
  min-width: 320px;
  max-width: 520px;
  flex: 1;
}
.batch-select {
  appearance: none;
  background: rgba(255, 255, 255, 0.12);
  border-color: rgba(255, 255, 255, 0.25);
  color: #fff;
  padding: 8px 34px 8px 12px;
  font-weight: 600;
  text-overflow: ellipsis;
}
.batch-select option {
  color: var(--ink-900);
  background: #fff;
}
.batch-select:focus {
  border-color: rgba(255, 255, 255, 0.7);
  box-shadow: 0 0 0 3px rgba(255, 255, 255, 0.16);
  background: rgba(255, 255, 255, 0.18);
}
.select-caret {
  position: absolute;
  right: 11px;
  top: 50%;
  transform: translateY(-50%);
  color: rgba(255, 255, 255, 0.8);
  pointer-events: none;
}
.top-actions {
  display: flex;
  align-items: center;
  gap: 8px;
  flex: none;
}
.top-actions .btn {
  background: rgba(255, 255, 255, 0.1);
  border-color: rgba(255, 255, 255, 0.22);
  color: #fff;
}
.top-actions .btn:hover {
  background: rgba(255, 255, 255, 0.2);
  border-color: rgba(255, 255, 255, 0.45);
  color: #fff;
}
.top-actions .btn-ghost {
  background: transparent;
  border-color: transparent;
}
.top-actions .btn-ghost:hover {
  background: rgba(255, 255, 255, 0.14);
}
.rule-ver {
  background: rgba(255, 255, 255, 0.2);
  border-radius: 999px;
  padding: 0 7px;
  font-size: 11px;
  font-weight: 700;
}
.save-state {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  font-size: 12px;
  color: rgba(255, 255, 255, 0.78);
  margin-right: 4px;
}
.save-dot {
  width: 7px;
  height: 7px;
  border-radius: 50%;
  background: #4ade80;
  box-shadow: 0 0 0 3px rgba(74, 222, 128, 0.18);
}
.reviewer-chip {
  display: flex;
  align-items: center;
  gap: 9px;
  padding: 4px 12px 4px 4px;
  border-radius: 999px;
  background: rgba(255, 255, 255, 0.12);
  border: 1px solid rgba(255, 255, 255, 0.2);
  margin-left: 4px;
}
.avatar {
  width: 32px;
  height: 32px;
  border-radius: 50%;
  background: linear-gradient(135deg, #7aa2ff, #b79bff);
  display: inline-flex;
  align-items: center;
  justify-content: center;
  font-weight: 700;
  font-size: 14px;
}
.reviewer-meta {
  display: flex;
  flex-direction: column;
  line-height: 1.25;
}
.reviewer-meta strong { font-size: 13px; }
.reviewer-meta small {
  font-size: 10.5px;
  color: rgba(255, 255, 255, 0.68);
  max-width: 150px;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}
@media (max-width: 1280px) {
  .save-state { display: none; }
  .brand-text span { display: none; }
  .select-wrap { min-width: 240px; }
}
@media (max-width: 1024px) {
  .reviewer-meta small { display: none; }
  .batch-label { display: none; }
}
</style>
