<script setup lang="ts">
import { reactive, watch } from 'vue'
import type { Device } from '@/types'

const props = defineProps<{
  device?: Device | null
}>()

const emit = defineEmits<{
  submit: [payload: { id?: string; code: string; name: string; location: string; remark: string }]
  close: []
}>()

const form = reactive({
  code: '',
  name: '',
  location: '',
  remark: '',
})

watch(
  () => props.device,
  (device) => {
    form.code = device?.code ?? ''
    form.name = device?.name ?? ''
    form.location = device?.location ?? ''
    form.remark = device?.remark ?? ''
  },
  { immediate: true },
)

function submit() {
  if (!form.code.trim() || !form.name.trim()) {
    return
  }
  emit('submit', {
    id: props.device?.id,
    code: form.code.trim(),
    name: form.name.trim(),
    location: form.location.trim(),
    remark: form.remark.trim(),
  })
}
</script>

<template>
  <div class="modal-mask" @click.self="emit('close')">
    <div class="card modal">
      <h2 style="margin-top: 0">{{ props.device ? '编辑设备' : '新增设备' }}</h2>
      <div class="field">
        <label>设备编号 *</label>
        <input v-model="form.code" placeholder="例如 PUMP-002" />
      </div>
      <div class="field">
        <label>设备名称 *</label>
        <input v-model="form.name" placeholder="例如 增压水泵" />
      </div>
      <div class="field">
        <label>安装位置</label>
        <input v-model="form.location" placeholder="例如 3 号巡检点" />
      </div>
      <div class="field">
        <label>备注</label>
        <textarea v-model="form.remark" placeholder="巡检注意事项"></textarea>
      </div>
      <div class="row" style="justify-content: flex-end">
        <button @click="emit('close')">取消</button>
        <button class="primary" :disabled="!form.code.trim() || !form.name.trim()" @click="submit">
          保存
        </button>
      </div>
    </div>
  </div>
</template>
