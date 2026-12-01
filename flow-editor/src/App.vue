<script setup lang="ts">
import { onBeforeUnmount, onMounted } from 'vue'
import FlowCanvas from './components/FlowCanvas.vue'
import InspectorPanel from './components/InspectorPanel.vue'
import DiagnosticPanel from './components/DiagnosticPanel.vue'
import RunLogPanel from './components/RunLogPanel.vue'
import { useFlowStore } from './store/useFlowStore'
import type { NodeKind } from './model/types'

const store = useFlowStore()

const addOptions: { kind: NodeKind; label: string }[] = [
  { kind: 'start', label: '开始' },
  { kind: 'action', label: '操作' },
  { kind: 'decision', label: '判定' },
  { kind: 'end', label: '终止' }
]

function handleKeydown(event: KeyboardEvent): void {
  const target = event.target as HTMLElement | null
  if (target && ['INPUT', 'TEXTAREA', 'SELECT'].includes(target.tagName)) {
    return
  }
  if (event.key !== 'Delete' && event.key !== 'Backspace') {
    return
  }
  if (store.selectedEdgeId.value) {
    event.preventDefault()
    store.deleteEdge(store.selectedEdgeId.value)
    return
  }
  if (store.selectedNodeId.value) {
    event.preventDefault()
    store.deleteNode(store.selectedNodeId.value)
  }
}

onMounted(() => window.addEventListener('keydown', handleKeydown))
onBeforeUnmount(() => window.removeEventListener('keydown', handleKeydown))
</script>

<template>
  <div class="app">
    <header class="toolbar">
      <div>
        <h1>工艺流程状态图编辑器</h1>
        <p>Vue 3 + TypeScript + SVG，纯本地运行，无远程 API、数据库或账号依赖。</p>
      </div>
      <div class="toolbar-actions">
        <div class="add-group">
          <button
            v-for="option in addOptions"
            :key="option.kind"
            @click="store.addNode(option.kind)"
          >
            添加{{ option.label }}
          </button>
        </div>
        <button class="secondary" @click="store.loadSample()">载入工艺示例</button>
        <button class="secondary" @click="store.loadDiagnosticDemo()">载入诊断示例</button>
      </div>
    </header>

    <main class="workspace">
      <section class="canvas-column">
        <FlowCanvas />
        <div class="bottom-panels">
          <DiagnosticPanel />
          <RunLogPanel />
        </div>
      </section>
      <InspectorPanel />
    </main>
  </div>
</template>

<style scoped>
.app {
  min-height: 100vh;
  background: #f1f5f9;
  padding: 16px;
  box-sizing: border-box;
}
.toolbar {
  display: flex;
  justify-content: space-between;
  gap: 16px;
  align-items: flex-start;
  margin-bottom: 14px;
}
h1 {
  margin: 0 0 4px;
  font-size: 22px;
  color: #0f172a;
}
p {
  margin: 0;
  color: #64748b;
  font-size: 13px;
}
.toolbar-actions {
  display: flex;
  gap: 8px;
  flex-wrap: wrap;
  justify-content: flex-end;
}
.add-group {
  display: flex;
  gap: 6px;
}
button {
  border: 1px solid #2563eb;
  background: #2563eb;
  color: #ffffff;
  border-radius: 8px;
  padding: 8px 11px;
  font-weight: 700;
  cursor: pointer;
}
button:hover {
  background: #1d4ed8;
}
button.secondary {
  background: #ffffff;
  color: #2563eb;
}
.workspace {
  display: grid;
  grid-template-columns: minmax(0, 1fr) 330px;
  gap: 14px;
  height: calc(100vh - 112px);
  min-height: 620px;
}
.canvas-column {
  min-width: 0;
  display: flex;
  flex-direction: column;
  gap: 14px;
}
.bottom-panels {
  display: grid;
  grid-template-columns: 1fr 1fr;
  gap: 14px;
}
@media (max-width: 1100px) {
  .workspace {
    grid-template-columns: 1fr;
    height: auto;
  }
  .bottom-panels {
    grid-template-columns: 1fr;
  }
}
</style>
