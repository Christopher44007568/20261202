<script setup lang="ts">
import { reactive, watch } from 'vue'
import type { AbnormalNote, Severity } from '@/types'

const props = defineProps<{
  deviceId: string
  stepId: string
  note?: AbnormalNote | null
}>()

const emit = defineEmits<{
  submit: [
    payload: {
      id?: string
      stepId: string
      deviceId: string
      description: string
      severity: Severity
      handled?: boolean
    },
  ]
  close: []
}>()

const form = reactive<{ description: string; severity: Severity }>({
  description: '',
  severity: 'medium',
})

watch(
  () => props.note,
  (note) => {
    form.description = note?.description ?? ''
    form.severity = note?.severity ?? 'medium'
  },
  { immediate: true },
)

function submit() {
  if (!form.description.trim()) {
    return
  }
  emit('submit', {
    id: props.note?.id,
    stepId: props.stepId,
    deviceId: props.deviceId,
    description: form.description.trim(),
    severity: form.severity,
    handled: props.note?.handled,
  })
}

const severityText: Record<Severity, string> = {
  low: '一般',
  medium: '较重',
  high: '紧急',
}
</script>

<template>
  <div class="modal-mask" @click.self="emit('close')">
    <div class="card modal">
      <h2 style="margin-top: 0">{{ props.note ? '编辑异常说明' : '登记异常说明' }}</h2>
      <div class="field">
        <label>异常描述 *</label>
        <textarea
          v-model="form.description"
          placeholder="现象、读数、环境条件、临时处置措施等"
        ></textarea>
      </div>
      <div class="field">
        <label>严重程度</label>
        <select v-model="form.severity">
          <option value="low">{{ severityText.low }}</option>
          <option value="medium">{{ severityText.medium }}</option>
          <option value="high">{{ severityText.high }}</option>
        </select>
      </div>
      <div class="row" style="justify-content: flex-end">
        <button @click="emit('close')">取消</button>
        <button class="primary" :disabled="!form.description.trim()" @click="submit">
          保存
        </button>
      </div>
    </div>
  </div>
</template>
