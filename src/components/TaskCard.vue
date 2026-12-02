<script setup lang="ts">
import { computed } from 'vue'
import type { ShiftTask } from '../types'
import { formatShortDateTime } from '../utils/date'
import AppIcon from './AppIcon.vue'

const props = defineProps<{
  task: ShiftTask
}>()

const emit = defineEmits<{
  open: [taskId: string]
}>()

const priorityMeta = computed(() => {
  const map = {
    urgent: { label: '紧急', className: 'priority-urgent' },
    high: { label: '高', className: 'priority-high' },
    normal: { label: '普通', className: 'priority-normal' },
    low: { label: '低', className: 'priority-low' },
  }
  return map[props.task.priority]
})

const statusLabel = computed(() => {
  const map = {
    pending: '待处理',
    in_progress: '进行中',
    blocked: '受阻',
    done: '已完成',
  }
  return map[props.task.status]
})

const protectedLabels: Record<string, string> = {
  title: '标题',
  detail: '详情',
  status: '状态',
  priority: '优先级',
  tags: '标签',
  dueAt: '截止时间',
  takeoverAllowed: '接管权限',
}

function protectedValue(field: string): string {
  const task = props.task
  if (field === 'title') return task.title
  if (field === 'detail') return task.detail
  if (field === 'status') return statusLabel.value
  if (field === 'priority') return priorityMeta.value.label
  if (field === 'tags') return task.tags.join('、')
  if (field === 'dueAt') return formatShortDateTime(task.dueAt)
  if (field === 'takeoverAllowed') return task.takeoverAllowed ? '可接管' : '仅同步'
  return ''
}

function onDragStart(event: DragEvent): void {
  if (!event.dataTransfer) return
  event.dataTransfer.effectAllowed = 'move'
  event.dataTransfer.setData('text/task-id', props.task.id)
  event.dataTransfer.setData('text/plain', props.task.id)
}
</script>

<template>
  <article
    class="task-card"
    :class="[`card-${task.status}`, { 'has-protection': task.protectedFields.length }]"
    :data-item-id="task.id"
    :data-status="task.status"
    :data-protected-fields="task.protectedFields.join(',')"
    :data-takeover-allowed="String(task.takeoverAllowed)"
    draggable="true"
    tabindex="0"
    @click="emit('open', task.id)"
    @keydown.enter="emit('open', task.id)"
    @dragstart="onDragStart"
  >
    <div class="card-topline">
      <span class="status-label">
        <i></i>
        {{ statusLabel }}
      </span>
      <span class="priority-label" :class="priorityMeta.className">
        P {{ priorityMeta.label }}
      </span>
      <template v-if="task.origin === 'handover'">
        <span v-if="task.takeoverAllowed" class="takeover-label takeover-yes">
          <AppIcon name="swap" :size="10" />
          可接管
        </span>
        <span v-else class="takeover-label takeover-no">
          <AppIcon name="eye" :size="10" />
          仅同步
        </span>
      </template>
      <span
        v-if="task.protectedFields.length"
        class="protected-shield"
        title="含接收方改写并受保护的字段"
      >
        <AppIcon name="shield" :size="12" />
      </span>
    </div>

    <div
      v-if="task.protectedFields.length"
      class="protected-tooltip"
      data-testid="protected-fields"
    >
      <span
        v-for="field in task.protectedFields"
        :key="field"
        class="protected-pill"
        :data-protected-field="field"
      >
        {{ protectedLabels[field] }}：保留本地「{{ protectedValue(field) }}」
      </span>
    </div>

    <h3 class="task-title">{{ task.title }}</h3>
    <p v-if="task.detail" class="task-detail">{{ task.detail }}</p>

    <div v-if="task.tags.length" class="tag-row">
      <span v-for="tag in task.tags.slice(0, 4)" :key="tag" class="tag">
        # {{ tag }}
      </span>
    </div>

    <div class="card-foot">
      <span class="due" :class="{ overdue: task.status !== 'done' && task.dueAt && new Date(task.dueAt) < new Date() }">
        <AppIcon name="clock" :size="11" />
        {{ formatShortDateTime(task.dueAt) }}
      </span>
      <span class="count" title="备注">
        <AppIcon name="note" :size="11" />
        {{ task.notes.length }}
      </span>
      <span class="count" title="附件引用">
        <AppIcon name="paperclip" :size="11" />
        {{ task.attachments.length }}
      </span>
      <span v-if="task.sourceRoleName" class="source">
        <AppIcon name="swap" :size="11" />
        {{ task.sourceRoleName }}
      </span>
    </div>
  </article>
</template>

<style scoped>
.task-card {
  position: relative;
  min-height: 194px;
  padding: 14px 14px 11px;
  overflow: visible;
  border: 1px solid #e2e7f0;
  border-radius: 10px;
  background: #fff;
  box-shadow: 0 3px 10px rgba(31, 40, 74, 0.055);
  cursor: pointer;
  outline: none;
  transition:
    transform 0.16s ease,
    box-shadow 0.16s ease,
    border-color 0.16s ease;
}

.task-card::before {
  position: absolute;
  top: 10px;
  bottom: 10px;
  left: -1px;
  width: 2px;
  border-radius: 2px;
  background: transparent;
  content: "";
}

.task-card:hover,
.task-card:focus-visible {
  z-index: 5;
  border-color: #cfd6e6;
  box-shadow: 0 9px 23px rgba(31, 40, 74, 0.11);
  transform: translateY(-2px);
}

.card-in_progress::before {
  background: #4d7edb;
}

.card-blocked {
  border-color: #f0d9b5;
  background: linear-gradient(165deg, #fffdf8, #fff 40%);
}

.card-blocked::before {
  background: #eea026;
}

.card-done {
  opacity: 0.78;
}

.card-done::before {
  background: #25a875;
}

.card-topline {
  display: flex;
  align-items: center;
  min-height: 18px;
  gap: 5px;
}

.status-label,
.priority-label,
.takeover-label {
  display: inline-flex;
  align-items: center;
  gap: 3px;
  min-height: 18px;
  padding: 1px 6px;
  border-radius: 4px;
  font-size: 9px;
  font-weight: 650;
  line-height: 1;
}

.status-label {
  color: #6a748b;
  background: #f1f4f9;
}

.status-label i {
  width: 4px;
  height: 4px;
  border-radius: 50%;
  background: #8993a7;
}

.card-in_progress .status-label {
  color: #4776c6;
  background: #eaf1ff;
}

.card-in_progress .status-label i {
  background: #4d7edb;
}

.card-blocked .status-label {
  color: #cb5864;
  background: #fff0f1;
}

.card-blocked .status-label i {
  background: #e75768;
}

.card-done .status-label {
  color: #299571;
  background: #e9f8f1;
}

.card-done .status-label i {
  background: #25a875;
}

.priority-label {
  color: #8c7350;
  background: #fbf5e9;
}

.priority-urgent {
  color: #d94b59;
  background: #fff0f1;
}

.priority-normal {
  color: #7b8497;
  background: #f2f4f8;
}

.priority-low {
  color: #8190a3;
  background: #f0f5fa;
}

.takeover-label {
  font-weight: 550;
}

.takeover-yes {
  color: #159579;
  background: #e9f8f3;
}

.takeover-no {
  color: #7c869a;
  background: #f0f2f6;
}

.protected-shield {
  display: grid;
  width: 18px;
  height: 18px;
  margin-left: auto;
  place-items: center;
  border-radius: 50%;
  color: #d78a22;
  background: #fff4e3;
}

.protected-tooltip {
  position: absolute;
  z-index: 10;
  top: 36px;
  right: 10px;
  display: grid;
  width: max-content;
  max-width: 260px;
  gap: 3px;
  padding: 7px;
  border: 1px solid #efdfc7;
  border-radius: 7px;
  background: #fffaf1;
  box-shadow: 0 8px 22px rgba(75, 57, 32, 0.12);
  opacity: 0;
  pointer-events: none;
  transform: translateY(-3px);
  transition:
    opacity 0.15s ease,
    transform 0.15s ease;
}

.task-card:hover .protected-tooltip,
.task-card:focus-within .protected-tooltip {
  opacity: 1;
  transform: translateY(0);
}

.protected-pill {
  color: #9b691e;
  font-size: 9px;
  line-height: 1.5;
}

.task-title {
  display: -webkit-box;
  margin-top: 8px;
  overflow: hidden;
  color: #282d43;
  font-size: 13.5px;
  font-weight: 700;
  letter-spacing: 0.005em;
  line-height: 1.42;
  -webkit-box-orient: vertical;
  -webkit-line-clamp: 2;
}

.task-detail {
  display: -webkit-box;
  margin-top: 7px;
  overflow: hidden;
  color: #778197;
  font-size: 10.5px;
  line-height: 1.62;
  -webkit-box-orient: vertical;
  -webkit-line-clamp: 2;
}

.tag-row {
  display: flex;
  flex-wrap: wrap;
  gap: 4px;
  margin-top: 10px;
}

.tag-row .tag {
  color: #78839a;
  font-size: 9px;
}

.card-foot {
  display: flex;
  align-items: center;
  gap: 8px;
  margin-top: 11px;
  padding-top: 9px;
  border-top: 1px dashed #e7eaf1;
  color: #929bad;
  font-size: 9px;
}

.due,
.count,
.source {
  display: inline-flex;
  align-items: center;
  gap: 3px;
  white-space: nowrap;
}

.due {
  overflow: hidden;
  text-overflow: ellipsis;
}

.due.overdue {
  color: #df5a67;
}

.source {
  margin-left: auto;
  color: #5c9a88;
  font-weight: 550;
}
</style>
