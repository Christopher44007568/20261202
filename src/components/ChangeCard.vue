<script setup lang="ts">
import { computed } from 'vue'
import type { ReviewStatus, Task, TaskChange } from '../types'
import ChangeBadge from './ChangeBadge.vue'

const props = defineProps<{
  change: TaskChange
  status: ReviewStatus
}>()

const emit = defineEmits<{
  decide: [decision: 'accept' | 'keep' | 'negotiate']
  clear: []
}>()

interface FieldRow {
  label: string
  key: keyof Task
  oldText: string
  newText: string
}

function textOf(task: Task | null, key: keyof Task): string {
  if (!task) return '—'
  const value = task[key]
  if (Array.isArray(value)) return value.length > 0 ? value.join('、') : '无'
  return String(value || '—')
}

const rows = computed<FieldRow[]>(() => {
  const fields: Array<keyof Task> = [
    'assignee',
    'resource',
    'start',
    'end',
    'dependsOn'
  ]
  return fields.map((key) => ({
    label:
      key === 'assignee'
        ? '人员'
        : key === 'resource'
          ? '资源'
          : key === 'start'
            ? '开始'
            : key === 'end'
              ? '结束'
              : '依赖',
    key,
    oldText: textOf(props.change.oldTask, key),
    newText: textOf(props.change.newTask, key)
  }))
})

const statusLabel: Record<ReviewStatus, string> = {
  pending: '待处理',
  accept: '已接受新排期',
  keep: '保留旧安排',
  negotiate: '待协商'
}
</script>

<template>
  <article class="card" :class="`status-${status}`">
    <header class="card-head">
      <div class="card-title">
        <ChangeBadge :kind="change.kind" />
        <strong>{{ change.title }}</strong>
        <code>{{ change.taskId }}</code>
        <span v-if="change.dependencyAffected" class="tag tag-affect">依赖传导</span>
      </div>
      <span class="status-pill" :class="`pill-${status}`">{{ statusLabel[status] }}</span>
    </header>

    <div class="field-grid">
      <div class="field-row field-head">
        <span>维度</span>
        <span>旧安排</span>
        <span>新排期</span>
      </div>
      <div
        v-for="row in rows"
        :key="row.key"
        class="field-row"
        :class="{ changed: change.changedFields.includes(row.key) }"
      >
        <span class="field-label">{{ row.label }}</span>
        <span class="field-old">{{ row.oldText }}</span>
        <span class="field-new">{{ row.newText }}</span>
      </div>
    </div>

    <section v-if="change.conflicts.length > 0" class="conflicts">
      <h4>依赖冲突</h4>
      <ul>
        <li v-for="conflict in change.conflicts" :key="conflict.predecessorId">
          <span class="conflict-dot" />
          <span>
            {{ conflict.reason }}
            <em v-if="conflict.preExisting" class="pre-existing">（旧版本已存在）</em>
          </span>
        </li>
      </ul>
    </section>

    <footer class="decisions">
      <button
        type="button"
        class="btn btn-accept"
        :class="{ selected: status === 'accept' }"
        @click="emit('decide', 'accept')"
      >
        接受新排期
      </button>
      <button
        type="button"
        class="btn btn-keep"
        :class="{ selected: status === 'keep' }"
        @click="emit('decide', 'keep')"
      >
        保留旧安排
      </button>
      <button
        type="button"
        class="btn btn-negotiate"
        :class="{ selected: status === 'negotiate' }"
        @click="emit('decide', 'negotiate')"
      >
        标记待协商
      </button>
      <button
        v-if="status !== 'pending'"
        type="button"
        class="btn btn-clear"
        @click="emit('clear')"
      >
        清除决定
      </button>
    </footer>
  </article>
</template>
