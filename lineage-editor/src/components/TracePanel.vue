<script setup lang="ts">
import { computed } from 'vue'
import { describePort, useStore } from '../lib/store'

const store = useStore()

const targetName = computed(() =>
  store.ui.tracePortId ? describePort(store.ui.tracePortId) : ''
)

const nodeSet = computed(() => {
  const set = new Set<string>()
  for (const path of store.tracePaths.value) {
    for (const port of path) {
      const nodeId = port.split('::')[0]
      set.add(nodeId)
    }
  }
  return set.size
})
</script>

<template>
  <section v-if="store.ui.tracePortId" class="trace-panel">
    <header>
      <h3>反向血缘</h3>
      <button @click="store.trace(null)">清除高亮</button>
    </header>
    <p class="summary">
      目标 <strong>{{ targetName }}</strong> 共追溯到
      <strong>{{ store.tracePaths.value.length }}</strong> 条来源路径，
      经过 <strong>{{ nodeSet }}</strong> 个节点；共享的中间节点在每条路径中分别保留，未做去重。
    </p>
    <ol>
      <li v-for="(path, pathIndex) in store.tracePaths.value" :key="pathIndex">
        <span v-for="(port, index) in [...path].reverse()" :key="port" class="step">
          <span class="port-name">{{ describePort(port) }}</span>
          <span v-if="index < path.length - 1" class="arrow">→</span>
        </span>
      </li>
    </ol>
  </section>
</template>

<style scoped>
.trace-panel {
  border-top: 1px solid var(--border);
  padding-top: 10px;
}
header {
  display: flex;
  align-items: center;
  justify-content: space-between;
}
h3 {
  margin: 0;
  font-size: 13px;
}
button {
  border: 1px solid var(--border);
  background: var(--bg);
  color: var(--text);
  border-radius: 5px;
  padding: 3px 8px;
  font-size: 11px;
  cursor: pointer;
}
.summary {
  font-size: 12px;
  line-height: 1.6;
  color: var(--muted);
}
ol {
  margin: 6px 0 0;
  padding-left: 18px;
  display: flex;
  flex-direction: column;
  gap: 6px;
  max-height: 220px;
  overflow-y: auto;
}
li {
  font-size: 11px;
  line-height: 1.7;
}
.step {
  display: inline;
}
.port-name {
  color: var(--text);
  background: rgba(255, 179, 71, 0.14);
  border-radius: 4px;
  padding: 1px 4px;
}
.arrow {
  color: var(--trace-strong);
  margin: 0 2px;
}
</style>
