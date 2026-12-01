<script setup lang="ts">
import type { Person, ResearchTask } from '../types'
import { PRIORITIES } from '../data/seed'
import AppIcon from './AppIcon.vue'
import AssigneeAvatar from './AssigneeAvatar.vue'

const props = defineProps<{
  task: ResearchTask
  person: Person
  dependencies: ResearchTask[]
  isDragging: boolean
  noteDirty: boolean
}>()

const emit = defineEmits<{
  open: []
  dragstart: [taskId: string]
  dragend: []
  hover: [taskId: string, position: 'before' | 'after']
}>()

const onDragStart = (event: DragEvent) => {
  if (event.dataTransfer) {
    event.dataTransfer.effectAllowed = 'move'
    event.dataTransfer.setData('text/plain', props.task.id)
  }
  emit('dragstart', props.task.id)
}

const onDragOver = (event: DragEvent) => {
  event.preventDefault()
  event.stopPropagation()
  const target = event.currentTarget as HTMLElement
  const bounds = target.getBoundingClientRect()
  const position = event.clientY < bounds.top + bounds.height / 2 ? 'before' : 'after'
  emit('hover', props.task.id, position)
}
</script>

<template>
  <article
    class="task-card"
    :class="{
      'is-dragging': isDragging,
      'has-dependencies': dependencies.length > 0,
    }"
    draggable="true"
    tabindex="0"
    @dragstart="onDragStart"
    @dragend="emit('dragend')"
    @dragover="onDragOver"
    @click="emit('open')"
    @keydown.enter="emit('open')"
  >
    <div class="card-topline">
      <span class="task-code">{{ task.code }}</span>
      <span class="priority" :class="`priority-${task.priority}`">
        {{ PRIORITIES[task.priority] }}
      </span>
      <span class="drag-handle" title="拖动任务">
        <AppIcon name="grip" :size="16" />
      </span>
    </div>

    <h3>{{ task.title }}</h3>
    <p class="task-summary">{{ task.summary }}</p>

    <div v-if="dependencies.length" class="dependency-strip" title="前置依赖">
      <AppIcon name="link" :size="13" />
      <span>依赖</span>
      <span v-for="dependency in dependencies.slice(0, 2)" :key="dependency.id" class="dependency-code">
        {{ dependency.code }}
      </span>
      <span v-if="dependencies.length > 2" class="dependency-more">
        +{{ dependencies.length - 2 }}
      </span>
    </div>

    <div v-if="noteDirty" class="draft-flag">
      <span class="draft-dot" />
      未保存备注
    </div>

    <div class="card-footer">
      <AssigneeAvatar :person="person" :size="25" />
      <span class="due-date">
        <AppIcon name="calendar" :size="13" />
        {{ task.due }}
      </span>
    </div>
  </article>
</template>

<style scoped>
.task-card {
  position: relative;
  padding: 13px 14px 12px;
  border: 1px solid rgba(65, 62, 53, 0.11);
  border-radius: 12px;
  background: rgba(255, 254, 251, 0.96);
  box-shadow:
    0 1px 1px rgba(49, 45, 35, 0.04),
    0 5px 13px rgba(49, 45, 35, 0.035);
  cursor: grab;
  outline: none;
  transition:
    border-color 160ms ease,
    box-shadow 160ms ease,
    transform 160ms ease,
    opacity 160ms ease;
}

.task-card:hover {
  border-color: rgba(55, 79, 65, 0.28);
  box-shadow:
    0 2px 2px rgba(49, 45, 35, 0.04),
    0 9px 22px rgba(49, 45, 35, 0.07);
  transform: translateY(-1px);
}

.task-card:focus-visible {
  border-color: var(--accent);
  box-shadow: 0 0 0 3px rgba(64, 102, 82, 0.14);
}

.task-card:active {
  cursor: grabbing;
}

.task-card.is-dragging {
  opacity: 0.34;
  transform: scale(0.985);
}

.card-topline {
  display: flex;
  align-items: center;
  gap: 7px;
  min-height: 20px;
}

.task-code {
  color: var(--ink-3);
  font-family: var(--font-mono);
  font-size: 10px;
  font-weight: 600;
  letter-spacing: 0.06em;
}

.priority {
  padding: 2px 6px;
  border-radius: 99px;
  font-size: 9px;
  font-weight: 700;
  letter-spacing: 0.04em;
}

.priority-high {
  background: #f6e4df;
  color: #a24f3f;
}

.priority-medium {
  background: #ecece4;
  color: #6d6a5d;
}

.priority-low {
  background: #e8edf0;
  color: #607583;
}

.drag-handle {
  display: grid;
  margin-left: auto;
  padding: 2px;
  place-items: center;
  color: #aaa79d;
  opacity: 0;
  transition: opacity 140ms ease;
}

.task-card:hover .drag-handle,
.task-card:focus-visible .drag-handle {
  opacity: 1;
}

h3 {
  margin: 8px 0 5px;
  color: var(--ink-1);
  font-size: 14px;
  font-weight: 650;
  line-height: 1.48;
  letter-spacing: -0.012em;
}

.task-summary {
  display: -webkit-box;
  overflow: hidden;
  margin: 0;
  color: var(--ink-3);
  font-size: 11.5px;
  line-height: 1.58;
  -webkit-box-orient: vertical;
  -webkit-line-clamp: 2;
}

.dependency-strip {
  display: flex;
  overflow: hidden;
  align-items: center;
  gap: 5px;
  margin-top: 9px;
  color: #857a62;
  font-size: 10px;
  white-space: nowrap;
}

.dependency-code {
  padding: 2px 5px;
  border-radius: 4px;
  background: #f1ede2;
  color: #75684e;
  font-family: var(--font-mono);
  font-size: 9px;
  font-weight: 600;
}

.dependency-more {
  color: #99927f;
}

.draft-flag {
  display: inline-flex;
  align-items: center;
  gap: 5px;
  margin-top: 9px;
  padding: 3px 7px;
  border-radius: 5px;
  background: #f8efe0;
  color: #946b2c;
  font-size: 9.5px;
  font-weight: 650;
}

.draft-dot {
  width: 5px;
  height: 5px;
  border-radius: 50%;
  background: #c08a3d;
}

.card-footer {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
  margin-top: 12px;
  padding-top: 10px;
  border-top: 1px solid rgba(64, 61, 50, 0.075);
}

.due-date {
  display: inline-flex;
  align-items: center;
  gap: 4px;
  color: var(--ink-3);
  font-family: var(--font-mono);
  font-size: 9.5px;
  white-space: nowrap;
}
</style>
