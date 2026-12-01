<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, ref, watch } from 'vue'
import type { Person, ResearchTask, StageDefinition } from '../types'
import { PRIORITIES } from '../data/seed'
import { getDependencies, noteIsDirty, wouldCreateCycle } from '../lib/board'
import AppIcon from './AppIcon.vue'
import AssigneeAvatar from './AssigneeAvatar.vue'

const props = defineProps<{
  task: ResearchTask
  tasks: ResearchTask[]
  stages: StageDefinition[]
  people: Person[]
  dependents: ResearchTask[]
}>()

const emit = defineEmits<{
  close: []
  update: [patch: Partial<ResearchTask>]
  addDependency: [taskId: string]
  removeDependency: [taskId: string]
  saveNote: []
  discardNote: []
  requestDelete: []
}>()

const selectedDependency = ref('')
const panel = ref<HTMLElement | null>(null)

const stage = computed(
  () => props.stages.find((item) => item.id === props.task.stage) ?? props.stages[0],
)
const dependencies = computed(() => getDependencies(props.tasks, props.task))
const noteDirty = computed(() => noteIsDirty(props.task))
const availableDependencies = computed(() =>
  props.tasks.filter(
    (candidate) =>
      candidate.id !== props.task.id &&
      !props.task.dependsOn.includes(candidate.id) &&
      !wouldCreateCycle(props.tasks, props.task.id, candidate.id),
  ),
)

watch(
  () => props.task.id,
  () => {
    selectedDependency.value = ''
    panel.value?.scrollTo({ top: 0 })
  },
)

const onField = (
  key: 'title' | 'summary' | 'stage' | 'assigneeId' | 'priority' | 'due',
  event: Event,
) => {
  const value = (event.target as HTMLInputElement | HTMLSelectElement).value
  emit('update', { [key]: value })
}

const onNoteInput = (event: Event) => {
  emit('update', { noteDraft: (event.target as HTMLTextAreaElement).value })
}

const addDependency = () => {
  if (!selectedDependency.value) return
  emit('addDependency', selectedDependency.value)
  selectedDependency.value = ''
}

const onKeydown = (event: KeyboardEvent) => {
  if (event.key === 'Escape') emit('close')
}

let previousOverflow = ''

onMounted(() => {
  previousOverflow = document.body.style.overflow
  document.body.style.overflow = 'hidden'
  window.addEventListener('keydown', onKeydown)
})

onBeforeUnmount(() => {
  document.body.style.overflow = previousOverflow
  window.removeEventListener('keydown', onKeydown)
})
</script>

<template>
  <div class="editor-layer" @mousedown.self="emit('close')">
    <aside ref="panel" class="task-panel" role="dialog" aria-modal="true" aria-label="任务详情">
      <header class="panel-header">
        <div class="panel-topline">
          <span class="task-code">{{ task.code }}</span>
          <span class="stage-chip" :style="{ color: stage.color, background: stage.tint }">
            {{ stage.label }}
          </span>
          <span class="local-chip">
            <AppIcon name="hard-drive" :size="11" />
            仅本机
          </span>
          <button class="close-button" type="button" aria-label="关闭" @click="emit('close')">
            <AppIcon name="close" :size="18" />
          </button>
        </div>
        <p class="eyebrow">TASK DETAILS / 任务详情</p>
        <input
          class="title-input"
          :value="task.title"
          aria-label="任务名称"
          @input="onField('title', $event)"
        />
      </header>

      <div class="panel-body">
        <section class="section">
          <label class="field">
            <span class="field-label">任务简报</span>
            <textarea
              class="brief-input"
              :value="task.summary"
              rows="3"
              @input="onField('summary', $event)"
            />
          </label>
        </section>

        <section class="section">
          <div class="section-heading">
            <h2>安排</h2>
            <span>阶段与负责人会同步到看板</span>
          </div>
          <div class="field-grid">
            <label class="field">
              <span class="field-label">实验阶段</span>
              <span class="select-wrap">
                <select :value="task.stage" @change="onField('stage', $event)">
                  <option v-for="item in stages" :key="item.id" :value="item.id">
                    {{ item.label }}
                  </option>
                </select>
                <AppIcon name="chevron-down" :size="14" />
              </span>
            </label>
            <label class="field">
              <span class="field-label">负责人</span>
              <span class="select-wrap person-select">
                <AssigneeAvatar
                  :person="people.find((person) => person.id === task.assigneeId) ?? people[0]"
                  :size="20"
                  :show-name="false"
                />
                <select :value="task.assigneeId" @change="onField('assigneeId', $event)">
                  <option v-for="person in people" :key="person.id" :value="person.id">
                    {{ person.name }} · {{ person.role }}
                  </option>
                </select>
                <AppIcon name="chevron-down" :size="14" />
              </span>
            </label>
            <label class="field">
              <span class="field-label">优先级</span>
              <span class="select-wrap">
                <select :value="task.priority" @change="onField('priority', $event)">
                  <option v-for="(label, key) in PRIORITIES" :key="key" :value="key">
                    {{ label }}
                  </option>
                </select>
                <AppIcon name="chevron-down" :size="14" />
              </span>
            </label>
            <label class="field">
              <span class="field-label">计划日期</span>
              <input class="text-input" :value="task.due" @input="onField('due', $event)" />
            </label>
          </div>
        </section>

        <section class="section">
          <div class="section-heading">
            <h2>前置依赖</h2>
            <span>只有被依赖的任务完成后才推进</span>
          </div>

          <div v-if="dependencies.length" class="dependency-list">
            <div v-for="dependency in dependencies" :key="dependency.id" class="dependency-row">
              <span class="dependency-line"><AppIcon name="link" :size="13" /></span>
              <span class="dependency-code">{{ dependency.code }}</span>
              <span class="dependency-title">{{ dependency.title }}</span>
              <button
                type="button"
                class="remove-button"
                title="移除依赖"
                @click="emit('removeDependency', dependency.id)"
              >
                <AppIcon name="close" :size="13" />
              </button>
            </div>
          </div>
          <div v-else class="quiet-empty">暂无前置依赖，可作为本阶段起点。</div>

          <div class="dependency-adder">
            <span class="select-wrap grow">
              <select v-model="selectedDependency" aria-label="添加前置依赖">
                <option value="">选择一项前置任务…</option>
                <option
                  v-for="candidate in availableDependencies"
                  :key="candidate.id"
                  :value="candidate.id"
                >
                  {{ candidate.code }} · {{ candidate.title }}
                </option>
              </select>
              <AppIcon name="chevron-down" :size="14" />
            </span>
            <button
              class="secondary-button compact"
              type="button"
              :disabled="!selectedDependency"
              @click="addDependency"
            >
              <AppIcon name="plus" :size="14" />
              添加
            </button>
          </div>
          <p class="micro-note">
            已自动排除会形成循环依赖的任务。当前被
            <strong>{{ dependents.length }}</strong>
            项任务引用。
          </p>
        </section>

        <section class="section notes-section">
          <div class="section-heading">
            <h2>研究备注</h2>
            <span class="draft-state" :class="{ dirty: noteDirty }">
              <span />
              {{ noteDirty ? '本地草稿未保存' : '备注已保存' }}
            </span>
          </div>
          <textarea
            class="notes-input"
            :value="task.noteDraft"
            rows="6"
            placeholder="记录观察、风险或下一步…"
            @input="onNoteInput"
          />
          <div class="draft-hint">
            <AppIcon name="hard-drive" :size="14" />
            <span>草稿实时写入当前浏览器。即使不点保存，刷新后未保存内容也会完整恢复。</span>
          </div>
          <div class="note-actions">
            <button
              class="text-button"
              type="button"
              :disabled="!noteDirty"
              @click="emit('discardNote')"
            >
              放弃更改
            </button>
            <button
              class="primary-button"
              type="button"
              :disabled="!noteDirty"
              @click="emit('saveNote')"
            >
              <AppIcon name="save" :size="14" />
              保存备注
            </button>
          </div>
        </section>

        <section class="danger-zone">
          <div>
            <strong>删除任务</strong>
            <span v-if="dependents.length">
              有 {{ dependents.length }} 项任务依赖它，需先处理引用。
            </span>
            <span v-else>仅从本机看板移除，不影响其他任务。</span>
          </div>
          <button type="button" class="danger-button" @click="emit('requestDelete')">
            <AppIcon name="trash" :size="14" />
            删除
          </button>
        </section>
      </div>
    </aside>
  </div>
</template>

<style scoped>
.editor-layer {
  position: fixed;
  z-index: 40;
  inset: 0;
  display: flex;
  justify-content: flex-end;
  background: rgba(37, 36, 30, 0.28);
  backdrop-filter: blur(3px);
  animation: veil-in 160ms ease-out;
}

.task-panel {
  display: flex;
  overflow-y: auto;
  width: min(470px, 100vw);
  flex-direction: column;
  background:
    linear-gradient(180deg, rgba(248, 246, 239, 0.98), #fbfaf6 28%);
  box-shadow: -24px 0 70px rgba(34, 32, 25, 0.15);
  animation: panel-in 220ms cubic-bezier(0.22, 0.8, 0.28, 1);
}

.panel-header {
  padding: 24px 27px 21px;
  border-bottom: 1px solid var(--line-soft);
}

.panel-topline {
  display: flex;
  align-items: center;
  gap: 7px;
}

.task-code {
  color: var(--ink-3);
  font-family: var(--font-mono);
  font-size: 10px;
  font-weight: 700;
  letter-spacing: 0.04em;
}

.stage-chip,
.local-chip {
  display: inline-flex;
  align-items: center;
  gap: 3px;
  padding: 3px 7px;
  border-radius: 99px;
  font-size: 9.5px;
  font-weight: 650;
}

.local-chip {
  background: #eeede6;
  color: #706f64;
}

.close-button {
  display: grid;
  width: 30px;
  height: 30px;
  margin-left: auto;
  padding: 0;
  place-items: center;
  border: 1px solid transparent;
  border-radius: 8px;
  background: transparent;
  color: var(--ink-3);
  cursor: pointer;
}

.close-button:hover {
  border-color: var(--line-soft);
  background: white;
  color: var(--ink-1);
}

.eyebrow {
  margin: 21px 0 7px;
  color: #9b978c;
  font-family: var(--font-mono);
  font-size: 8px;
  font-weight: 600;
  letter-spacing: 0.13em;
}

.title-input {
  width: 100%;
  padding: 0;
  border: 0;
  outline: none;
  background: transparent;
  color: var(--ink-1);
  font: inherit;
  font-size: 23px;
  font-weight: 650;
  letter-spacing: -0.035em;
  line-height: 1.35;
}

.panel-body {
  padding: 0 27px 32px;
}

.section {
  padding: 21px 0;
  border-bottom: 1px solid var(--line-soft);
}

.section-heading {
  display: flex;
  align-items: baseline;
  justify-content: space-between;
  gap: 12px;
  margin-bottom: 12px;
}

.section-heading h2 {
  margin: 0;
  color: var(--ink-1);
  font-size: 12.5px;
  font-weight: 680;
}

.section-heading > span {
  color: #9b978c;
  font-size: 9.5px;
}

.field {
  display: flex;
  flex-direction: column;
  gap: 6px;
}

.field-label {
  color: var(--ink-3);
  font-size: 10px;
  font-weight: 650;
}

.brief-input,
.notes-input,
.text-input,
select {
  width: 100%;
  border: 1px solid var(--line);
  border-radius: 8px;
  outline: none;
  background: rgba(255, 255, 255, 0.68);
  color: var(--ink-2);
  font: inherit;
  font-size: 11.5px;
  transition:
    border-color 140ms ease,
    box-shadow 140ms ease;
}

.brief-input,
.notes-input {
  resize: vertical;
  padding: 10px 11px;
  line-height: 1.65;
}

.brief-input:focus,
.notes-input:focus,
.text-input:focus,
select:focus {
  border-color: rgba(62, 105, 80, 0.5);
  box-shadow: 0 0 0 3px rgba(62, 105, 80, 0.08);
}

.field-grid {
  display: grid;
  grid-template-columns: 1fr 1fr;
  gap: 13px 11px;
}

.select-wrap {
  position: relative;
  display: flex;
  align-items: center;
}

.select-wrap select {
  height: 35px;
  padding: 0 28px 0 10px;
  appearance: none;
  cursor: pointer;
}

.select-wrap > svg {
  position: absolute;
  right: 9px;
  color: #959186;
  pointer-events: none;
}

.person-select select {
  padding-left: 36px;
}

.person-select :deep(.assignee) {
  position: absolute;
  z-index: 1;
  left: 8px;
  pointer-events: none;
}

.person-select :deep(.avatar) {
  box-shadow: none;
}

.text-input {
  height: 35px;
  padding: 0 10px;
}

.dependency-list {
  display: flex;
  flex-direction: column;
  gap: 6px;
}

.dependency-row {
  display: flex;
  min-width: 0;
  align-items: center;
  gap: 7px;
  padding: 8px 9px;
  border: 1px solid rgba(105, 94, 67, 0.12);
  border-radius: 8px;
  background: #f4f0e5;
}

.dependency-line {
  display: grid;
  color: #9a8357;
  place-items: center;
}

.dependency-code {
  flex: 0 0 auto;
  color: #7f6d4a;
  font-family: var(--font-mono);
  font-size: 9px;
  font-weight: 700;
}

.dependency-title {
  overflow: hidden;
  flex: 1;
  color: var(--ink-2);
  font-size: 10.5px;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.remove-button {
  display: grid;
  width: 20px;
  height: 20px;
  padding: 0;
  place-items: center;
  border: 0;
  border-radius: 4px;
  background: transparent;
  color: #999282;
  cursor: pointer;
}

.remove-button:hover {
  background: rgba(140, 74, 59, 0.1);
  color: #a05140;
}

.quiet-empty {
  padding: 11px;
  border: 1px dashed var(--line);
  border-radius: 8px;
  color: #989387;
  font-size: 10.5px;
  text-align: center;
}

.dependency-adder {
  display: flex;
  gap: 7px;
  margin-top: 9px;
}

.grow {
  flex: 1;
  min-width: 0;
}

.micro-note {
  margin: 8px 0 0;
  color: #9a9589;
  font-size: 9.5px;
  line-height: 1.5;
}

.micro-note strong {
  color: #776b55;
}

.notes-input {
  min-height: 120px;
  background: #fffefa;
  font-size: 11.5px;
}

.draft-state {
  display: inline-flex;
  align-items: center;
  gap: 5px;
}

.draft-state span {
  width: 5px;
  height: 5px;
  border-radius: 50%;
  background: #8f9b83;
}

.draft-state.dirty {
  color: #a3732e !important;
}

.draft-state.dirty span {
  background: #c18a3d;
  box-shadow: 0 0 0 3px rgba(193, 138, 61, 0.1);
}

.draft-hint {
  display: flex;
  align-items: flex-start;
  gap: 6px;
  margin-top: 8px;
  color: #8b877b;
  font-size: 9.5px;
  line-height: 1.55;
}

.draft-hint svg {
  flex: 0 0 auto;
  margin-top: 1px;
  color: #777d6e;
}

.note-actions {
  display: flex;
  justify-content: flex-end;
  gap: 8px;
  margin-top: 12px;
}

.primary-button,
.secondary-button,
.text-button,
.danger-button {
  display: inline-flex;
  height: 32px;
  align-items: center;
  justify-content: center;
  gap: 5px;
  padding: 0 12px;
  border-radius: 7px;
  font: inherit;
  font-size: 10.5px;
  font-weight: 650;
  cursor: pointer;
  transition: all 140ms ease;
}

.primary-button {
  border: 1px solid #355d49;
  background: #3d6652;
  color: white;
}

.primary-button:hover:not(:disabled) {
  background: #315642;
}

.secondary-button {
  border: 1px solid var(--line);
  background: white;
  color: var(--ink-2);
}

.secondary-button:hover:not(:disabled) {
  border-color: #afa99a;
}

.secondary-button.compact {
  height: 35px;
  white-space: nowrap;
}

.text-button {
  border: 1px solid transparent;
  background: transparent;
  color: var(--ink-3);
}

.text-button:hover:not(:disabled) {
  background: rgba(73, 70, 59, 0.05);
}

.primary-button:disabled,
.secondary-button:disabled,
.text-button:disabled {
  cursor: not-allowed;
  opacity: 0.42;
}

.danger-zone {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 18px;
  padding-top: 21px;
}

.danger-zone > div {
  display: flex;
  flex-direction: column;
  gap: 3px;
}

.danger-zone strong {
  color: var(--ink-2);
  font-size: 11px;
}

.danger-zone span {
  color: #9c9488;
  font-size: 9.5px;
}

.danger-button {
  flex: 0 0 auto;
  border: 1px solid #e5cbc4;
  background: transparent;
  color: #a55242;
}

.danger-button:hover {
  background: #f7e9e5;
}

@keyframes veil-in {
  from {
    opacity: 0;
  }
}

@keyframes panel-in {
  from {
    transform: translateX(35px);
    opacity: 0.7;
  }
}

@media (max-width: 520px) {
  .panel-header,
  .panel-body {
    padding-right: 20px;
    padding-left: 20px;
  }

  .field-grid {
    grid-template-columns: 1fr;
  }
}
</style>
