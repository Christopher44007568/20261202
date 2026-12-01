<script setup lang="ts">
import type { ResearchTask, StageDefinition, StageId } from '../types'
import { getDependencies, getPerson, noteIsDirty } from '../lib/board'
import AppIcon from './AppIcon.vue'
import TaskCard from './TaskCard.vue'

const props = defineProps<{
  stage: StageDefinition
  tasks: ResearchTask[]
  allTasks: ResearchTask[]
  draggingId: string | null
  dropStage: StageId | null
  dropBeforeId: string | null
  isFiltered: boolean
}>()

const emit = defineEmits<{
  open: [taskId: string]
  add: [stage: StageId]
  dragstart: [taskId: string]
  dragend: []
  hover: [taskId: string, position: 'before' | 'after']
  stageHover: [stage: StageId]
  drop: [stage: StageId]
}>()

const showsDropBefore = (taskId: string) =>
  props.dropStage === props.stage.id && props.dropBeforeId === taskId

const showsDropTail = () =>
  props.dropStage === props.stage.id &&
  props.dropBeforeId === null &&
  props.draggingId !== null
</script>

<template>
  <section
    class="board-column"
    :class="{ 'is-drop-stage': dropStage === stage.id && draggingId }"
    :style="{ '--stage-color': stage.color, '--stage-tint': stage.tint }"
    @dragover.prevent="emit('stageHover', stage.id)"
    @drop.prevent.stop="emit('drop', stage.id)"
  >
    <header class="column-header">
      <div class="stage-index">{{ stage.kicker }}</div>
      <div class="stage-title-row">
        <h2>{{ stage.label }}</h2>
        <span class="task-count">{{ tasks.length }}</span>
        <button class="icon-button add-task" type="button" title="在此阶段新建任务" @click="emit('add', stage.id)">
          <AppIcon name="plus" :size="15" />
        </button>
      </div>
      <p>{{ stage.description }}</p>
    </header>

    <div class="task-list">
      <TransitionGroup name="card-list" tag="div" class="cards">
        <div
          v-for="task in tasks"
          :key="task.id"
          class="card-slot"
          :class="{
            'drop-before': showsDropBefore(task.id),
          }"
        >
          <TaskCard
            :task="task"
            :person="getPerson(task.assigneeId)"
            :dependencies="getDependencies(allTasks, task)"
            :is-dragging="draggingId === task.id"
            :note-dirty="noteIsDirty(task)"
            @open="emit('open', task.id)"
            @dragstart="emit('dragstart', $event)"
            @dragend="emit('dragend')"
            @hover="(taskId, position) => emit('hover', taskId, position)"
          />
        </div>
      </TransitionGroup>

      <div v-if="tasks.length === 0" class="empty-state">
        <span class="empty-mark"><AppIcon name="spark" :size="19" /></span>
        <strong>{{ isFiltered ? '没有匹配任务' : '阶段尚未开始' }}</strong>
        <span>{{ isFiltered ? '试试清除筛选条件' : '从这里添加第一项任务' }}</span>
      </div>

      <div class="drop-tail" :class="{ active: showsDropTail() }">
        <span>{{ showsDropTail() ? '松手放到此处' : '拖动任务到这里' }}</span>
      </div>
    </div>

    <footer class="column-footer">
      <button type="button" @click="emit('add', stage.id)">
        <AppIcon name="plus" :size="14" />
        添加任务
      </button>
    </footer>
  </section>
</template>

<style scoped>
.board-column {
  display: flex;
  overflow: hidden;
  flex-direction: column;
  min-width: 0;
  border: 1px solid rgba(69, 65, 53, 0.09);
  border-radius: 16px;
  background:
    linear-gradient(180deg, color-mix(in srgb, var(--stage-tint) 72%, white) 0%, rgba(250, 249, 244, 0.92) 100%);
  transition:
    border-color 160ms ease,
    box-shadow 160ms ease;
}

.board-column.is-drop-stage {
  border-color: color-mix(in srgb, var(--stage-color) 44%, transparent);
  box-shadow: inset 0 0 0 1px color-mix(in srgb, var(--stage-color) 13%, transparent);
}

.column-header {
  position: relative;
  padding: 15px 15px 11px;
}

.column-header::before {
  position: absolute;
  top: 0;
  right: 15px;
  left: 15px;
  height: 2px;
  border-radius: 0 0 2px 2px;
  background: var(--stage-color);
  content: '';
  opacity: 0.72;
}

.stage-index {
  margin-bottom: 4px;
  color: var(--stage-color);
  font-family: var(--font-mono);
  font-size: 8.5px;
  font-weight: 700;
  letter-spacing: 0.18em;
}

.stage-title-row {
  display: flex;
  align-items: center;
  gap: 7px;
}

h2 {
  margin: 0;
  color: var(--ink-1);
  font-size: 14px;
  font-weight: 680;
  letter-spacing: -0.01em;
}

.task-count {
  display: inline-grid;
  min-width: 20px;
  height: 18px;
  padding: 0 5px;
  place-items: center;
  border-radius: 99px;
  background: color-mix(in srgb, var(--stage-color) 10%, transparent);
  color: var(--stage-color);
  font-family: var(--font-mono);
  font-size: 9px;
  font-weight: 700;
}

.add-task {
  margin-left: auto;
  opacity: 0;
}

.board-column:hover .add-task,
.add-task:focus-visible {
  opacity: 1;
}

.column-header p {
  margin: 4px 0 0;
  color: var(--ink-3);
  font-size: 10.5px;
}

.task-list {
  overflow-y: auto;
  flex: 1;
  min-height: 220px;
  max-height: calc(100vh - 345px);
  padding: 2px 10px 8px;
  scrollbar-color: rgba(91, 85, 69, 0.18) transparent;
  scrollbar-width: thin;
}

.cards {
  display: flex;
  flex-direction: column;
  gap: 9px;
}

.card-slot {
  position: relative;
}

.card-slot.drop-before::before {
  position: absolute;
  z-index: 2;
  top: -5px;
  right: 5px;
  left: 5px;
  height: 2px;
  border-radius: 99px;
  background: var(--stage-color);
  box-shadow: 0 0 0 3px color-mix(in srgb, var(--stage-color) 12%, transparent);
  content: '';
}

.empty-state {
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  min-height: 150px;
  padding: 18px;
  border: 1px dashed rgba(80, 75, 60, 0.16);
  border-radius: 11px;
  color: var(--ink-3);
  text-align: center;
}

.empty-mark {
  display: grid;
  width: 34px;
  height: 34px;
  margin-bottom: 8px;
  place-items: center;
  border-radius: 50%;
  background: color-mix(in srgb, var(--stage-color) 9%, white);
  color: var(--stage-color);
}

.empty-state strong {
  color: var(--ink-2);
  font-size: 11.5px;
}

.empty-state > span:last-child {
  margin-top: 3px;
  font-size: 10px;
}

.drop-tail {
  display: flex;
  height: 26px;
  margin-top: 8px;
  align-items: center;
  justify-content: center;
  border: 1px dashed transparent;
  border-radius: 7px;
  color: transparent;
  font-size: 9.5px;
  transition: all 140ms ease;
}

.drop-tail.active {
  border-color: color-mix(in srgb, var(--stage-color) 45%, transparent);
  background: color-mix(in srgb, var(--stage-color) 7%, white);
  color: var(--stage-color);
}

.column-footer {
  padding: 7px 10px 10px;
}

.column-footer button {
  display: flex;
  width: 100%;
  height: 30px;
  align-items: center;
  justify-content: center;
  gap: 5px;
  border: 0;
  border-radius: 8px;
  background: transparent;
  color: var(--ink-3);
  font: inherit;
  font-size: 10.5px;
  cursor: pointer;
  transition: all 140ms ease;
}

.column-footer button:hover {
  background: rgba(255, 255, 255, 0.7);
  color: var(--stage-color);
}

.icon-button {
  display: grid;
  width: 25px;
  height: 25px;
  padding: 0;
  place-items: center;
  border: 0;
  border-radius: 7px;
  background: transparent;
  color: var(--ink-3);
  cursor: pointer;
  transition: all 140ms ease;
}

.icon-button:hover {
  background: rgba(255, 255, 255, 0.75);
  color: var(--stage-color);
}

.card-list-move,
.card-list-enter-active,
.card-list-leave-active {
  transition: all 180ms ease;
}

.card-list-enter-from,
.card-list-leave-to {
  opacity: 0;
  transform: translateY(8px);
}

.card-list-leave-active {
  position: absolute;
  width: calc(100% - 20px);
}

@media (max-height: 760px) {
  .task-list {
    max-height: calc(100vh - 300px);
  }
}
</style>
