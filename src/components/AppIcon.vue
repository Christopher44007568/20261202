<script setup lang="ts">
type IconName =
  | 'search'
  | 'plus'
  | 'grip'
  | 'calendar'
  | 'link'
  | 'note'
  | 'trash'
  | 'close'
  | 'chevron-down'
  | 'arrow-right'
  | 'warning'
  | 'save'
  | 'hard-drive'
  | 'wifi'
  | 'wifi-off'
  | 'spark'
  | 'check'
  | 'sliders'
  | 'leaf'

withDefaults(
  defineProps<{
    name: IconName
    size?: number
    strokeWidth?: number
  }>(),
  {
    size: 18,
    strokeWidth: 1.8,
  },
)
</script>

<template>
  <svg
    :width="size"
    :height="size"
    viewBox="0 0 24 24"
    fill="none"
    stroke="currentColor"
    :stroke-width="strokeWidth"
    stroke-linecap="round"
    stroke-linejoin="round"
    aria-hidden="true"
  >
    <template v-if="name === 'search'">
      <circle cx="11" cy="11" r="6.5" />
      <path d="m16 16 4.2 4.2" />
    </template>
    <template v-else-if="name === 'plus'">
      <path d="M12 5v14M5 12h14" />
    </template>
    <template v-else-if="name === 'grip'">
      <circle cx="8" cy="7" r=".8" fill="currentColor" />
      <circle cx="16" cy="7" r=".8" fill="currentColor" />
      <circle cx="8" cy="12" r=".8" fill="currentColor" />
      <circle cx="16" cy="12" r=".8" fill="currentColor" />
      <circle cx="8" cy="17" r=".8" fill="currentColor" />
      <circle cx="16" cy="17" r=".8" fill="currentColor" />
    </template>
    <template v-else-if="name === 'calendar'">
      <rect x="3.5" y="5.5" width="17" height="15" rx="2.5" />
      <path d="M7.5 3.5v4M16.5 3.5v4M3.5 10h17" />
    </template>
    <template v-else-if="name === 'link'">
      <path d="M9.2 14.8 14.8 9.2" />
      <path d="M7.4 17.9 6 19.3a3.7 3.7 0 0 1-5.2-5.2l3.1-3.1A3.7 3.7 0 0 1 9.1 11" transform="translate(2.1 -1.3)" />
      <path d="m16.6 6.1 1.4-1.4a3.7 3.7 0 0 1 5.2 5.2l-3.1 3.1a3.7 3.7 0 0 1-5.2 0" transform="translate(-2.1 1.3)" />
    </template>
    <template v-else-if="name === 'note'">
      <path d="M5 3.5h9.5L19 8v12.5H5z" />
      <path d="M14.5 3.5V8H19M8 12h8M8 16h5.5" />
    </template>
    <template v-else-if="name === 'trash'">
      <path d="M4 6.5h16M9 3.5h6l1 3H8zM6.5 6.5l.8 14h9.4l.8-14M10 10.5v6M14 10.5v6" />
    </template>
    <template v-else-if="name === 'close'">
      <path d="m6 6 12 12M18 6 6 18" />
    </template>
    <template v-else-if="name === 'chevron-down'">
      <path d="m7 9.5 5 5 5-5" />
    </template>
    <template v-else-if="name === 'arrow-right'">
      <path d="M4.5 12h15M14 6.5l5.5 5.5-5.5 5.5" />
    </template>
    <template v-else-if="name === 'warning'">
      <path d="M12 3.5 22 20H2z" />
      <path d="M12 9v5M12 17.2v.1" />
    </template>
    <template v-else-if="name === 'save'">
      <path d="M4 4h13l3 3v13H4z" />
      <path d="M8 4v5h8V4M8 20v-6h8v6" />
    </template>
    <template v-else-if="name === 'hard-drive'">
      <rect x="3" y="5" width="18" height="14" rx="2.5" />
      <path d="M3 12h18M7 16h.1M11 16h.1" />
    </template>
    <template v-else-if="name === 'wifi'">
      <path d="M3.5 9a13 13 0 0 1 17 0M6.5 12.5a8.5 8.5 0 0 1 11 0M9.5 16a4 4 0 0 1 5 0" />
      <circle cx="12" cy="19" r=".8" fill="currentColor" />
    </template>
    <template v-else-if="name === 'wifi-off'">
      <path d="M3 3l18 18M8.4 8.4a13 13 0 0 1 12.1.6M6.5 12.5a8.5 8.5 0 0 1 3.8-1.7M13.7 12.2a8.4 8.4 0 0 1 3.8 1.1M9.5 16a4 4 0 0 1 5 0" />
      <circle cx="12" cy="19" r=".8" fill="currentColor" />
    </template>
    <template v-else-if="name === 'spark'">
      <path d="m12 2 1.3 5.7L19 9l-5.7 1.3L12 16l-1.3-5.7L5 9l5.7-1.3zM19 16l.6 2.4L22 19l-2.4.6L19 22l-.6-2.4L16 19l2.4-.6z" />
    </template>
    <template v-else-if="name === 'check'">
      <path d="m4.5 12.5 5 5 10-11" />
    </template>
    <template v-else-if="name === 'sliders'">
      <path d="M4 7h8M16 7h4M4 17h4M12 17h8" />
      <circle cx="14" cy="7" r="2" />
      <circle cx="10" cy="17" r="2" />
    </template>
    <template v-else-if="name === 'leaf'">
      <path d="M20.5 3.5C11 4 5.6 8.2 5 15.2c-.2 2.1.6 3.8 1.7 5.3" />
      <path d="M6.7 20.5C15.5 20 20 14 20.5 3.5c-3 3-5.1 6-6.3 9.1-1 2.6-1.3 5.1-1 7.9" />
    </template>
  </svg>
</template>
