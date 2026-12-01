<script setup lang="ts">
import { computed, ref } from 'vue'
import NodeCard from './NodeCard.vue'
import EdgeLayer from './EdgeLayer.vue'
import { useStore } from '../lib/store'
import { edgePath, portPosition } from '../lib/geometry'
import type { NodeKind } from '../lib/types'

const store = useStore()
const svgRef = ref<SVGSVGElement | null>(null)
const mouse = ref({ x: 0, y: 0 })

const transform = computed(
  () => `translate(${store.ui.panX}, ${store.ui.panY}) scale(${store.ui.zoom})`
)

const pendingPath = computed(() => {
  if (!store.ui.pendingFrom) return null
  const from = portPosition(store.ui.pendingFrom, store.state.nodes)
  if (!from) return null
  return edgePath(from, mouse.value)
})

function toCanvas(event: MouseEvent): { x: number; y: number } {
  return {
    x: (event.clientX - store.ui.panX) / store.ui.zoom,
    y: (event.clientY - store.ui.panY) / store.ui.zoom
  }
}

function onMove(event: MouseEvent): void {
  mouse.value = toCanvas(event)
}

let panning: { x: number; y: number } | null = null
function startPan(event: MouseEvent): void {
  panning = { x: event.clientX - store.ui.panX, y: event.clientY - store.ui.panY }
  store.selectNode(null)
  const move = (moveEvent: MouseEvent): void => {
    if (!panning) return
    store.ui.panX = moveEvent.clientX - panning.x
    store.ui.panY = moveEvent.clientY - panning.y
  }
  const up = (): void => {
    panning = null
    window.removeEventListener('mousemove', move)
    window.removeEventListener('mouseup', up)
  }
  window.addEventListener('mousemove', move)
  window.addEventListener('mouseup', up)
}

function onWheel(event: WheelEvent): void {
  event.preventDefault()
  const factor = event.deltaY < 0 ? 1.1 : 0.9
  const next = Math.min(2, Math.max(0.3, store.ui.zoom * factor))
  const world = toCanvas(event)
  store.ui.panX = event.clientX - world.x * next
  store.ui.panY = event.clientY - world.y * next
  store.ui.zoom = next
}

function addAt(kind: NodeKind, event: MouseEvent): void {
  const point = toCanvas(event)
  store.addNode(kind, point.x - 110, point.y - 30)
}

function resetView(): void {
  store.ui.zoom = 1
  store.ui.panX = 0
  store.ui.panY = 0
}
</script>

<template>
  <div class="canvas-wrap">
    <svg
      ref="svgRef"
      class="canvas"
      @mousemove="onMove"
      @mousedown="startPan"
      @wheel="onWheel"
    >
      <defs>
    <pattern id="grid" width="24" height="24" patternUnits="userSpaceOnUse">
          <circle cx="1" cy="1" r="1" fill="var(--grid-dot)" />
        </pattern>
      </defs>
      <rect class="grid-bg" width="100%" height="100%" fill="url(#grid)" />
      <g :transform="transform">
        <EdgeLayer />
        <path v-if="pendingPath" class="pending-edge" :d="pendingPath" fill="none" />
        <NodeCard v-for="node in store.state.nodes" :key="node.id" :node="node" />
      </g>
    </svg>
    <div class="canvas-toolbar">
      <button @click.stop="addAt('dataset', $event)">+ 数据集</button>
      <button @click.stop="addAt('transform', $event)">+ 转换</button>
      <button @click.stop="addAt('output', $event)">+ 输出目标</button>
      <span class="spacer" />
      <button @click.stop="resetView">视图复位</button>
    </div>
  </div>
</template>

<style scoped>
.canvas-wrap {
  position: relative;
  flex: 1;
  min-width: 0;
  overflow: hidden;
}
.canvas {
  width: 100%;
  height: 100%;
  display: block;
  background: var(--bg);
}
.grid-bg {
  width: 100%;
  height: 100%;
}
.pending-edge {
  stroke: var(--trace);
  stroke-width: 2;
  stroke-dasharray: 6 4;
}
.canvas-toolbar {
  position: absolute;
  top: 12px;
  left: 12px;
  display: flex;
  gap: 8px;
}
.canvas-toolbar button {
  background: var(--panel);
  border: 1px solid var(--border);
  color: var(--text);
  border-radius: 6px;
  padding: 5px 10px;
  font-size: 12px;
  cursor: pointer;
}
.canvas-toolbar button:hover {
  border-color: var(--accent);
}
.spacer {
  width: 8px;
}
</style>
