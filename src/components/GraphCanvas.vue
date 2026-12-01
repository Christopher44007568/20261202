<script setup>
import { ref, computed, watch, onMounted, onBeforeUnmount } from 'vue'
import { store, statuses, actions, critical } from '../store/graphStore.js'
import GraphNode from './GraphNode.vue'

const svgEl = ref(null)
const size = ref({ w: 800, h: 600 })
const vp = store.viewport
const cursor = ref({ x: 0, y: 0 })

let ro = null
onMounted(() => {
  ro = new ResizeObserver(([entry]) => {
    size.value = { w: entry.contentRect.width, h: entry.contentRect.height }
  })
  ro.observe(svgEl.value)
})
onBeforeUnmount(() => ro?.disconnect())

function screenToWorld(sx, sy) {
  return { x: (sx - vp.x) / vp.k, y: (sy - vp.y) / vp.k }
}

// 视口裁剪：只渲染可见区域内的节点，500 节点下保持流畅。
const MARGIN = 120
const viewRect = computed(() => ({
  x: -vp.x / vp.k - MARGIN,
  y: -vp.y / vp.k - MARGIN,
  w: size.value.w / vp.k + MARGIN * 2,
  h: size.value.h / vp.k + MARGIN * 2
}))

function inView(n) {
  const r = viewRect.value
  return n.x + 148 > r.x && n.x < r.x + r.w && n.y + 46 > r.y && n.y < r.y + r.h
}

const visibleNodes = computed(() => store.nodes.filter(inView))
const visibleIds = computed(() => new Set(visibleNodes.value.map((n) => n.id)))
const nodeById = computed(() => new Map(store.nodes.map((n) => [n.id, n])))
const visibleEdges = computed(() =>
  store.edges.filter((e) => visibleIds.value.has(e.from) || visibleIds.value.has(e.to))
)

const criticalSet = computed(() => new Set(critical.value.path))

function matchesFilter(n) {
  const f = store.filters
  if (!f.types.includes(n.type)) return false
  if (f.text && !n.label.toLowerCase().includes(f.text.toLowerCase())) return false
  if (f.status && statuses.value.get(n.id) !== f.status) return false
  return true
}

function edgePath(e) {
  const a = nodeById.value.get(e.from)
  const b = nodeById.value.get(e.to)
  if (!a || !b) return ''
  const x1 = a.x + 148
  const y1 = a.y + 23
  const x2 = b.x
  const y2 = b.y + 23
  const mx = Math.max(40, Math.abs(x2 - x1) / 2)
  return `M ${x1} ${y1} C ${x1 + mx} ${y1}, ${x2 - mx} ${y2}, ${x2} ${y2}`
}

// ---- 平移 / 缩放 ----
let pan = null
function onBgPointerDown(e) {
  if (e.button !== 0) return
  store.selectedId = null
  store.selectedEdgeId = null
  pan = { x: e.clientX, y: e.clientY, vx: vp.x, vy: vp.y }
}

function onWheel(e) {
  const rect = svgEl.value.getBoundingClientRect()
  const sx = e.clientX - rect.left
  const sy = e.clientY - rect.top
  const factor = e.deltaY < 0 ? 1.12 : 1 / 1.12
  const k = Math.min(2.5, Math.max(0.15, vp.k * factor))
  vp.x = sx - ((sx - vp.x) / vp.k) * k
  vp.y = sy - ((sy - vp.y) / vp.k) * k
  vp.k = k
}

// ---- 节点拖拽 ----
let drag = null
function onDragStart({ id, x, y }) {
  const node = store.nodes.find((n) => n.id === id)
  if (!node) return
  drag = { id, sx: x, sy: y, orig: { x: node.x, y: node.y }, moved: false }
}

function onSvgPointerMove(e) {
  const rect = svgEl.value.getBoundingClientRect()
  cursor.value = screenToWorld(e.clientX - rect.left, e.clientY - rect.top)
  if (pan) {
    vp.x = pan.vx + (e.clientX - pan.x)
    vp.y = pan.vy + (e.clientY - pan.y)
  }
  if (drag) {
    const node = store.nodes.find((n) => n.id === drag.id)
    if (!node) return
    node.x = Math.round(drag.orig.x + (e.clientX - drag.sx) / vp.k)
    node.y = Math.round(drag.orig.y + (e.clientY - drag.sy) / vp.k)
    drag.moved = true
  }
}

function onSvgPointerUp() {
  if (drag && drag.moved) {
    const node = store.nodes.find((n) => n.id === drag.id)
    if (node) actions.commitMove(drag.id, drag.orig, { x: node.x, y: node.y })
  }
  drag = null
  pan = null
}

// ---- 连线 ----
function onConnect(id) {
  if (!store.connectFrom) {
    store.connectFrom = id
  } else {
    if (store.connectFrom !== id) actions.addEdge(store.connectFrom, id)
    store.connectFrom = null
  }
}

const previewPath = computed(() => {
  if (!store.connectFrom) return ''
  const a = nodeById.value.get(store.connectFrom)
  if (!a) return ''
  return `M ${a.x + 148} ${a.y + 23} L ${cursor.value.x} ${cursor.value.y}`
})

// 键盘导航选中节点时自动滚动到可见区域。
watch(
  () => store.focusRequest,
  (req) => {
    if (!req) return
    vp.x = size.value.w / 2 - req.x * vp.k
    vp.y = size.value.h / 2 - req.y * vp.k
  }
)

function selectNode(id) {
  store.selectedId = id
  store.selectedEdgeId = null
}
function selectEdge(id) {
  store.selectedEdgeId = id
  store.selectedId = null
}
</script>

<template>
  <div class="canvas-wrap">
    <svg
      ref="svgEl"
      class="canvas"
      @pointerdown="onBgPointerDown"
      @pointermove="onSvgPointerMove"
      @pointerup="onSvgPointerUp"
      @wheel.prevent="onWheel"
    >
      <g :transform="`translate(${vp.x}, ${vp.y}) scale(${vp.k})`">
        <path
          v-for="e in visibleEdges"
          :key="e.id"
          :d="edgePath(e)"
          class="edge"
          :class="{ 'edge-selected': store.selectedEdgeId === e.id, 'edge-critical': criticalSet.has(e.from) && criticalSet.has(e.to) }"
          @pointerdown.stop="selectEdge(e.id)"
        />
        <path v-if="previewPath" :d="previewPath" class="edge-preview" />
        <GraphNode
          v-for="n in visibleNodes"
          :key="n.id"
          :node="n"
          :status="statuses.get(n.id)"
          :selected="store.selectedId === n.id"
          :connect-source="store.connectFrom === n.id"
          :dimmed="!matchesFilter(n)"
          :on-critical-path="criticalSet.has(n.id)"
          @select="selectNode"
          @drag-start="onDragStart"
          @connect="onConnect"
        />
      </g>
    </svg>
    <div class="hud">
      节点 {{ store.nodes.length }} · 可见 {{ visibleNodes.length }} · 缩放 {{ Math.round(vp.k * 100) }}%
      <span v-if="store.connectFrom" class="hud-connect">连线模式：点击目标节点端口完成，Esc 取消</span>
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
  background:
    radial-gradient(circle, #232a3d 1px, transparent 1px) 0 0 / 24px 24px,
    #161a26;
  touch-action: none;
}
.edge {
  fill: none;
  stroke: #4a5570;
  stroke-width: 1.6;
  cursor: pointer;
}
.edge:hover {
  stroke: #8fa3cc;
}
.edge-selected {
  stroke: #ffd54a;
  stroke-width: 2.5;
}
.edge-critical {
  stroke: #ffd54a;
  stroke-dasharray: 6 4;
}
.edge-preview {
  fill: none;
  stroke: #ffd54a;
  stroke-width: 1.5;
  stroke-dasharray: 4 4;
  pointer-events: none;
}
.hud {
  position: absolute;
  left: 12px;
  bottom: 10px;
  color: #8b95ad;
  font-size: 12px;
  background: rgba(22, 26, 38, 0.8);
  padding: 4px 10px;
  border-radius: 6px;
  pointer-events: none;
}
.hud-connect {
  color: #ffd54a;
  margin-left: 8px;
}
</style>
