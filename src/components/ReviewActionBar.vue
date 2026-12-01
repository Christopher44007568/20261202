<script setup lang="ts">
import type { ValidationIssue } from '../types'
import { formatClock } from '../domain/review'

defineProps<{
  issues: ValidationIssue[]
  attempted: boolean
  updatedAt: string
  versionNo: number
}>()

const emit = defineEmits<{ (event: 'submit'): void }>()
</script>

<template>
  <div class="action-bar card" :class="{ shake: attempted && issues.length > 0 }">
    <div class="action-status">
      <template v-if="issues.length > 0">
        <div class="status-title status-block">
          <svg viewBox="0 0 20 20" width="17" height="17" aria-hidden="true">
            <path fill="currentColor" d="M10 2 1.5 17h17L10 2zm0 5c.5 0 .9.4.9.9v4.2a.9.9 0 1 1-1.8 0V7.9c0-.5.4-.9.9-.9zm0 8.2a1.1 1.1 0 1 1 0 2.2 1.1 1.1 0 0 1 0-2.2z"/>
          </svg>
          提交被阻止：{{ issues.length }} 项问题需处理
        </div>
        <ul class="issue-list">
          <li v-for="(issue, index) in issues" :key="index">{{ issue.message }}</li>
        </ul>
      </template>
      <template v-else>
        <div class="status-title status-ok">
          <svg viewBox="0 0 20 20" width="17" height="17" aria-hidden="true">
            <path fill="currentColor" d="M10 2a8 8 0 1 0 0 16 8 8 0 0 0 0-16zm-1.2 12.4-3-3 1.4-1.4 1.6 1.6 4.6-4.6 1.4 1.4-6 6z"/>
          </svg>
          校验通过：评分完整、分值合法、COI 声明一致，可以锁定提交
        </div>
        <p class="autosave tiny muted">草稿已于 {{ formatClock(updatedAt) }} 自动保存到本机；切换申请或刷新页面不会丢失。</p>
      </template>
    </div>
    <div class="action-buttons">
      <span class="target-version tiny muted">提交后生成 v{{ versionNo }} 只读版本</span>
      <button type="button" class="btn btn-primary submit-btn" @click="emit('submit')">
        <svg class="icon" viewBox="0 0 20 20" aria-hidden="true">
          <path fill="currentColor" d="M10 1a1 1 0 0 1 1 1v10.6l3.3-3.3 1.4 1.4-6.2 6.2-6.2-6.2 1.4-1.4L9 12.6V2a1 1 0 0 1 1-1zM3 16a1 1 0 0 1 1-1h12a1 1 0 1 1 0 2H4a1 1 0 0 1-1-1z"/>
        </svg>
        锁定并提交评审
      </button>
    </div>
  </div>
</template>

<style scoped>
.action-bar {
  padding: 14px 16px;
  display: flex;
  align-items: flex-start;
  justify-content: space-between;
  gap: 16px;
  position: sticky;
  bottom: 12px;
  z-index: 20;
  box-shadow: var(--shadow-md);
  border-color: var(--line-strong);
  background: rgba(255, 255, 255, 0.97);
  backdrop-filter: blur(6px);
}
.action-status { min-width: 0; flex: 1; }
.status-title {
  display: flex;
  align-items: center;
  gap: 7px;
  font-size: 13.5px;
  font-weight: 800;
}
.status-block { color: var(--red); }
.status-ok { color: var(--green); }
.issue-list {
  list-style: none;
  margin: 8px 0 0;
  padding: 0;
  max-height: 132px;
  overflow-y: auto;
  display: flex;
  flex-direction: column;
  gap: 4px;
}
.issue-list li {
  font-size: 12.5px;
  line-height: 1.5;
  color: #7a2730;
  background: var(--red-soft);
  border-radius: 7px;
  padding: 5px 10px;
}
.autosave { margin-top: 6px; line-height: 1.5; }
.action-buttons {
  display: flex;
  flex-direction: column;
  align-items: flex-end;
  gap: 6px;
  flex: none;
}
.target-version { white-space: nowrap; }
.submit-btn { padding: 11px 22px; font-size: 14.5px; }
@media (max-width: 860px) {
  .action-bar { flex-direction: column; position: static; }
  .action-buttons { width: 100%; align-items: stretch; }
  .submit-btn { width: 100%; }
  .target-version { text-align: center; }
}
</style>
