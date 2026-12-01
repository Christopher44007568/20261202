<script setup lang="ts">
import type { Person } from '../types'

withDefaults(
  defineProps<{
    person: Person
    size?: number
    showName?: boolean
  }>(),
  {
    size: 28,
    showName: true,
  },
)
</script>

<template>
  <span class="assignee" :class="{ compact: !showName }">
    <span
      class="avatar"
      :style="{
        width: `${size}px`,
        height: `${size}px`,
        backgroundColor: `${person.color}18`,
        borderColor: `${person.color}32`,
        color: person.color,
      }"
      :title="person.name"
    >
      {{ person.initials }}
    </span>
    <span v-if="showName" class="assignee-name">{{ person.name }}</span>
  </span>
</template>

<style scoped>
.assignee {
  display: inline-flex;
  min-width: 0;
  align-items: center;
  gap: 7px;
}

.avatar {
  display: inline-grid;
  flex: 0 0 auto;
  place-items: center;
  border: 1px solid;
  border-radius: 50%;
  font-size: 11px;
  font-weight: 700;
  line-height: 1;
}

.assignee-name {
  overflow: hidden;
  color: var(--ink-2);
  font-size: 12px;
  font-weight: 600;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.compact .avatar {
  box-shadow: 0 0 0 2px var(--surface);
}
</style>
