import { computed, reactive, ref } from 'vue'
import sampleMap from '../data/sampleMap.json'
import { buildArcs, adjacency, shortestPath, kShortestPaths, reachableFrom } from './graph'

export function useRoutePlanner() {
  const map = reactive(sampleMap)
  const closedHallIds = ref(new Set())
  const startId = ref(map.halls.find(h => h.isEntry)?.id ?? map.halls[0].id)
  const endId = ref(map.halls.find(h => h.isExit)?.id ?? map.halls[map.halls.length - 1].id)

  const openHalls = computed(() => map.halls.filter(h => !closedHallIds.value.has(h.id)))

  const arcs = computed(() => buildArcs(map.routes, closedHallIds.value))
  const adj = computed(() => adjacency(arcs.value))

  const effectiveStart = computed(() =>
    closedHallIds.value.has(startId.value) ? openHalls.value[0]?.id : startId.value)
  const effectiveEnd = computed(() =>
    closedHallIds.value.has(endId.value) ? openHalls.value[openHalls.value.length - 1]?.id : endId.value)

  const mainPath = computed(() => {
    if (!effectiveStart.value || !effectiveEnd.value) return null
    return shortestPath(adj.value, effectiveStart.value, effectiveEnd.value)
  })

  const altPaths = computed(() => {
    if (!effectiveStart.value || !effectiveEnd.value) return []
    const all = kShortestPaths(adj.value, effectiveStart.value, effectiveEnd.value, 3)
    return all.slice(1) // everything after the main path, updated together
  })

  const bottlenecks = computed(() => {
    if (!mainPath.value || !mainPath.value.arcs.length) return []
    const minCap = Math.min(...mainPath.value.arcs.map(a => a.capacity))
    return mainPath.value.arcs.filter(a => a.capacity === minCap)
  })

  const breakpoints = computed(() => {
    if (!effectiveStart.value) return []
    const reach = reachableFrom(adj.value, effectiveStart.value)
    return openHalls.value.filter(h => !reach.has(h.id)).map(h => h.id)
  })

  const unreachableExhibits = computed(() => {
    const dead = new Set(breakpoints.value)
    return map.exhibits.filter(e => dead.has(e.hallId) || closedHallIds.value.has(e.hallId))
  })

  function toggleHall(id) {
    const next = new Set(closedHallIds.value)
    if (next.has(id)) next.delete(id)
    else next.add(id)
    closedHallIds.value = next
  }

  return {
    map, closedHallIds, startId, endId,
    openHalls, arcs, effectiveStart, effectiveEnd,
    mainPath, altPaths, bottlenecks, breakpoints, unreachableExhibits,
    toggleHall
  }
}
