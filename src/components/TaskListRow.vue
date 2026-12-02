<script setup lang="ts">
import type { ShiftTask } from '../types'
import { formatShortDateTime } from '../utils/date'
import AppIcon from './AppIcon.vue'

defineProps<{
  task: ShiftTask
}>()

const emit = defineEmits<{
  open: [taskId: string]
}>()

const statusLabels = {
  pending: '待处理',
  in_progress: '进行中',
  blocked: '受阻',
  done: '已完成',
}
</script>

<template>
  <button
    class="job-row"
    type="button"
    :data-item-id="task.id"
    @click="emit('open', task.id)"
  >
    <span class="job-state" :class="`job-state-${task.status}`">
      <i></i>
      {{ statusLabels[task.status] }}
    </span>
    <span class="job-copy">
      <strong>{{ task.title }}</strong>
      <small>{{ task.detail || '暂无详情' }}</small>
    </span>
    <span class="job-meta">
      <span>{{ formatShortDateTime(task.dueAt) }}</span>
      <span>{{ task.notes.length }} 备注 · {{ task.attachments.length }} 附件</span>
    </span>
    <AppIcon name="arrow" :size="14" />
  </button>
</template>

<style scoped>
.job-row {
  display: flex;
  align-items: center;
  width: 100%;
  min-height: 64px;
  gap: 15px;
  padding: 10px 14px;
  border: 1px solid #e3e8f1;
  border-radius: 10px;
  color: #30364c;
  background: #fff;
  text-align: left;
  box-shadow: 0 2px 8px rgba(31, 40, 74, 0.04);
  transition:
    border-color 0.15s ease,
    box-shadow 0.15s ease;
}

.job-row:hover {
  border-color: #cfd5e4;
  box-shadow: 0 7px 18px rgba(31, 40, 74, 0.08);
}

.job-state {
  display: flex;
  width: 62px;
  flex: 0 0 62px;
  align-items: center;
  gap: 5px;
  color: #7b8498;
  font-size: 10px;
}

.job-state i {
  width: 6px;
  height: 6px;
  border-radius: 50%;
  background: #929bad;
}

.job-state-in_progress {
  color: #4776c6;
}

.job-state-in_progress i {
  background: #4d7edb;
}

.job-state-blocked {
  color: #cc5966;
}

.job-state-blocked i {
  background: #e55768;
}

.job-state-done {
  color: #299571;
}

.job-state-done i {
  background: #25a875;
}

.job-copy {
  display: grid;
  flex: 1;
  min-width: 0;
  gap: 4px;
}

.job-copy strong {
  overflow: hidden;
  font-size: 13px;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.job-copy small {
  overflow: hidden;
  color: #828ba0;
  font-size: 10px;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.job-meta {
  display: grid;
  flex: 0 0 160px;
  gap: 3px;
  color: #8992a6;
  font-size: 9px;
  text-align: right;
}

.icon {
  color: #9ba4b6;
}

@media (max-width: 620px) {
  .job-meta {
    display: none;
  }
}
</style>
