<script setup lang="ts">
import type { ChangeKind } from '../types'

defineProps<{ kind: ChangeKind }>()

const LABELS: Record<ChangeKind, string> = {
  added: '新增',
  removed: '删除',
  moved: '移动/调整',
  unchanged: '受依赖影响'
}
</script>

<template>
  <span class="badge" :class="`badge-${kind}`">{{ LABELS[kind] }}</span>
</template>
