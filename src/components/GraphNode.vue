<script setup>
import { computed } from 'vue'
import { TYPE_META } from '../core/graph.js'
import { STATUS } from '../core/status.js'

const props = defineProps({
  node: { type: Object, required: true },
  status: { type: String, default: STATUS.OK },
  selected: Boolean,
  connectSource: Boolean,
  dimmed: Boolean,
  onCriticalPath: Boolean
})
const emit = defineEmits(['select', 'drag-start', 'drag-move', 'drag-end', 'connect'])

const W = 148
const H = 46

const statusColor = computed(
  () =>
    ({
      [STATUS.OK]: '#35b57f',
      [STATUS.EXPIRED]: '#e05252',
      [STATUS.INCOMPLETE]: '#f0a13c',
      [STATUS.BLOCKED]: '#8a8f9c',
      [STATUS.CYCLE]: '#c03fd4'
    })[props.status] || '#35b57f'
)

function onPointerDown(e) {
  if (e.button !== 0) return
  e.stopPropagation()
  emit('select', props.node.id)
  emit('drag-start', { id: props.node.id, x: e.clientX, y: e.clientY })
  e.target.setPointerCapture?.(e.pointerId)
}
function onPointerMove(e) {
  emit('drag-move', { id: props.node.id, x: e.clientX, y: e.clientY })
}
function onPointerUp(e) {
  emit('drag-end', { id: props.node.id })
}
function onPortClick(e) {
  e.stopPropagation()
  emit('connect', props.node.id)
}
</script>

<template>
  <g
    :transform="`translate(${node.x}, ${node.y})`"
    :opacity="dimmed ? 0.18 : 1"
    class="gnode"
    :class="{ selected, critical: onCriticalPath }"
    @pointerdown="onPointerDown"
    @pointermove="onPointerMove"
    @pointerup="onPointerUp"
  >
    <rect
      :width="W"
      :height="H"
      rx="8"
      :fill="TYPE_META[node.type].color"
      fill-opacity="0.14"
      :stroke="selected ? '#fff' : onCriticalPath ? '#ffd54a' : TYPE_META[node.type].color"
      :stroke-width="selected || onCriticalPath ? 2.5 : 1.2"
    />
    <rect x="0" y="0" width="5" :height="H" rx="2" :fill="statusColor" />
    <text x="12" y="20" class="node-label">{{ node.label }}</text>
    <text x="12" y="37" class="node-sub">{{ TYPE_META[node.type].label }} · {{ node.duration || 1 }}d</text>
    <circle
      :cx="W"
      :cy="H / 2"
      r="6"
      class="port"
      :fill="connectSource ? '#ffd54a' : '#dfe6f3'"
      @pointerdown.stop="onPortClick"
    />
    <circle cx="0" :cy="H / 2" r="4" fill="#9aa5bb" />
  </g>
</template>

<style scoped>
.gnode {
  cursor: grab;
  user-select: none;
}
.gnode:active {
  cursor: grabbing;
}
.node-label {
  fill: #e8edf7;
  font-size: 12px;
  font-weight: 600;
  pointer-events: none;
}
.node-sub {
  fill: #9aa5bb;
  font-size: 10px;
  pointer-events: none;
}
.port {
  cursor: crosshair;
  stroke: #2a3145;
  stroke-width: 1.5;
}
</style>
