<script setup lang="ts">
import { nextTick, onBeforeUnmount, onMounted, ref } from 'vue'
import type { NewTaskInput, Person, Priority, StageDefinition, StageId } from '../types'
import { PRIORITIES } from '../data/seed'
import AppIcon from './AppIcon.vue'

const props = defineProps<{
  defaultStage: StageId
  stages: StageDefinition[]
  people: Person[]
}>()

const emit = defineEmits<{
  close: []
  create: [input: NewTaskInput]
}>()

const title = ref('')
const summary = ref('')
const stage = ref<StageId>(props.defaultStage)
const assigneeId = ref(props.people[0]?.id ?? '')
const priority = ref<Priority>('medium')
const due = ref('待排期')
const titleInput = ref<HTMLInputElement | null>(null)
const error = ref('')

const submit = () => {
  if (!title.value.trim()) {
    error.value = '请填写任务名称'
    titleInput.value?.focus()
    return
  }

  emit('create', {
    title: title.value.trim(),
    summary: summary.value.trim(),
    stage: stage.value,
    assigneeId: assigneeId.value,
    priority: priority.value,
    due: due.value.trim() || '待排期',
  })
}

const onKeydown = (event: KeyboardEvent) => {
  if (event.key === 'Escape') emit('close')
}

let previousOverflow = ''

onMounted(() => {
  previousOverflow = document.body.style.overflow
  document.body.style.overflow = 'hidden'
  window.addEventListener('keydown', onKeydown)
  nextTick(() => titleInput.value?.focus())
})

onBeforeUnmount(() => {
  document.body.style.overflow = previousOverflow
  window.removeEventListener('keydown', onKeydown)
})
</script>

<template>
  <div class="dialog-layer" @mousedown.self="emit('close')">
    <form class="create-dialog" role="dialog" aria-modal="true" aria-label="新建研究任务" @submit.prevent="submit">
      <header>
        <div>
          <p class="eyebrow">NEW TASK / 新任务</p>
          <h2>加入研究计划</h2>
        </div>
        <button class="close-button" type="button" aria-label="关闭" @click="emit('close')">
          <AppIcon name="close" :size="18" />
        </button>
      </header>

      <div class="dialog-body">
        <label class="field">
          <span>任务名称</span>
          <input
            ref="titleInput"
            v-model="title"
            type="text"
            placeholder="例如：复核第二批样本的质控结果"
            @input="error = ''"
          />
          <small v-if="error" class="field-error">{{ error }}</small>
        </label>

        <label class="field">
          <span>一句话说明</span>
          <textarea v-model="summary" rows="2" placeholder="任务目标或完成标准（可选）" />
        </label>

        <div class="field-grid">
          <label class="field">
            <span>实验阶段</span>
            <span class="select-wrap">
              <select v-model="stage">
                <option v-for="item in stages" :key="item.id" :value="item.id">
                  {{ item.label }}
                </option>
              </select>
              <AppIcon name="chevron-down" :size="14" />
            </span>
          </label>
          <label class="field">
            <span>负责人</span>
            <span class="select-wrap">
              <select v-model="assigneeId">
                <option v-for="person in people" :key="person.id" :value="person.id">
                  {{ person.name }} · {{ person.role }}
                </option>
              </select>
              <AppIcon name="chevron-down" :size="14" />
            </span>
          </label>
          <label class="field">
            <span>优先级</span>
            <span class="select-wrap">
              <select v-model="priority">
                <option v-for="(label, key) in PRIORITIES" :key="key" :value="key">
                  {{ label }}
                </option>
              </select>
              <AppIcon name="chevron-down" :size="14" />
            </span>
          </label>
          <label class="field">
            <span>计划日期</span>
            <input v-model="due" type="text" />
          </label>
        </div>

        <div class="local-note">
          <AppIcon name="hard-drive" :size="15" />
          <span>新任务直接写入当前浏览器的本机工作区，不会上传。</span>
        </div>
      </div>

      <footer>
        <button class="secondary-button" type="button" @click="emit('close')">取消</button>
        <button class="primary-button" type="submit">
          <AppIcon name="plus" :size="14" />
          创建任务
        </button>
      </footer>
    </form>
  </div>
</template>

<style scoped>
.dialog-layer {
  position: fixed;
  z-index: 50;
  inset: 0;
  display: grid;
  padding: 22px;
  place-items: center;
  background: rgba(37, 36, 30, 0.32);
  backdrop-filter: blur(4px);
  animation: veil-in 150ms ease-out;
}

.create-dialog {
  overflow: hidden;
  width: min(520px, 100%);
  border: 1px solid rgba(54, 51, 42, 0.12);
  border-radius: 17px;
  background: #fbfaf5;
  box-shadow: 0 30px 90px rgba(33, 31, 24, 0.23);
  animation: dialog-in 190ms cubic-bezier(0.22, 0.8, 0.28, 1);
}

header {
  display: flex;
  align-items: flex-start;
  justify-content: space-between;
  padding: 22px 24px 18px;
  border-bottom: 1px solid var(--line-soft);
}

.eyebrow {
  margin: 0 0 5px;
  color: #979287;
  font-family: var(--font-mono);
  font-size: 8px;
  font-weight: 700;
  letter-spacing: 0.14em;
}

h2 {
  margin: 0;
  color: var(--ink-1);
  font-size: 19px;
  font-weight: 660;
  letter-spacing: -0.025em;
}

.close-button {
  display: grid;
  width: 30px;
  height: 30px;
  padding: 0;
  place-items: center;
  border: 0;
  border-radius: 8px;
  background: transparent;
  color: var(--ink-3);
  cursor: pointer;
}

.close-button:hover {
  background: #efede5;
  color: var(--ink-1);
}

.dialog-body {
  display: flex;
  flex-direction: column;
  gap: 14px;
  padding: 20px 24px 22px;
}

.field {
  display: flex;
  flex-direction: column;
  gap: 6px;
}

.field > span:first-child {
  color: var(--ink-3);
  font-size: 10px;
  font-weight: 650;
}

input,
textarea,
select {
  width: 100%;
  border: 1px solid var(--line);
  border-radius: 8px;
  outline: none;
  background: rgba(255, 255, 255, 0.74);
  color: var(--ink-2);
  font: inherit;
  font-size: 11.5px;
  transition:
    border-color 140ms ease,
    box-shadow 140ms ease;
}

input,
select {
  height: 37px;
  padding: 0 10px;
}

textarea {
  resize: vertical;
  padding: 9px 10px;
  line-height: 1.55;
}

input:focus,
textarea:focus,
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
  padding-right: 27px;
  appearance: none;
  cursor: pointer;
}

.select-wrap svg {
  position: absolute;
  right: 9px;
  color: #969186;
  pointer-events: none;
}

.field-error {
  color: #aa5545;
  font-size: 9.5px;
}

.local-note {
  display: flex;
  align-items: center;
  gap: 7px;
  padding: 9px 10px;
  border-radius: 8px;
  background: #eeeee6;
  color: #737167;
  font-size: 9.5px;
}

footer {
  display: flex;
  justify-content: flex-end;
  gap: 8px;
  padding: 14px 24px 17px;
  border-top: 1px solid var(--line-soft);
  background: rgba(246, 244, 237, 0.65);
}

.primary-button,
.secondary-button {
  display: inline-flex;
  height: 34px;
  align-items: center;
  justify-content: center;
  gap: 5px;
  padding: 0 14px;
  border-radius: 7px;
  font: inherit;
  font-size: 10.5px;
  font-weight: 650;
  cursor: pointer;
}

.primary-button {
  border: 1px solid #355d49;
  background: #3d6652;
  color: white;
}

.primary-button:hover {
  background: #315642;
}

.secondary-button {
  border: 1px solid var(--line);
  background: white;
  color: var(--ink-2);
}

.secondary-button:hover {
  border-color: #afa99a;
}

@keyframes veil-in {
  from {
    opacity: 0;
  }
}

@keyframes dialog-in {
  from {
    opacity: 0;
    transform: translateY(10px) scale(0.985);
  }
}

@media (max-width: 540px) {
  .field-grid {
    grid-template-columns: 1fr;
  }
}
</style>
