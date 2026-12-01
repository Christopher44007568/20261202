<script setup>
import { computed } from 'vue'

const props = defineProps({
  map: { type: Object, required: true },
  closedHallIds: { type: Object, required: true },
  mainPath: { type: Object, default: null },
  altPaths: { type: Array, default: () => [] },
  bottlenecks: { type: Array, default: () => [] },
  breakpoints: { type: Array, default: () => [] },
  startId: { type: String, default: '' },
  endId: { type: String, default: '' }
})
const emit = defineEmits(['toggle-hall'])

const hallById = computed(() => new Map(props.map.halls.map(h => [h.id, h])))
const center = id => {
  const h = hallById.value.get(id)
  return h ? { x: h.x + h.w / 2, y: h.y + h.h / 2 } : { x: 0, y: 0 }
}

const mainArcIds = computed(() => new Set((props.mainPath?.arcs ?? []).map(a => a.id)))
const altArcIds = computed(() => {
  const s = new Set()
  for (const p of props.altPaths) for (const a of p.arcs) s.add(a.id)
  return s
})
const bottleneckArcIds = computed(() => new Set(props.bottlenecks.map(a => a.id)))

function routeClass(r) {
  const ids = [r.id, r.id + ':rev']
  if (ids.some(i => bottleneckArcIds.value.has(i))) return 'edge bottleneck'
  if (ids.some(i => mainArcIds.value.has(i))) return 'edge main'
  if (ids.some(i => altArcIds.value.has(i))) return 'edge alt'
  return 'edge'
}
function isClosed(id) { return props.closedHallIds.has(id) }
function isBreakpoint(id) { return props.breakpoints.includes(id) }

// 起点唯一：只有主路径第一个节点显示“起点”，环形回到起点时也不重复标记
const startNodeId = computed(() => props.mainPath?.nodes?.[0] ?? props.startId)
const endNodeId = computed(() => {
  const nodes = props.mainPath?.nodes
  return nodes && nodes.length ? nodes[nodes.length - 1] : props.endId
})
const isRoundTrip = computed(() => startNodeId.value === endNodeId.value)

const exhibitPos = e => {
  const h = hallById.value.get(e.hallId)
  return h ? { x: h.x + h.w * e.dx, y: h.y + h.h * e.dy } : { x: 0, y: 0 }
}
const breakpointSet = computed(() => new Set(props.breakpoints))
</script>

<template>
  <svg viewBox="0 0 1240 620" class="route-map">
    <defs>
      <marker id="arrow" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="7" markerHeight="7" orient="auto-start-reverse">
        <path d="M 0 0 L 10 5 L 0 10 z" fill="#8a93a6" />
      </marker>
      <marker id="arrow-main" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="7" markerHeight="7" orient="auto-start-reverse">
        <path d="M 0 0 L 10 5 L 0 10 z" fill="#1f9d55" />
      </marker>
      <marker id="arrow-alt" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="7" markerHeight="7" orient="auto-start-reverse">
        <path d="M 0 0 L 10 5 L 0 10 z" fill="#e08a00" />
      </marker>
      <marker id="arrow-bn" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="7" markerHeight="7" orient="auto-start-reverse">
        <path d="M 0 0 L 10 5 L 0 10 z" fill="#d63031" />
      </marker>
    </defs>

    <g v-for="r in map.routes" :key="r.id">
      <line
        :x1="center(r.from).x" :y1="center(r.from).y"
        :x2="center(r.to).x" :y2="center(r.to).y"
        :class="routeClass(r)"
        :marker-end="routeClass(r) === 'edge main' ? 'url(#arrow-main)' : routeClass(r) === 'edge alt' ? 'url(#arrow-alt)' : routeClass(r) === 'edge bottleneck' ? 'url(#arrow-bn)' : 'url(#arrow)'"
        :marker-start="r.bidirectional ? (routeClass(r) === 'edge main' ? 'url(#arrow-main)' : routeClass(r) === 'edge alt' ? 'url(#arrow-alt)' : routeClass(r) === 'edge bottleneck' ? 'url(#arrow-bn)' : 'url(#arrow)') : null"
      />
      <text
        :x="(center(r.from).x + center(r.to).x) / 2"
        :y="(center(r.from).y + center(r.to).y) / 2 - 6"
        class="edge-label"
      >{{ r.durationMin }}分 · {{ r.capacity }}人/分</text>
    </g>

    <g v-for="h in map.halls" :key="h.id" class="hall" :class="{ closed: isClosed(h.id), breakpoint: isBreakpoint(h.id) }"
       @click="emit('toggle-hall', h.id)">
      <rect :x="h.x" :y="h.y" :width="h.w" :height="h.h" rx="10" />
      <text :x="h.x + h.w / 2" :y="h.y + 22" class="hall-name">{{ h.name }}</text>
      <text v-if="isClosed(h.id)" :x="h.x + h.w / 2" :y="h.y + h.h - 12" class="hall-tag closed-tag">已关闭</text>
      <text v-else-if="isBreakpoint(h.id)" :x="h.x + h.w / 2" :y="h.y + h.h - 12" class="hall-tag bp-tag">断点</text>
      <g v-if="startNodeId === h.id && !isClosed(h.id)">
        <circle :cx="h.x + 16" :cy="h.y + 16" r="12" class="badge start-badge" />
        <text :x="h.x + 16" :y="h.y + 20" class="badge-text">{{ isRoundTrip ? '起' : '起' }}</text>
      </g>
      <g v-if="endNodeId === h.id && !isRoundTrip && !isClosed(h.id)">
        <circle :cx="h.x + h.w - 16" :cy="h.y + 16" r="12" class="badge end-badge" />
        <text :x="h.x + h.w - 16" :y="h.y + 20" class="badge-text">终</text>
      </g>
    </g>

    <g v-for="e in map.exhibits" :key="e.id" class="exhibit"
       :class="{ dim: isClosed(e.hallId) || breakpointSet.has(e.hallId) }">
      <circle :cx="exhibitPos(e).x" :cy="exhibitPos(e).y" r="7" />
      <text :x="exhibitPos(e).x" :y="exhibitPos(e).y + 20" class="exhibit-name">{{ e.name }}</text>
    </g>
  </svg>
</template>

<style scoped>
.route-map { width: 100%; height: auto; background: #f6f8fb; border-radius: 12px; }
.edge { stroke: #8a93a6; stroke-width: 2; }
.edge.main { stroke: #1f9d55; stroke-width: 4; }
.edge.alt { stroke: #e08a00; stroke-width: 3; stroke-dasharray: 8 5; }
.edge.bottleneck { stroke: #d63031; stroke-width: 5; }
.edge-label { font-size: 11px; fill: #5b6474; text-anchor: middle; }
.hall rect { fill: #ffffff; stroke: #4a6fa5; stroke-width: 2; cursor: pointer; }
.hall.closed rect { fill: #e3e6eb; stroke: #9aa1ad; stroke-dasharray: 6 4; }
.hall.breakpoint rect { stroke: #d63031; }
.hall-name { font-size: 14px; font-weight: 600; fill: #22314a; text-anchor: middle; pointer-events: none; }
.hall-tag { font-size: 11px; text-anchor: middle; pointer-events: none; }
.closed-tag { fill: #7a828f; }
.bp-tag { fill: #d63031; font-weight: 700; }
.badge { stroke: #fff; stroke-width: 2; }
.start-badge { fill: #1f9d55; }
.end-badge { fill: #4a6fa5; }
.badge-text { font-size: 11px; fill: #fff; text-anchor: middle; font-weight: 700; pointer-events: none; }
.exhibit circle { fill: #f2b134; stroke: #b97f10; stroke-width: 1.5; }
.exhibit.dim { opacity: 0.3; }
.exhibit-name { font-size: 10px; fill: #6b5a2a; text-anchor: middle; }
</style>
