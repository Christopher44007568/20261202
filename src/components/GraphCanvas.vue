<script setup>
import { computed, ref } from 'vue'
import { EDGE_LABELS } from '../engine/model.js'
import { layerOf } from '../engine/analysis.js'

const props = defineProps({
  graph: { type: Object, required: true },
  report: { type: Object, required: true },
  selectedNodeId: String,
  selectedEdgeId: String,
  currentId: String,
  openLayers: { type: Set, required: true },
  replayStep: Object
})

const emit = defineEmits(['select-node', 'select-edge', 'move-node'])

const zoom = ref(1)
const pan = ref({ x: 0, y: 0 })
const dragState = ref(null)

const flaggedNodes = computed(() => new Set(props.report.flaggedNodeIds))
const flaggedEdges = computed(() => new Set(props.report.flaggedEdgeIds))

const focusId = computed(() => props.replayStep?.toId || props.currentId)
const openLayerList = computed(() => new Set(props.openLayers))

function zoomIn() {
  zoom.value = Math.min(2.2, +(zoom.value + 0.15).toFixed(2))
}
function zoomOut() {
  zoom.value = Math.max(0.4, +(zoom.value - 0.15).toFixed(2))
}
function zoomReset() {
  zoom.value = 1
  pan.value = { x: 0, y: 0 }
}

function startNodeDrag(event, node) {
  event.stopPropagation()
  emit('select-node', node.id)
  dragState.value = {
    nodeId: node.id,
    startX: event.clientX,
    startY: event.clientY,
    originX: node.x,
    originY: node.y
  }
  window.addEventListener('mousemove', onNodeDrag)
  window.addEventListener('mouseup', stopNodeDrag)
}

function onNodeDrag(event) {
  const state = dragState.value
  if (!state) return
  const node = props.graph.nodes.find((item) => item.id === state.nodeId)
  if (!node) return
  const dx = (event.clientX - state.startX) / zoom.value
  const dy = (event.clientY - state.startY) / zoom.value
  emit('move-node', state.nodeId, {
    x: Math.max(0, state.originX + dx),
    y: Math.max(0, state.originY + dy)
  })
}

function stopNodeDrag() {
  dragState.value = null
  window.removeEventListener('mousemove', onNodeDrag)
  window.removeEventListener('mouseup', stopNodeDrag)
}

const panState = ref(null)
function startPan(event) {
  if (event.target.tagName === 'svg' || event.target.classList.contains('pan-layer')) {
    panState.value = { x: event.clientX - pan.value.x, y: event.clientY - pan.value.y }
  }
}
function onPan(event) {
  if (!panState.value) return
  pan.value = { x: event.clientX - panState.value.x, y: event.clientY - panState.value.y }
}
function endPan() {
  panState.value = null
}

function nodeCenter(node) {
  return { x: node.x + node.w / 2, y: node.y + node.h / 2 }
}

function edgeGeometry(edge) {
  const source = props.graph.nodes.find((node) => node.id === edge.source)
  const target = props.graph.nodes.find((node) => node.id === edge.target)
  if (!source || !target) return null
  const from = nodeCenter(source)
  const to = nodeCenter(target)
  const same = edge.source === edge.target

  if (same) {
    const loop = 26
    const points = [
      [source.x + source.w, source.y + source.h * 0.35],
      [source.x + source.w + loop * 1.6, source.y + source.h * 0.35],
      [source.x + source.w + loop * 1.6, source.y + source.h * 0.8],
      [source.x + source.w, source.y + source.h * 0.8]
    ]
    const mid = points[2]
    return {
      path: `M ${points[0][0]} ${points[0][1]} C ${points[1][0]} ${points[1][1]}, ${points[2][0]} ${points[2][1]}, ${points[3][0]} ${points[3][1]}`,
      labelX: mid[0] + 4,
      labelY: mid[1] + 3,
      arrowX: points[3][0],
      arrowY: points[3][1] - 4,
      rotate: -70
    }
  }

  const dx = to.x - from.x
  const dy = to.y - from.y
  const length = Math.hypot(dx, dy) || 1
  const ux = dx / length
  const uy = dy / length
  const start = {
    x: from.x + ux * (source.w / 2),
    y: from.y + uy * (source.h / 2)
  }
  const end = {
    x: to.x - ux * (target.w / 2 + 6),
    y: to.y - uy * (target.h / 2 + 6)
  }
  const bend = edge.type === 'shift' ? -46 : edge.type === 'back' ? 38 : 0
  const nx = -uy
  const ny = ux
  const control = {
    x: (start.x + end.x) / 2 + nx * bend,
    y: (start.y + end.y) / 2 + ny * bend
  }
  const label = {
    x: control.x + nx * (bend ? 10 : 0),
    y: control.y + ny * (bend ? 10 : 0) - 4
  }
  const angle = Math.atan2(uy, ux) * 180 / Math.PI
  return {
    path: `M ${start.x} ${start.y} Q ${control.x} ${control.y} ${end.x} ${end.y}`,
    labelX: label.x,
    labelY: label.y,
    arrowX: end.x,
    arrowY: end.y,
    rotate: angle
  }
}

const edgeViews = computed(() =>
  props.graph.edges
    .map((edge) => ({ edge, geometry: edgeGeometry(edge) }))
    .filter((view) => view.geometry)
)

function isDimmed(node) {
  if (openLayerList.value.size === 0) return false
  const layer = layerOf(node)
  return layer === null || !openLayerList.value.has(layer)
}

function edgeDimmed(edge) {
  const source = props.graph.nodes.find((node) => node.id === edge.source)
  const target = props.graph.nodes.find((node) => node.id === edge.target)
  return (source && isDimmed(source)) || (target && isDimmed(target))
}
</script>

<template>
  <div class="canvas-wrap">
    <div class="legend">
      <div class="row"><span class="swatch" style="background: var(--tab)"></span>Tab</div>
      <div class="row"><span class="swatch" style="background: var(--shift)"></span>Shift+Tab</div>
      <div class="row"><span class="swatch" style="background: var(--enter)"></span>进入</div>
      <div class="row"><span class="swatch" style="background: var(--back)"></span>返回</div>
    </div>
    <div class="zoom-bar">
      <button class="tiny" @click="zoomOut">－</button>
      <button class="tiny" @click="zoomReset">{{ Math.round(zoom * 100) }}%</button>
      <button class="tiny" @click="zoomIn">＋</button>
    </div>
    <svg
      class="graph"
      @mousedown="startPan"
      @mousemove="onPan"
      @mouseup="endPan"
      @mouseleave="endPan"
    >
      <g :transform="`translate(${pan.x} ${pan.y}) scale(${zoom})`">
        <g class="edges-layer">
          <template v-for="view in edgeViews" :key="view.edge.id">
            <path
              class="edge-hit"
              :d="view.geometry.path"
              @click.stop="emit('select-edge', view.edge.id)"
            />
            <path
              class="edge-path"
              :class="[
                view.edge.type,
                {
                  selected: selectedEdgeId === view.edge.id,
                  flagged: flaggedEdges.has(view.edge.id),
                  dimmed: edgeDimmed(view.edge)
                }
              ]"
              :d="view.geometry.path"
              marker-end="`url(#arrow-${view.edge.type})`"
              @click.stop="emit('select-edge', view.edge.id)"
            />
            <g :transform="`translate(${view.geometry.labelX} ${view.geometry.labelY})`">
              <rect
                class="edge-label-bg"
                :x="-16"
                :y="-9"
                width="32"
                height="14"
                rx="4"
              />
              <text class="edge-label-text" text-anchor="middle" dominant-baseline="middle">
                {{ EDGE_LABELS[view.edge.type] }}
              </text>
            </g>
          </template>
        </g>

        <defs>
          <marker id="arrow-tab" markerWidth="9" markerHeight="9" refX="7" refY="4.5" orient="auto">
            <path d="M0,0 L9,4.5 L0,9 Z" fill="var(--tab)" />
          </marker>
          <marker id="arrow-shift" markerWidth="9" markerHeight="9" refX="7" refY="4.5" orient="auto">
            <path d="M0,0 L9,4.5 L0,9 Z" fill="var(--shift)" />
          </marker>
          <marker id="arrow-enter" markerWidth="9" markerHeight="9" refX="7" refY="4.5" orient="auto">
            <path d="M0,0 L9,4.5 L0,9 Z" fill="var(--enter)" />
          </marker>
          <marker id="arrow-back" markerWidth="9" markerHeight="9" refX="7" refY="4.5" orient="auto">
            <path d="M0,0 L9,4.5 L0,9 Z" fill="var(--back)" />
          </marker>
        </defs>

        <g
          v-for="node in graph.nodes"
          :key="node.id"
          :transform="`translate(${node.x} ${node.y})`"
        >
          <rect
            class="node-rect"
            :class="[
              node.type,
              {
                selected: selectedNodeId === node.id,
                flagged: flaggedNodes.has(node.id),
                current: focusId === node.id,
                dimmed: isDimmed(node)
              }
            ]"
            :width="node.w"
            :height="node.h"
            rx="9"
            @mousedown="startNodeDrag($event, node)"
            @click.stop="emit('select-node', node.id)"
          />
          <text class="node-label" :x="10" :y="22">{{ node.label }}</text>
          <text class="node-sub" :x="10" :y="40">
            {{ node.type === 'region' ? '区域' : node.type === 'modal' ? '弹窗' : node.type === 'drawer' ? '抽屉' : '控件' }}
            <template v-if="node.group"> · 层级 {{ node.group }}</template>
          </text>
          <text v-if="graph.entryNodeId === node.id" class="entry-badge" :x="node.w - 44" :y="20">
            入口
          </text>
          <text v-if="flaggedNodes.has(node.id)" class="flag-badge" :x="node.w - 20" :y="node.h - 8">
            !
          </text>
        </g>
      </g>
    </svg>
  </div>
</template>
