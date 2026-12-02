<script setup lang="ts">
import { computed } from 'vue'

const props = withDefaults(
  defineProps<{
    name: string
    size?: number
  }>(),
  { size: 16 },
)

const paths: Record<string, string[]> = {
  swap: [
    'M7 7h11l-3-3',
    'M18 17H7l3 3',
    'M18 7l-3 3',
    'M6 17l3-3',
  ],
  sparkles: [
    'M12 3l1.1 3.3L16.5 8l-3.4 1.7L12 13l-1.1-3.3L7.5 8l3.4-1.7L12 3Z',
    'M5 13l.8 2.2L8 16l-2.2.8L5 19l-.8-2.2L2 16l2.2-.8L5 13Z',
    'M18.5 14l.7 1.8 1.8.7-1.8.7-.7 1.8-.7-1.8-1.8-.7 1.8-.7.7-1.8Z',
  ],
  upload: ['M12 16V4', 'm7 9 5-5 5 5', 'M4 15v4h16v-4'],
  download: ['M12 4v12', 'm7 11 5 5 5-5', 'M4 15v4h16v-4'],
  'chevron-down': ['m7 9 5 5 5-5'],
  plus: ['M12 5v14', 'M5 12h14'],
  search: ['M11 19a8 8 0 1 0 0-16 8 8 0 0 0 0 16Z', 'm17 17 4 4'],
  board: [
    'M4 4h16v16H4z',
    'M9 4v16',
    'M15 4v16',
  ],
  list: ['M8 6h12', 'M8 12h12', 'M8 18h12', 'M4 6h.01', 'M4 12h.01', 'M4 18h.01'],
  clock: ['M12 21a9 9 0 1 0 0-18 9 9 0 0 0 0 18Z', 'M12 7v5l3 2'],
  user: ['M20 21a8 8 0 0 0-16 0', 'M12 13a4 4 0 1 0 0-8 4 4 0 0 0 0 8Z'],
  file: ['M14 3H6v18h12V7', 'M14 3v4h4', 'M9 13h6', 'M9 17h4'],
  paperclip: [
    'm21 11-8.5 8.5a5 5 0 0 1-7-7L14 4a3.5 3.5 0 0 1 5 5L10 18a2 2 0 0 1-3-3l8-8',
  ],
  note: ['M5 3h14v18H5z', 'M9 8h6', 'M9 12h6', 'M9 16h4'],
  shield: ['M12 3l8 3v6c0 5-3.4 8-8 9-4.6-1-8-4-8-9V6l8-3Z', 'm8.5 12 2.3 2.3 4.7-4.8'],
  check: ['m4.5 12.5 5 5L20 6.5'],
  x: ['M6 6l12 12', 'M18 6 6 18'],
  refresh: ['M20 11a8 8 0 1 0-2 6', 'm16 16 2 2 2-2'],
  eye: ['M2.5 12s3.5-6 9.5-6 9.5 6 9.5 6-3.5 6-9.5 6S2.5 12 2.5 12Z', 'M12 15a3 3 0 1 0 0-6 3 3 0 0 0 0 6Z'],
  trash: ['M4 7h16', 'M9 7V4h6v3', 'M6 7l1 14h10l1-14', 'M10 11v6', 'M14 11v6'],
  external: ['M14 4h6v6', 'M20 4 11 13', 'M9 5H4v15h15v-5'],
  link: ['M10 13a5 5 0 0 0 7 0l2-2a5 5 0 0 0-7-7l-1 1', 'M14 11a5 5 0 0 0-7 0l-2 2a5 5 0 0 0 7 7l1-1'],
  image: ['M4 4h16v16H4z', 'm4 16 5-5 4 4 3-3 4 4', 'M15 8h.01'],
  warning: ['M12 3 2.5 20h19L12 3Z', 'M12 9v5', 'M12 17h.01'],
  package: ['m12 3 9 5-9 5-9-5 9-5Z', 'M3 8v9l9 5 9-5V8', 'M12 13v9'],
  arrow: ['M4 12h15', 'm14 6 6 6-6 6'],
  save: ['M5 4h12l2 2v14H5z', 'M8 4v6h8V4', 'M8 14h8v6H8z'],
  more: ['M5 12h.01', 'M12 12h.01', 'M19 12h.01'],
  filter: ['M3 5h18', 'M6 12h12', 'M9 19h6'],
  calendar: ['M4 6h16v14H4z', 'M8 3v6', 'M16 3v6', 'M4 10h16'],
  inbox: ['M4 5h16v14H4z', 'M4 13h4l2 3h4l2-3h4'],
}

const iconPaths = computed(() => paths[props.name] ?? paths.file)
</script>

<template>
  <span class="icon" :style="{ width: `${size}px`, height: `${size}px` }">
    <svg
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      stroke-width="1.8"
      stroke-linecap="round"
      stroke-linejoin="round"
      aria-hidden="true"
    >
      <path v-for="path in iconPaths" :key="path" :d="path" />
    </svg>
  </span>
</template>
