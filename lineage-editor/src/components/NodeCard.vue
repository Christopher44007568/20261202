<script setup lang="ts">
import { computed } from 'vue'
import {
  HEADER_HEIGHT,
  NODE_WIDTH,
  ROW_HEIGHT,
  type PipelineNode
} from '../lib/types'
import {
  fieldPortId,
  nodeHeight,
  rowY,
  transformInPortId,
  transformOutPortId
} from '../lib/geometry'
import { useStore } from '../lib/store'

const props = defineProps<{ node: PipelineNode }>()
const store = useStore()

const height = computed(() => nodeHeight(props.node))
const kindLabel = computed(() =>
  props.node.kind === 'dataset' ? '数据集' : props.node.kind === 'transform' ? '转换' : '输出目标'
)
const kindClass = computed(() => `node-${props.node.kind}`)

function rowPortIds(index: number): { left: string | null; right: string | null } {
  if (props.node.kind === 'transform') {
    const mapping = props.node.mappings[index]
    return {
      left: transformInPortId(props.node.id, mapping.id),
      right: transformOutPortId(props.node.id, mapping.id)
    }
  }
  const field = props.node.fields[index]
  return {
    left: props.node.kind === 'dataset' ? null : fieldPortId(props.node.id, field.id),
    right: props.node.kind === 'output' ? null : fieldPortId(props.node.id, field.id)
  }
}

function isHighlighted(portId: string): boolean {
  return store.traceCoverage.value.ports.has(portId)
}

function isBroken(portId: string): boolean {
  return store.brokenPortSet.value.has(portId)
}

let dragOffset: { x: number; y: number } | null = null

function startDrag(event: PointerEvent): void {
  const toCanvas = (clientX: number, clientY: number): { x: number; y: number } => ({
    x: (clientX - store.ui.panX) / store.ui.zoom,
    y: (clientY - store.ui.panY) / store.ui.zoom
  })
  const start = toCanvas(event.clientX, event.clientY)
  dragOffset = { x: start.x - props.node.x, y: start.y - props.node.y }
  store.selectNode(props.node.id)
  const move = (moveEvent: PointerEvent): void => {
    if (!dragOffset) return
    const point = toCanvas(moveEvent.clientX, moveEvent.clientY)
    props.node.x = point.x - dragOffset.x
    props.node.y = point.y - dragOffset.y
  }
  const up = (): void => {
    dragOffset = null
    window.removeEventListener('pointermove', move)
    window.removeEventListener('pointerup', up)
  }
  window.addEventListener('pointermove', move)
  window.addEventListener('pointerup', up)
}
</script>

<template>
  <g
    class="node-card"
    :class="[kindClass, { selected: store.ui.selectedNodeId === node.id }]"
    :transform="`translate(${node.x}, ${node.y})`"
  >
    <rect
      class="node-body"
      :width="NODE_WIDTH"
      :height="height"
      rx="10"
      @pointerdown="startDrag"
    />
    <rect class="node-header" :width="NODE_WIDTH" :height="HEADER_HEIGHT" rx="10" @pointerdown="startDrag" />
    <text class="node-title" x="12" :y="HEADER_HEIGHT / 2 + 5">{{ node.title }}</text>
    <text class="node-kind" :x="NODE_WIDTH - 12" :y="HEADER_HEIGHT / 2 + 5">{{ kindLabel }}</text>

    <template v-for="(item, index) in node.kind === 'transform' ? node.mappings : node.fields" :key="item.id">
      <line
        class="row-sep"
        :x1="0"
        :x2="NODE_WIDTH"
        :y1="HEADER_HEIGHT + index * ROW_HEIGHT"
        :y2="HEADER_HEIGHT + index * ROW_HEIGHT"
      />
      <text class="row-name" x="14" :y="rowY(node, index) - node.y + 4">{{ item.name }}</text>
      <text class="row-type" x="14" :y="rowY(node, index) - node.y + 17">{{ item.type }}</text>

      <circle
        v-if="rowPortIds(index).left"
        class="port port-in"
        :class="{ traced: isHighlighted(rowPortIds(index).left!), broken: isBroken(rowPortIds(index).left!) }"
        :cy="rowY(node, index) - node.y"
        r="6"
        @click.stop="store.clickPort(rowPortIds(index).left!, false)"
      />
      <circle
        v-if="rowPortIds(index).right"
        class="port port-out"
        :class="{
          traced: isHighlighted(rowPortIds(index).right!),
          broken: isBroken(rowPortIds(index).right!),
          pending: store.ui.pendingFrom === rowPortIds(index).right
        }"
        :cx="NODE_WIDTH"
        :cy="rowY(node, index) - node.y"
        r="6"
        @click.stop="store.clickPort(rowPortIds(index).right!, true)"
      />
      <g v-if="rowPortIds(index).left" @click.stop="store.trace(rowPortIds(index).left!)">
        <rect
          class="trace-hit"
          x="8"
          :y="HEADER_HEIGHT + index * ROW_HEIGHT + 2"
          :width="NODE_WIDTH - 16"
          :height="ROW_HEIGHT - 4"
        />
      </g>
    </template>

    <text
      v-if="(node.kind === 'transform' ? node.mappings.length : node.fields.length) === 0"
      class="empty-hint"
      :x="NODE_WIDTH / 2"
      :y="HEADER_HEIGHT + 26"
    >
      在右侧面板添加
    </text>
  </g>
</template>

<style scoped>
.node-body {
  fill: var(--panel);
  stroke: var(--border);
  stroke-width: 1;
}
.node-header {
  fill: var(--head);
}
.node-card.selected .node-body {
  stroke: var(--accent);
  stroke-width: 2;
}
.node-title {
  font-size: 13px;
  font-weight: 700;
  fill: var(--text);
}
.node-kind {
  font-size: 10px;
  text-anchor: end;
  fill: var(--muted);
}
.row-sep {
  stroke: var(--border);
  stroke-dasharray: 3 3;
}
.row-name {
  font-size: 12px;
  fill: var(--text);
}
.row-type {
  font-size: 10px;
  fill: var(--muted);
}
.empty-hint {
  font-size: 11px;
  text-anchor: middle;
  fill: var(--muted);
}
.port {
  cursor: pointer;
  stroke: var(--panel);
  stroke-width: 2;
}
.port-in {
  fill: var(--muted);
}
.port-out {
  fill: #5b8def;
}
.port.traced {
  fill: var(--trace);
  stroke: var(--trace-strong);
}
.port.broken {
  fill: var(--danger);
}
.port.pending {
  stroke: var(--trace-strong);
  stroke-width: 3;
}
.trace-hit {
  fill: transparent;
  cursor: pointer;
}
.node-dataset .node-header {
  fill: rgba(91, 141, 239, 0.18);
}
.node-transform .node-header {
  fill: rgba(168, 117, 255, 0.2);
}
.node-output .node-header {
  fill: rgba(46, 184, 138, 0.2);
}
</style>
