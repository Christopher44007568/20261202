<script setup>
import { computed, ref } from 'vue'
import { getEdgePath, getNodeType, getRelationType, isNodeAffectedByView } from '../lib/argumentGraph'
import { SCENE_SIZE } from '../data/seed'
import IconGlyph from './IconGlyph.vue'

const props = defineProps({
  nodes: { type: Array, required: true },
  relations: { type: Array, required: true },
  analysis: { type: Object, required: true },
  filters: { type: Object, required: true },
  selectedNodeId: { type: String, default: '' },
  selectedRelationId: { type: String, default: '' },
  batchMode: { type: Boolean, default: false },
  batchStage: { type: String, default: 'sources' },
  batchSourceIds: { type: Array, default: () => [] },
  batchTargetId: { type: String, default: '' },
  batchKind: { type: String, default: 'support' },
})

const emit = defineEmits([
  'select-node',
  'select-relation',
  'clear-selection',
  'move-node',
  'drag-start',
  'batch-node-click',
])

const svgRef = ref(null)
const zoom = ref(1)
const translate = ref({ x: 0, y: 0 })
const drag = ref(null)
const pan = ref(null)

const nodeMap = computed(() => new Map(props.nodes.map((node) => [node.id, node])))
const batchSources = computed(() => new Set(props.batchSourceIds))

const visibleRelations = computed(() => {
  const relations = props.relations.filter(
    (relation) =>
      props.filters.relation === 'all' || relation.kind === props.filters.relation,
  )
  return relations
    .map((relation) => {
      const from = nodeMap.value.get(relation.from)
      const to = nodeMap.value.get(relation.to)
      if (!from || !to) return null
      return {
        ...relation,
        fromNode: from,
        toNode: to,
        path: getEdgePath(from, to),
        meta: getRelationType(relation.kind),
      }
    })
    .filter(Boolean)
})

const focusedEdgeIds = computed(() => {
  if (props.filters.view === 'rebutted') {
    return new Set(props.analysis.rebuttedChains.flatMap((chain) => chain.edgeIds))
  }
  if (props.filters.view === 'unsupported') {
    return new Set(
      visibleRelations.value
        .filter((relation) => {
          const target = relation.toNode
          return (
            props.analysis.unsupportedClaims.some((node) => node.id === target.id) ||
            props.analysis.rebuttedEvidence.some((node) => node.id === target.id)
          )
        })
        .map((relation) => relation.id),
    )
  }
  return new Set(visibleRelations.value.map((relation) => relation.id))
})

function nodeIsDimmed(node) {
  return props.filters.view !== 'all' && !isNodeAffectedByView(node.id, props.analysis, props.filters.view)
}

function relationIsDimmed(relation) {
  return props.filters.view !== 'all' && !focusedEdgeIds.value.has(relation.id)
}

function relationLabel(relation) {
  const symbol = relation.kind === 'support' ? '+' : '−'
  return `${symbol} ${relation.meta.label}${relation.note ? ` · ${relation.note}` : ''}`
}

function labelWidth(relation) {
  return Math.min(150, Math.max(72, relationLabel(relation).length * 11 + 20))
}

function wrapText(text, maxUnits, maxLines) {
  const source = Array.from(text || '')
  const tokens = (text || '').match(/[\u0000-\u00ff]+|./g) || []
  const tokenUnits = (token) =>
    Array.from(token).reduce(
      (total, char) => total + (/[\u0000-\u00ff]/.test(char) ? 0.58 : 1),
      0,
    )

  if (maxLines === 2 && tokens.length > 1) {
    const totalUnits = tokens.reduce((total, token) => total + tokenUnits(token), 0)
    if (totalUnits > maxUnits) {
      let bestSplit = -1
      let bestScore = Number.POSITIVE_INFINITY
      const minimumSecondLine = Math.min(4, totalUnits * 0.35)
      for (let index = 1; index < tokens.length; index += 1) {
        const firstUnits = tokens
          .slice(0, index)
          .reduce((total, token) => total + tokenUnits(token), 0)
        const secondUnits = totalUnits - firstUnits
        if (
          firstUnits <= maxUnits &&
          secondUnits <= maxUnits &&
          secondUnits >= minimumSecondLine
        ) {
          const score = maxUnits - firstUnits
          if (score < bestScore) {
            bestScore = score
            bestSplit = index
          }
        }
      }
      if (bestSplit < 0) {
        for (let index = 1; index < tokens.length; index += 1) {
          const firstUnits = tokens
            .slice(0, index)
            .reduce((total, token) => total + tokenUnits(token), 0)
          const secondUnits = totalUnits - firstUnits
          if (firstUnits <= maxUnits && secondUnits <= maxUnits) {
            const score = Math.abs(firstUnits - secondUnits)
            if (score < bestScore) {
              bestScore = score
              bestSplit = index
            }
          }
        }
      }
      if (bestSplit > 0) {
        return [
          tokens.slice(0, bestSplit).join(''),
          tokens.slice(bestSplit).join(''),
        ]
      }
    }
  }

  const lines = []
  let current = ''
  let units = 0
  for (const char of source) {
    const charUnits = /[\u0000-\u00ff]/.test(char) ? 0.58 : 1
    if (units + charUnits > maxUnits && current) {
      lines.push(current)
      current = ''
      units = 0
      if (lines.length === maxLines) break
    }
    current += char
    units += charUnits
  }
  if (current && lines.length < maxLines) lines.push(current)
  if (lines.length === maxLines && source.join('').length > lines.join('').length) {
    lines[maxLines - 1] = `${lines[maxLines - 1].slice(0, -1)}…`
  }
  return lines
}

function titleLines(node) {
  return wrapText(node.title, Math.floor((node.width - 40) / 17), 2)
}

function bodyLine(node) {
  return wrapText(node.body, Math.floor((node.width - 38) / 12.2), 1)[0] || ''
}

function volumeClass(node) {
  return {
    'is-selected': props.selectedNodeId === node.id,
    'is-dimmed': nodeIsDimmed(node),
    'is-batch-source': batchSources.value.has(node.id),
    'is-batch-target': props.batchTargetId === node.id,
    'is-unsupported': props.analysis.assessments[node.id]?.status === 'unsupported',
    'is-challenged': props.analysis.assessments[node.id]?.status === 'challenged',
  }
}

function svgPoint(event) {
  const svg = svgRef.value
  const point = svg.createSVGPoint()
  point.x = event.clientX
  point.y = event.clientY
  const local = point.matrixTransform(svg.getScreenCTM().inverse())
  return {
    x: (local.x - translate.value.x) / zoom.value,
    y: (local.y - translate.value.y) / zoom.value,
  }
}

function onNodePointerDown(event, node) {
  if (event.button !== 0) return
  event.stopPropagation()
  if (props.batchMode) {
    emit('batch-node-click', node)
    return
  }

  emit('select-node', node)
  const start = svgPoint(event)
  drag.value = {
    nodeId: node.id,
    startPointer: { x: event.clientX, y: event.clientY },
    offsetX: start.x - node.x,
    offsetY: start.y - node.y,
    started: false,
  }
  window.addEventListener('pointermove', onNodePointerMove)
  window.addEventListener('pointerup', stopNodeDrag, { once: true })
}

function onNodePointerMove(event) {
  if (!drag.value) return
  const dx = event.clientX - drag.value.startPointer.x
  const dy = event.clientY - drag.value.startPointer.y
  if (!drag.value.started && Math.hypot(dx, dy) < 3) return
  if (!drag.value.started) {
    drag.value.started = true
    emit('drag-start')
  }
  const point = svgPoint(event)
  emit('move-node', {
    id: drag.value.nodeId,
    x: Math.max(12, Math.min(SCENE_SIZE.width - 200, point.x - drag.value.offsetX)),
    y: Math.max(12, Math.min(SCENE_SIZE.height - 80, point.y - drag.value.offsetY)),
  })
}

function stopNodeDrag() {
  drag.value = null
  window.removeEventListener('pointermove', onNodePointerMove)
}

function onCanvasPointerDown(event) {
  if (event.target.closest?.('.graph-node, .relation-hit, .canvas-ui')) return
  if (event.button !== 0) return
  pan.value = {
    x: event.clientX,
    y: event.clientY,
    tx: translate.value.x,
    ty: translate.value.y,
    moved: false,
  }
  window.addEventListener('pointermove', onCanvasPointerMove)
  window.addEventListener('pointerup', stopCanvasPan, { once: true })
}

function onCanvasPointerMove(event) {
  if (!pan.value) return
  const dx = event.clientX - pan.value.x
  const dy = event.clientY - pan.value.y
  if (!pan.value.moved && Math.hypot(dx, dy) < 3) return
  pan.value.moved = true
  translate.value = { x: pan.value.tx + dx, y: pan.value.ty + dy }
}

function stopCanvasPan() {
  if (pan.value && !pan.value.moved) emit('clear-selection')
  pan.value = null
  window.removeEventListener('pointermove', onCanvasPointerMove)
}

function setZoom(next, anchor = { x: 640, y: 360 }) {
  const clamped = Math.max(0.7, Math.min(1.45, next))
  const ratio = clamped / zoom.value
  translate.value = {
    x: anchor.x - (anchor.x - translate.value.x) * ratio,
    y: anchor.y - (anchor.y - translate.value.y) * ratio,
  }
  zoom.value = clamped
}

function zoomIn() {
  setZoom(zoom.value + 0.1)
}

function zoomOut() {
  setZoom(zoom.value - 0.1)
}

function resetZoom() {
  zoom.value = 1
  translate.value = { x: 0, y: 0 }
}

defineExpose({ zoomIn, zoomOut, resetZoom })
</script>

<template>
  <div class="canvas-stage">
    <svg
      ref="svgRef"
      class="argument-canvas"
      :viewBox="`0 0 ${SCENE_SIZE.width} ${SCENE_SIZE.height}`"
      role="application"
      aria-label="论证关系画布"
      @pointerdown="onCanvasPointerDown"
    >
      <defs>
        <pattern id="dot-grid" width="22" height="22" patternUnits="userSpaceOnUse">
          <circle cx="1.2" cy="1.2" r="1.1" fill="#cfc9bb" opacity=".52" />
        </pattern>
        <pattern id="fine-grid" width="110" height="110" patternUnits="userSpaceOnUse">
          <path d="M110 0H0V110" fill="none" stroke="#e7e2d7" stroke-width="1" />
        </pattern>
        <filter id="node-shadow" x="-30%" y="-30%" width="160%" height="170%">
          <feDropShadow dx="0" dy="5" stdDeviation="8" flood-color="#25332f" flood-opacity=".10" />
        </filter>
        <filter id="label-shadow" x="-30%" y="-40%" width="160%" height="190%">
          <feDropShadow dx="0" dy="2" stdDeviation="2.5" flood-color="#25332f" flood-opacity=".09" />
        </filter>
        <marker
          id="arrow-support"
          viewBox="0 0 10 10"
          refX="8.5"
          refY="5"
          markerWidth="7"
          markerHeight="7"
          orient="auto-start-reverse"
        >
          <path d="M 0 1 L 9 5 L 0 9 z" fill="#2d806c" />
        </marker>
        <marker
          id="arrow-weaken"
          viewBox="0 0 10 10"
          refX="8.5"
          refY="5"
          markerWidth="7"
          markerHeight="7"
          orient="auto-start-reverse"
        >
          <path d="M 0 1 L 9 5 L 0 9 z" fill="#bb5749" />
        </marker>
        <marker
          id="arrow-muted"
          viewBox="0 0 10 10"
          refX="8.5"
          refY="5"
          markerWidth="7"
          markerHeight="7"
          orient="auto-start-reverse"
        >
          <path d="M 0 1 L 9 5 L 0 9 z" fill="#c8c2b7" />
        </marker>
      </defs>

      <rect :width="SCENE_SIZE.width" :height="SCENE_SIZE.height" fill="#f7f4ed" />
      <rect :width="SCENE_SIZE.width" :height="SCENE_SIZE.height" fill="url(#fine-grid)" />
      <rect :width="SCENE_SIZE.width" :height="SCENE_SIZE.height" fill="url(#dot-grid)" />
      <text x="36" y="42" class="canvas-kicker">ARGUMENT CANVAS / 01</text>
      <line x1="36" y1="54" x2="132" y2="54" class="canvas-rule" />

      <g :transform="`translate(${translate.x} ${translate.y}) scale(${zoom})`">
        <g class="relation-layer">
          <g
            v-for="relation in visibleRelations"
            :key="relation.id"
            class="relation-group"
            :class="{
              'is-selected': selectedRelationId === relation.id,
              'is-dimmed': relationIsDimmed(relation),
              'is-weaken': relation.kind === 'weaken',
              'is-batch-preview':
                batchMode &&
                batchStage === 'target' &&
                batchSourceIds.includes(relation.from) &&
                relation.to === batchTargetId,
            }"
            @pointerdown.stop
            @click.stop="emit('select-relation', relation)"
          >
            <path
              class="relation-hit"
              :d="relation.path.d"
              fill="none"
              stroke="transparent"
              stroke-width="18"
            />
            <path
              class="relation-line"
              :class="`is-${relation.kind}`"
              :d="relation.path.d"
              fill="none"
              :marker-end="`url(#arrow-${relation.kind})`"
            />
            <g
              class="relation-label"
              :transform="`translate(${relation.path.labelX - labelWidth(relation) / 2} ${relation.path.labelY - 12})`"
            >
              <rect
                :width="labelWidth(relation)"
                height="24"
                rx="12"
                :class="`label-${relation.kind}`"
                filter="url(#label-shadow)"
              />
              <text x="10" y="15.5" :class="`label-text-${relation.kind}`">
                {{ relationLabel(relation) }}
              </text>
            </g>
          </g>
        </g>

        <g class="node-layer">
          <g
            v-for="node in nodes"
            :key="node.id"
            class="graph-node"
            :class="volumeClass(node)"
            :transform="`translate(${node.x} ${node.y})`"
            role="button"
            tabindex="0"
            :aria-label="`${getNodeType(node.type).label}：${node.title}`"
            @pointerdown="onNodePointerDown($event, node)"
            @keydown.enter.prevent="batchMode ? emit('batch-node-click', node) : emit('select-node', node)"
            @keydown.space.prevent="batchMode ? emit('batch-node-click', node) : emit('select-node', node)"
          >
            <rect
              class="node-shadow"
              :width="node.width"
              :height="node.height"
              rx="13"
              fill="#1e2d29"
              opacity=".08"
              transform="translate(0 5)"
              filter="url(#node-shadow)"
            />
            <rect
              class="node-card"
              :width="node.width"
              :height="node.height"
              rx="12"
              :fill="getNodeType(node.type).soft"
            />
            <rect
              class="node-accent"
              width="4"
              :height="node.height - 24"
              x="0"
              y="12"
              rx="2"
              :fill="getNodeType(node.type).color"
            />
            <rect
              v-if="node.type === 'qualifier'"
              class="node-inner-outline"
              x="10"
              y="10"
              :width="node.width - 20"
              :height="node.height - 20"
              rx="8"
              fill="none"
              :stroke="getNodeType(node.type).color"
              stroke-dasharray="4 4"
              opacity=".34"
            />

            <g :transform="`translate(18 15)`">
              <rect
                width="53"
                height="21"
                rx="6"
                :fill="getNodeType(node.type).color"
              />
              <text x="26.5" y="14.4" text-anchor="middle" class="node-type-text">
                {{ getNodeType(node.type).short }} · {{ getNodeType(node.type).label }}
              </text>
            </g>

            <g :transform="`translate(${node.width - 12} 15)`">
              <g :transform="`translate(-${analysis.assessments[node.id]?.label.length * 11 + 12} 0)`">
                <circle
                  cx="4"
                  cy="10.5"
                  r="3"
                  :fill="
                    analysis.assessments[node.id]?.tone === 'positive'
                      ? '#2d806c'
                      : analysis.assessments[node.id]?.tone === 'danger'
                        ? '#bb5749'
                        : analysis.assessments[node.id]?.tone === 'warning'
                          ? '#b6852d'
                          : '#8a918d'
                  "
                />
                <text
                  x="11"
                  y="14"
                  :class="`node-status text-${analysis.assessments[node.id]?.tone}`"
                >
                  {{ analysis.assessments[node.id]?.label }}
                </text>
              </g>
            </g>

            <text
              v-for="(line, index) in titleLines(node)"
              :key="index"
              x="18"
              :y="56 + index * 17"
              class="node-title"
            >
              {{ line }}
            </text>
            <line
              x1="18"
              :y1="node.height - 32"
              :x2="node.width - 18"
              :y2="node.height - 32"
              class="node-divider"
            />
            <text x="18" :y="node.height - 12" class="node-body">
              {{ bodyLine(node) }}
            </text>

            <g v-if="batchSources.has(node.id)" class="batch-source-mark" :transform="`translate(${node.width - 2} -2)`">
              <circle r="13" fill="#215f54" stroke="#fff" stroke-width="2.5" />
              <text y="4.2" text-anchor="middle" class="batch-mark-text">✓</text>
            </g>
            <g
              v-if="batchMode && batchStage === 'target' && !batchSources.has(node.id)"
              class="target-prompt"
              :transform="`translate(${node.width / 2} -12)`"
            >
              <circle r="12" fill="#fff" stroke="#24594f" stroke-width="1.5" />
              <path d="M0 -5v10M-5 0h10" stroke="#24594f" stroke-width="1.7" />
            </g>
          </g>
        </g>
      </g>
    </svg>

    <div class="canvas-ui zoom-controls" aria-label="画布缩放">
      <button type="button" aria-label="缩小" title="缩小" @click="zoomOut">
        <IconGlyph name="zoom-out" :size="16" />
      </button>
      <span>{{ Math.round(zoom * 100) }}%</span>
      <button type="button" aria-label="放大" title="放大" @click="zoomIn">
        <IconGlyph name="zoom-in" :size="16" />
      </button>
      <button type="button" aria-label="适应画布" title="适应画布" @click="resetZoom">
        <IconGlyph name="fit" :size="15" />
      </button>
    </div>

    <div class="canvas-ui canvas-hint">
      <span class="hint-dot"></span>
      拖拽节点调整布局 · 空白处拖动画布
    </div>
  </div>
</template>
