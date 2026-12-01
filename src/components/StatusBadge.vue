<script setup lang="ts">
import type { AppStatus } from '../types'

const props = defineProps<{ status: AppStatus; pulse?: boolean }>()

const classMap: Record<AppStatus['kind'], string> = {
  recused: 'badge-violet',
  submitted: 'badge-green',
  reconfirm: 'badge-amber',
  draft: 'badge-blue',
  todo: 'badge-gray'
}
</script>

<template>
  <span class="badge" :class="[classMap[props.status.kind], props.pulse && props.status.kind === 'reconfirm' ? 'pulse-dot' : '']">
    {{ props.status.label }}
  </span>
</template>
