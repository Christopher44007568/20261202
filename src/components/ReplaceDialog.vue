<script setup lang="ts">
import { computed, ref } from 'vue'
import { candidatesFor, replaceReviewer, state } from '../store'

const props = defineProps<{
  materialId: string
  oldReviewerId: string
}>()

const emit = defineEmits<{
  close: []
  replaced: []
}>()

const material = computed(() => state.materials.find((m) => m.id === props.materialId))
const oldReviewer = computed(() =>
  state.reviewers.find((r) => r.id === props.oldReviewerId),
)
const candidates = computed(() => candidatesFor(props.materialId, props.oldReviewerId))
const sorted = computed(() =>
  [...candidates.value].sort((a, b) => {
    if (a.eligible !== b.eligible) return a.eligible ? -1 : 1
    return a.assigned + a.completed - (b.assigned + b.completed)
  }),
)

const selected = ref('')
const error = ref('')

function confirm() {
  if (!selected.value) {
    error.value = '请选择一名候选评审人'
    return
  }
  const ok = replaceReviewer(props.materialId, props.oldReviewerId, selected.value)
  if (ok) {
    emit('replaced')
    emit('close')
  } else {
    error.value = '该候选人不可用（回避、重复或超上限）'
  }
}
</script>

<template>
  <div class="mask" @click.self="emit('close')">
    <div class="dialog">
      <h3>替换评审人</h3>
      <p class="muted">
        材料：{{ material?.title }}（需 {{ material?.required }} 人）<br />
        被替换：{{ oldReviewer?.name }}（{{ oldReviewer?.org }}）
      </p>
      <div class="list">
        <label
          v-for="c in sorted"
          :key="c.id"
          class="item"
          :class="{ disabled: !c.eligible, active: selected === c.id }"
        >
          <input
            type="radio"
            name="candidate"
            :value="c.id"
            v-model="selected"
            :disabled="!c.eligible"
          />
          <span class="name">{{ c.name }}</span>
          <span class="muted">{{ c.org }}</span>
          <span class="muted">待办 {{ c.assigned }}/{{ c.cap }} · 已完成 {{ c.completed }}</span>
          <span v-if="!c.eligible" class="tag danger">{{ c.reason }}</span>
          <span v-else class="tag ok">可选</span>
        </label>
      </div>
      <p v-if="error" class="error">{{ error }}</p>
      <div class="actions">
        <button @click="emit('close')">取消</button>
        <button class="primary" @click="confirm" :disabled="!selected">确认替换</button>
      </div>
    </div>
  </div>
</template>

<style scoped>
.mask {
  position: fixed;
  inset: 0;
  background: rgba(15, 23, 42, 0.45);
  display: flex;
  align-items: center;
  justify-content: center;
  z-index: 50;
}

.dialog {
  background: #fff;
  border-radius: 10px;
  padding: 20px 24px;
  width: 560px;
  max-width: 92vw;
  max-height: 84vh;
  overflow: auto;
}

.dialog h3 {
  margin: 0 0 8px;
}

.list {
  margin: 12px 0;
  display: flex;
  flex-direction: column;
  gap: 6px;
}

.item {
  display: flex;
  align-items: center;
  gap: 10px;
  padding: 8px 10px;
  border: 1px solid var(--border);
  border-radius: 8px;
  cursor: pointer;
}

.item.active {
  border-color: var(--primary);
  background: #eff6ff;
}

.item.disabled {
  opacity: 0.55;
  cursor: not-allowed;
}

.name {
  font-weight: 600;
  min-width: 64px;
}

.error {
  color: var(--danger);
  font-size: 13px;
}

.actions {
  display: flex;
  justify-content: flex-end;
  gap: 8px;
}
</style>
