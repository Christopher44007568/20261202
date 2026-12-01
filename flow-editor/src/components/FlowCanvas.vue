<script setup lang="ts">
import { computed, ref } from 'vue'
import { useFlowStore } from '../store/useFlowStore'
import type { FlowNode } from '../model/types'
import type { Point } from './geometry'
import { edgeGeometry, nodeCenter, parallelIndexMap } from './geometry'
import FlowNodeShape from './FlowNodeShape.vue'

const store = useFlowStore()
const svgElement = ref<SVGSVGElement | null>(null)
const dragNodeId = ref<string | null>(null)
const connectingFrom = ref<string | null>(null)
const pointerPosition = ref<Point>({ x: 0, y: 0 })

const nodeMap = computed(() => new Map(store.state.nodes.map((node) => [node.id, node])))
const parallelIndexes = computed(() => parallelIndexMap(store.state.edges))

const nodeDiagnosticMap = computed(() => {
  const result = new Map<string, 'warning' | 'error'>()
  for (const diagnostic of store.diagnostics.value) {
    if (!diagnostic.nodeId) continue
    const current = result.get(diagnostic.nodeId)
    if (diagnostic.level === 'error' || current !== 'error') {
      result.set(diagnostic.nodeId, diagnostic.level === 'error' ? 'error' : 'warning')
    }
  }
  return result
})

const highlightedNodeIds = computed(() => new Set(store.runResult.value?.visitedNodeIds ?? []))
const highlightedEdgeIds = computed(() => new Set(store.runResult.value?.visitedEdgeIds ?? []))
const edgeDiagnosticMap = computed(() => {
  const result = new Map<string, 'warning' | 'error'>()
  for (const diagnostic of store.diagnostics.value) {
    for (const edgeId of diagnostic.edgeIds) {
      const current = result.get(edgeId)
      if (diagnostic.level === 'error' || current !== 'error') {
        result.set(edgeId, diagnostic.level === 'error' ? 'error' : 'warning')
      }
    }
  }
  return result
})

const renderedEdges = computed(() =>
  store.state.edges
    .map((edge) => {
      const source = nodeMap.value.get(edge.source)
      const target = nodeMap.value.get(edge.target)
      if (!source || !target) return null
      return {
        edge,
        source,
        target,
        geometry: edgeGeometry(source, target, parallelIndexes.value.get(edge.id) ?? 0)
      }
    })
    .filter((item): item is NonNullable<typeof item> => item !== null)
)

const temporaryPath = computed(() => {
  if (!connectingFrom.value) return null
  const source = nodeMap.value.get(connectingFrom.value)
  if (!source) return null
  const start = nodeCenter(source)
  const end = pointerPosition.value
  return `M ${start.x} ${start.y} L ${end.x} ${end.y}`
})

function toSvgPoint(event: PointerEvent): Point {
  const svg = svgElement.value
  if (!svg) return { x: event.clientX, y: event.clientY }
  const rect = svg.getBoundingClientRect()
  return {
    x: event.clientX - rect.left,
    y: event.clientY - rect.top
  }
}

function startNodeDrag(id: string, event: PointerEvent): void {
  dragNodeId.value = id
  pointerPosition.value = toSvgPoint(event)
  window.addEventListener('pointermove', moveNode)
  window.addEventListener('pointerup', stopNodeDrag, { once: true })
}

function moveNode(event: PointerEvent): void {
  if (!dragNodeId.value) return
  const point = toSvgPoint(event)
  const node = nodeMap.value.get(dragNodeId.value)
  if (node) {
    store.updateNode(node.id, {
      x: Math.max(60, point.x),
      y: Math.max(60, point.y)
    })
  }
}

function stopNodeDrag(): void {
  dragNodeId.value = null
  window.removeEventListener('pointermove', moveNode)
}

function startConnect(id: string, event: PointerEvent): void {
  connectingFrom.value = id
  pointerPosition.value = toSvgPoint(event)
  window.addEventListener('pointermove', updateConnector)
  window.addEventListener('pointerup', finishConnect, { once: true })
}

function updateConnector(event: PointerEvent): void {
  pointerPosition.value = toSvgPoint(event)
}

function finishConnect(event: PointerEvent): void {
  window.removeEventListener('pointermove', updateConnector)
  const targetId = findNodeAtPoint(event)
  if (connectingFrom.value && targetId && connectingFrom.value !== targetId) {
    store.addEdge(connectingFrom.value, targetId)
  }
  connectingFrom.value = null
}

function findNodeAtPoint(event: PointerEvent): string | null {
  const path = event.composedPath() as Element[]
  const group = path.find((element) => element.classList?.contains('flow-node'))
  const id = group?.getAttribute('data-node-id')
  return id && nodeMap.value.has(id) ? id : null
}

function edgeColor(edgeId: string): string {
  if (highlightedEdgeIds.value.has(edgeId)) return '#16a34a'
  if (edgeDiagnosticMap.value.get(edgeId) === 'error') return '#dc2626'
  if (edgeDiagnosticMap.value.get(edgeId) === 'warning') return '#d97706'
  if (store.selectedEdgeId.value === edgeId) return '#2563eb'
  return '#64748b'
}

function edgeWidth(edgeId: string): number {
  if (highlightedEdgeIds.value.has(edgeId)) return 3.5
  if (store.selectedEdgeId.value === edgeId) return 3
  return 2
}

function nodeAt(point: Point): FlowNode | undefined {
  return store.state.nodes.find((node) => {
    const dx = node.x - point.x
    const dy = node.y - point.y
    return Math.hypot(dx, dy) <= 54
  })
}

function handleCanvasClick(event: MouseEvent): void {
  const point = toSvgPoint(event as unknown as PointerEvent)
  if (!nodeAt(point)) {
    store.clearSelection()
  }
}

function labelWidth(condition: string): number {
  const text = condition.trim() || 'else / 无条件'
  return Math.max(64, text.length * 8.5 + 18)
}
</script>

<template>
  <div class="canvas-shell">
    <svg
      ref="svgElement"
      class="flow-svg"
      viewBox="0 0 1240 640"
      @click="handleCanvasClick"
    >
      <defs>
        <pattern id="grid" width="24" height="24" patternUnits="userSpaceOnUse">
          <path d="M 24 0 L 0 0 0 24" fill="none" stroke="#e2e8f0" stroke-width="1" />
        </pattern>
        <marker
          v-for="color in ['#64748b', '#2563eb', '#16a34a', '#dc2626', '#d97706']"
          :id="`arrow-${color.slice(1)}`"
          :key="color"
          markerWidth="10"
          markerHeight="10"
          refX="8"
          refY="3"
          orient="auto"
          markerUnits="strokeWidth"
        >
          <path d="M0,0 L0,6 L9,3 z" :fill="color" />
        </marker>
      </defs>
      <rect width="1240" height="640" fill="url(#grid)" />

      <g v-for="item in renderedEdges" :key="item.edge.id">
        <path
          class="edge-hitbox"
          :d="item.geometry.path"
          @click.stop="store.selectEdge(item.edge.id)"
        />
        <path
          class="edge-line"
          :d="item.geometry.path"
          :stroke="edgeColor(item.edge.id)"
          :stroke-width="edgeWidth(item.edge.id)"
          :marker-end="`url(#arrow-${edgeColor(item.edge.id).slice(1)})`"
          @click.stop="store.selectEdge(item.edge.id)"
        />
        <g
          class="edge-label"
          :class="{ active: store.selectedEdgeId.value === item.edge.id }"
          @click.stop="store.selectEdge(item.edge.id)"
        >
          <rect
            :x="item.geometry.labelPosition.x - labelWidth(item.edge.condition) / 2"
            :y="item.geometry.labelPosition.y - 13"
            :width="labelWidth(item.edge.condition)"
            height="26"
            rx="6"
          />
          <text :x="item.geometry.labelPosition.x" :y="item.geometry.labelPosition.y + 4" text-anchor="middle">
            {{ item.edge.condition.trim() || 'else / 无条件' }}
          </text>
        </g>
      </g>

      <path v-if="temporaryPath" class="temporary-edge" :d="temporaryPath" />

      <FlowNodeShape
        v-for="node in store.state.nodes"
        :key="node.id"
        :node="node"
        :selected="store.selectedNodeId.value === node.id"
        :highlighted="highlightedNodeIds.has(node.id)"
        :diagnostic="nodeDiagnosticMap.get(node.id) ?? 'none'"
        @select="store.selectNode"
        @start-drag="startNodeDrag"
        @start-connect="startConnect"
      />
    </svg>
  </div>
</template>

<style scoped>
.canvas-shell {
  min-width: 0;
  height: 100%;
  background: #f8fafc;
  border: 1px solid #cbd5e1;
  border-radius: 12px;
  overflow: hidden;
}
.flow-svg {
  width: 100%;
  height: 100%;
  min-height: 520px;
  display: block;
}
.edge-line {
  fill: none;
  cursor: pointer;
  transition: stroke 0.15s ease, stroke-width 0.15s ease;
}
.edge-hitbox {
  fill: none;
  stroke: transparent;
  stroke-width: 18;
  cursor: pointer;
}
.edge-label rect {
  fill: #ffffff;
  stroke: #cbd5e1;
  stroke-width: 1;
}
.edge-label text {
  font-size: 12px;
  fill: #334155;
  pointer-events: none;
  font-weight: 600;
}
.edge-label.active rect {
  stroke: #2563eb;
  fill: #eff6ff;
}
.temporary-edge {
  fill: none;
  stroke: #2563eb;
  stroke-width: 2;
  stroke-dasharray: 6 5;
  pointer-events: none;
}
</style>
