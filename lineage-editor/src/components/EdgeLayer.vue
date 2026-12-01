<script setup lang="ts">
import { computed } from 'vue'
import { edgePath, portPosition } from '../lib/geometry'
import { useStore } from '../lib/store'

const store = useStore()

const rendered = computed(() =>
  store.edges.value.map((edge) => {
    const from = portPosition(edge.from, store.state.nodes)
    const to = portPosition(edge.to, store.state.nodes)
    return {
      key: `${edge.from}->${edge.to}`,
      from,
      to,
      path: from && to ? edgePath(from, to) : null,
      traced: store.traceCoverage.value.edgeKeys.has(`${edge.from}->${edge.to}`)
    }
  })
)
</script>

<template>
  <g class="edge-layer">
    <g v-for="edge in rendered" :key="edge.key">
      <path
        v-if="edge.path"
        class="edge"
        :class="{ traced: edge.traced }"
        :d="edge.path"
        fill="none"
      />
    </g>
  </g>
</template>

<style scoped>
.edge {
  stroke: var(--border-strong);
  stroke-width: 1.5;
  opacity: 0.75;
  transition: stroke 0.15s, stroke-width 0.15s;
}
.edge.traced {
  stroke: var(--trace-strong);
  stroke-width: 3;
  opacity: 1;
}
</style>
