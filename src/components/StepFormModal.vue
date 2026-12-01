<script setup lang="ts">
import { reactive, watch } from 'vue'
import type { InspectionStep } from '@/types'

const props = defineProps<{
  deviceId: string
  step?: InspectionStep | null
  nextOrder: number
}>()

const emit = defineEmits<{
  submit: [
    payload: {
      id?: string
      deviceId: string
      title: string
      detail: string
      order: number
      status?: InspectionStep['status']
    },
  ]
  close: []
}>()

const form = reactive({ title: '', detail: '', order: 0 })

watch(
  () => props.step,
  (step) => {
    form.title = step?.title ?? ''
    form.detail = step?.detail ?? ''
    form.order = step?.order ?? props.nextOrder
  },
  { immediate: true },
)

function submit() {
  if (!form.title.trim()) {
    return
  }
  emit('submit', {
    id: props.step?.id,
    deviceId: props.deviceId,
    title: form.title.trim(),
    detail: form.detail.trim(),
    order: form.order,
    status: props.step?.status,
  })
}
</script>

<template>
  <div class="modal-mask" @click.self="emit('close')">
    <div class="card modal">
      <h2 style="margin-top: 0">{{ props.step ? '编辑检查步骤' : '新增检查步骤' }}</h2>
      <div class="field">
        <label>步骤名称 *</label>
        <input v-model="form.title" placeholder="例如 检查接地电阻" />
      </div>
      <div class="field">
        <label>检查内容</label>
        <textarea v-model="form.detail" placeholder="操作方法、读数范围等"></textarea>
      </div>
      <div class="field">
        <label>排序</label>
        <input v-model.number="form.order" type="number" min="0" />
      </div>
      <div class="row" style="justify-content: flex-end">
        <button @click="emit('close')">取消</button>
        <button class="primary" :disabled="!form.title.trim()" @click="submit">保存</button>
      </div>
    </div>
  </div>
</template>
