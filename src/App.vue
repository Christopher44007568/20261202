<script setup>
import { store, initStore } from './store/graphStore.js'
import { useKeyboard } from './composables/useKeyboard.js'
import GraphCanvas from './components/GraphCanvas.vue'
import NodeInspector from './components/NodeInspector.vue'
import DiagnosticsPanel from './components/DiagnosticsPanel.vue'
import FilterBar from './components/FilterBar.vue'

initStore()

useKeyboard({
  viewportCenter() {
    const vp = store.viewport
    return { x: (window.innerWidth / 2 - vp.x) / vp.k, y: (window.innerHeight / 2 - vp.y) / vp.k }
  }
})
</script>

<template>
  <div class="app">
    <FilterBar />
    <div class="main">
      <GraphCanvas />
      <div class="side">
        <NodeInspector />
        <DiagnosticsPanel />
      </div>
    </div>
  </div>
</template>

<style>
* {
  box-sizing: border-box;
}
html,
body,
#app {
  height: 100%;
  margin: 0;
  font-family: 'Segoe UI', 'PingFang SC', 'Microsoft YaHei', sans-serif;
  background: #161a26;
}
.app {
  height: 100%;
  display: flex;
  flex-direction: column;
}
.main {
  flex: 1;
  display: flex;
  min-height: 0;
}
.side {
  display: flex;
  flex-direction: column;
  width: 280px;
  flex-shrink: 0;
}
.side .inspector {
  flex: 1;
  width: auto;
}
</style>
