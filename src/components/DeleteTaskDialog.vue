<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, ref } from 'vue'
import type { ResearchTask } from '../types'
import AppIcon from './AppIcon.vue'

const props = defineProps<{
  task: ResearchTask
  dependents: ResearchTask[]
}>()

const emit = defineEmits<{
  close: []
  confirm: []
}>()

const referencesHandled = ref(false)
const hasReferences = computed(() => props.dependents.length > 0)
const canDelete = computed(() => !hasReferences.value || referencesHandled.value)

const onKeydown = (event: KeyboardEvent) => {
  if (event.key === 'Escape') emit('close')
}

onMounted(() => window.addEventListener('keydown', onKeydown))
onBeforeUnmount(() => window.removeEventListener('keydown', onKeydown))
</script>

<template>
  <div class="dialog-layer" @mousedown.self="emit('close')">
    <section class="delete-dialog" role="alertdialog" aria-modal="true" aria-labelledby="delete-title">
      <div class="warning-icon" :class="{ blocked: hasReferences }">
        <AppIcon name="warning" :size="21" />
      </div>
      <p class="eyebrow">{{ hasReferences ? 'REFERENCE CHECK / 引用检查' : 'DELETE TASK / 删除任务' }}</p>
      <h2 id="delete-title">
        {{ hasReferences ? '先处理依赖引用' : '从本机看板删除这项任务？' }}
      </h2>

      <p class="description">
        <template v-if="hasReferences">
          <strong>{{ task.code }} · {{ task.title }}</strong>
          仍被以下 {{ dependents.length }} 项任务引用。直接删除会产生悬空依赖，请先移除引用。
        </template>
        <template v-else>
          <strong>{{ task.code }} · {{ task.title }}</strong>
          将从当前浏览器的看板中移除。此操作只影响本机数据。
        </template>
      </p>

      <div v-if="hasReferences" class="reference-list">
        <div v-for="dependent in dependents" :key="dependent.id" class="reference-row">
          <span class="reference-code">{{ dependent.code }}</span>
          <span class="reference-title">{{ dependent.title }}</span>
          <span class="reference-action">移除引用</span>
        </div>
      </div>

      <label v-if="hasReferences" class="confirm-check">
        <input v-model="referencesHandled" type="checkbox" />
        <span class="checkmark"><AppIcon name="check" :size="12" /></span>
        <span>我已确认：删除前移除以上任务中的 {{ dependents.length }} 处依赖引用。</span>
      </label>

      <div class="dialog-actions">
        <button type="button" class="secondary-button" @click="emit('close')">取消</button>
        <button type="button" class="danger-button" :disabled="!canDelete" @click="emit('confirm')">
          <AppIcon name="trash" :size="14" />
          {{ hasReferences ? `移除 ${dependents.length} 处引用并删除` : '确认删除' }}
        </button>
      </div>
    </section>
  </div>
</template>

<style scoped>
.dialog-layer {
  position: fixed;
  z-index: 60;
  inset: 0;
  display: grid;
  padding: 22px;
  place-items: center;
  background: rgba(37, 36, 30, 0.38);
  backdrop-filter: blur(4px);
  animation: veil-in 150ms ease-out;
}

.delete-dialog {
  width: min(460px, 100%);
  padding: 25px;
  border: 1px solid rgba(115, 62, 49, 0.14);
  border-radius: 17px;
  background: #fcfaf5;
  box-shadow: 0 30px 90px rgba(33, 31, 24, 0.25);
  animation: dialog-in 190ms cubic-bezier(0.22, 0.8, 0.28, 1);
}

.warning-icon {
  display: grid;
  width: 42px;
  height: 42px;
  margin-bottom: 15px;
  place-items: center;
  border-radius: 12px;
  background: #f4e9e5;
  color: #a55544;
}

.warning-icon.blocked {
  background: #f5ead8;
  color: #a1712d;
}

.eyebrow {
  margin: 0 0 5px;
  color: #a09a8e;
  font-family: var(--font-mono);
  font-size: 8px;
  font-weight: 700;
  letter-spacing: 0.13em;
}

h2 {
  margin: 0;
  color: var(--ink-1);
  font-size: 20px;
  font-weight: 660;
  letter-spacing: -0.025em;
}

.description {
  margin: 11px 0 0;
  color: var(--ink-3);
  font-size: 11px;
  line-height: 1.72;
}

.description strong {
  color: var(--ink-2);
  font-weight: 650;
}

.reference-list {
  overflow: hidden;
  margin-top: 15px;
  border: 1px solid #e8ddd2;
  border-radius: 9px;
  background: #f7f0e5;
}

.reference-row {
  display: flex;
  align-items: center;
  gap: 8px;
  padding: 8px 10px;
  border-bottom: 1px solid rgba(116, 89, 56, 0.09);
}

.reference-row:last-child {
  border-bottom: 0;
}

.reference-code {
  flex: 0 0 auto;
  color: #8e6c3c;
  font-family: var(--font-mono);
  font-size: 9px;
  font-weight: 700;
}

.reference-title {
  overflow: hidden;
  flex: 1;
  color: var(--ink-2);
  font-size: 10.5px;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.reference-action {
  color: #a08b6c;
  font-size: 8.5px;
}

.confirm-check {
  position: relative;
  display: flex;
  align-items: flex-start;
  gap: 8px;
  margin-top: 14px;
  color: var(--ink-2);
  font-size: 10px;
  line-height: 1.45;
  cursor: pointer;
}

.confirm-check input {
  position: absolute;
  opacity: 0;
  pointer-events: none;
}

.checkmark {
  display: grid;
  width: 17px;
  height: 17px;
  flex: 0 0 auto;
  margin-top: -1px;
  place-items: center;
  border: 1px solid #c8bca9;
  border-radius: 4px;
  background: white;
  color: transparent;
  transition: all 130ms ease;
}

.confirm-check input:checked + .checkmark {
  border-color: #9a5b48;
  background: #9a5b48;
  color: white;
}

.confirm-check input:focus-visible + .checkmark {
  box-shadow: 0 0 0 3px rgba(154, 91, 72, 0.14);
}

.dialog-actions {
  display: flex;
  justify-content: flex-end;
  gap: 8px;
  margin-top: 22px;
}

.primary-button,
.secondary-button,
.danger-button {
  display: inline-flex;
  height: 34px;
  align-items: center;
  justify-content: center;
  gap: 5px;
  padding: 0 13px;
  border-radius: 7px;
  font: inherit;
  font-size: 10.5px;
  font-weight: 650;
  cursor: pointer;
  transition: all 140ms ease;
}

.secondary-button {
  border: 1px solid var(--line);
  background: white;
  color: var(--ink-2);
}

.secondary-button:hover {
  border-color: #afa99a;
}

.danger-button {
  border: 1px solid #9e5141;
  background: #a35847;
  color: white;
}

.danger-button:hover:not(:disabled) {
  background: #8d493b;
}

.danger-button:disabled {
  cursor: not-allowed;
  opacity: 0.38;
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
</style>
