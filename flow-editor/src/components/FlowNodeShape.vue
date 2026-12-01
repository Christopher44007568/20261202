<script setup lang="ts">
import { computed } from 'vue'
import type { FlowNode } from '../model/types'
import { DECISION_HEIGHT, DECISION_WIDTH, nodeDimensions } from './geometry'

const props = defineProps<{
  node: FlowNode
  selected: boolean
  highlighted: boolean
  diagnostic: 'none' | 'warning' | 'error'
}>()

const emit = defineEmits<{
  select: [id: string]
  startDrag: [id: string, event: PointerEvent]
  startConnect: [id: string, event: PointerEvent]
}>()

const dimensions = computed(() => nodeDimensions(props.node.kind))

const fill = computed(() => {
  const colors: Record<FlowNode['kind'], string> = {
    start: '#dcfce7',
    action: '#eff6ff',
    decision: '#fff7ed',
    end: '#fef2f2'
  }
  return colors[props.node.kind]
})

const stroke = computed(() => {
  if (props.diagnostic === 'error') return '#dc2626'
  if (props.diagnostic === 'warning') return '#d97706'
  if (props.selected) return '#2563eb'
  if (props.highlighted) return '#16a34a'
  return '#475569'
})

const strokeWidth = computed(() => (props.selected || props.highlighted ? 3 : 2))

const decisionPoints = computed(() => {
  const halfWidth = DECISION_WIDTH / 2
  const halfHeight = DECISION_HEIGHT / 2
  return [
    [props.node.x, props.node.y - halfHeight],
    [props.node.x + halfWidth, props.node.y],
    [props.node.x, props.node.y + halfHeight],
    [props.node.x - halfWidth, props.node.y]
  ]
    .map((point) => point.join(','))
    .join(' ')
})
</script>

<template>
  <g
    class="flow-node"
    :data-node-id="node.id"
    :class="{ selected, highlighted }"
    @pointerdown.stop="emit('startDrag', node.id, $event)"
    @click.stop="emit('select', node.id)"
  >
    <rect
      v-if="node.kind === 'action'"
      :x="node.x - dimensions.width / 2"
      :y="node.y - dimensions.height / 2"
      :width="dimensions.width"
      :height="dimensions.height"
      rx="10"
      :fill="fill"
      :stroke="stroke"
      :stroke-width="strokeWidth"
    />
    <polygon
      v-else-if="node.kind === 'decision'"
      :points="decisionPoints"
      :fill="fill"
      :stroke="stroke"
      :stroke-width="strokeWidth"
    />
    <circle
      v-else
      :cx="node.x"
      :cy="node.y"
      r="44"
      :fill="fill"
      :stroke="stroke"
      :stroke-width="strokeWidth + 1"
    />
    <circle
      v-if="node.kind === 'end'"
      :cx="node.x"
      :cy="node.y"
      r="36"
      fill="none"
      :stroke="stroke"
      :stroke-width="strokeWidth"
    />
    <text class="node-kind" :x="node.x" :y="node.y - 12" text-anchor="middle">
      {{ { start: '开始', action: '操作', decision: '判定', end: '终止' }[node.kind] }}
    </text>
    <text class="node-label" :x="node.x" :y="node.y + 10" text-anchor="middle">
      {{ node.label }}
    </text>
    <circle
      v-if="node.kind !== 'end'"
      class="connect-port"
      :cx="node.x + dimensions.width / 2 + 8"
      :cy="node.y"
      r="7"
      @pointerdown.stop="emit('startConnect', node.id, $event)"
    />
  </g>
</template>

<style scoped>
.flow-node {
  cursor: grab;
}
.flow-node:active {
  cursor: grabbing;
}
.node-kind {
  font-size: 11px;
  fill: #64748b;
  font-weight: 700;
  pointer-events: none;
}
.node-label {
  font-size: 14px;
  fill: #0f172a;
  font-weight: 600;
  pointer-events: none;
}
.connect-port {
  fill: #2563eb;
  stroke: #ffffff;
  stroke-width: 2;
  cursor: crosshair;
}
.highlighted .node-label {
  fill: #166534;
}
</style>
