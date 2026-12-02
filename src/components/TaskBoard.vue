<script setup lang="ts">
import { computed, ref } from 'vue'
import type { ShiftTask, TaskStatus, ViewMode } from '../types'
import TaskCard from './TaskCard.vue'
import TaskListRow from './TaskListRow.vue'
import AppIcon from './AppIcon.vue'

const props = defineProps<{
  tasks: ShiftTask[]
  viewMode: ViewMode
}>()

const emit = defineEmits<{
  open: [taskId: string]
  statusChange: [taskId: string, status: TaskStatus]
}>()

const dragTarget = ref<TaskStatus | null>(null)

const columns: { key: TaskStatus; label: string }[] = [
  { key: 'pending', label: '待处理' },
  { key: 'in_progress', label: '进行中' },
  { key: 'blocked', label: '受阻' },
  { key: 'done', label: '已完成' },
]

const grouped = computed(() => {
  const result: Record<TaskStatus, ShiftTask[]> = {
    pending: [],
    in_progress: [],
    blocked: [],
    done: [],
  }
  for (const task of props.tasks) result[task.status].push(task)
  return result
})

function onDrop(event: DragEvent, status: TaskStatus): void {
  dragTarget.value = null
  const taskId =
    event.dataTransfer?.getData('text/task-id') ||
    event.dataTransfer?.getData('text/plain')
  if (taskId) emit('statusChange', taskId, status)
}
</script>

<template>
  <section v-if="viewMode === 'board'" class="task-board" data-testid="task-board">
    <div
      v-for="column in columns"
      :key="column.key"
      class="board-column"
      :class="[
        `column-${column.key}`,
        { 'drag-over': dragTarget === column.key },
      ]"
      :data-column-status="column.key"
      @dragover.prevent="dragTarget = column.key"
      @dragleave.self="dragTarget = null"
      @drop.prevent="onDrop($event, column.key)"
    >
      <header class="column-head">
        <span class="column-dot"></span>
        <h3>{{ column.label }}</h3>
        <span class="column-count">{{ grouped[column.key].length }}</span>
      </header>

      <div v-if="grouped[column.key].length" class="column-cards">
        <TaskCard
          v-for="task in grouped[column.key]"
          :key="task.id"
          :task="task"
          @open="emit('open', $event)"
        />
      </div>

      <div v-else class="column-empty">
        <AppIcon name="package" :size="23" />
        <span>{{ column.key === 'done' ? '拖拽卡片到此处更新状态' : '暂无事项' }}</span>
      </div>
    </div>
  </section>

  <section
    v-else
    class="task-list"
    data-testid="task-list"
    aria-label="事项列表"
  >
    <TaskListRow
      v-for="task in tasks"
      :key="task.id"
      :task="task"
      @open="emit('open', $event)"
    />
  </section>
</template>

<style scoped>
.task-board {
  display: grid;
  grid-template-columns: repeat(4, minmax(0, 1fr));
  gap: 9px;
  align-items: start;
}

.board-column {
  min-height: 270px;
  padding: 10px;
  border: 1px solid #e4e8f0;
  border-radius: 12px;
  background: rgba(243, 246, 251, 0.8);
  transition:
    border-color 0.15s ease,
    background 0.15s ease;
}

.board-column.drag-over {
  border-color: #988cef;
  background: #f1efff;
}

.column-head {
  display: flex;
  align-items: center;
  gap: 7px;
  height: 26px;
  padding: 0 4px;
}

.column-head h3 {
  color: #5c657c;
  font-size: 12px;
  font-weight: 650;
}

.column-dot {
  width: 6px;
  height: 6px;
  border-radius: 50%;
  background: #9aa3b5;
}

.column-in_progress .column-dot {
  background: #4d7edb;
}

.column-blocked .column-dot {
  background: #e55768;
}

.column-done .column-dot {
  background: #25a875;
}

.column-count {
  display: grid;
  min-width: 18px;
  height: 18px;
  margin-left: auto;
  padding: 0 5px;
  place-items: center;
  border-radius: 9px;
  color: #6c7589;
  background: #e8ecf3;
  font-size: 9px;
  font-weight: 700;
}

.column-cards {
  display: grid;
  gap: 9px;
  margin-top: 7px;
}

.column-empty {
  display: grid;
  min-height: 86px;
  margin-top: 7px;
  padding: 20px 10px;
  place-items: center;
  align-content: center;
  gap: 7px;
  border: 1px dashed #dbe1eb;
  border-radius: 9px;
  color: #a6afc0;
  font-size: 10px;
}

.task-list {
  display: grid;
  gap: 7px;
}

@media (max-width: 1040px) {
  .task-board {
    grid-template-columns: repeat(2, minmax(0, 1fr));
  }
}

@media (max-width: 620px) {
  .task-board {
    grid-template-columns: 1fr;
  }

}
</style>
