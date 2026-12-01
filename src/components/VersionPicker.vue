<script setup lang="ts">
import type { ScheduleVersion } from '../types'

defineProps<{
  label: string
  modelValue: string
  versions: ScheduleVersion[]
  disabledId?: string
}>()

const emit = defineEmits<{
  'update:modelValue': [value: string]
}>()
</script>

<template>
  <label class="picker">
    <span class="picker-label">{{ label }}</span>
    <select
      :value="modelValue"
      @change="emit('update:modelValue', ($event.target as HTMLSelectElement).value)"
    >
      <option v-for="version in versions" :key="version.id" :value="version.id">
        {{ version.name }}（{{ version.tasks.length }} 项）
      </option>
    </select>
  </label>
</template>
