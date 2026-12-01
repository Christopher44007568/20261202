<script setup lang="ts">
import { ref } from 'vue'
import GraphCanvas from './components/GraphCanvas.vue'
import NodeInspector from './components/NodeInspector.vue'
import FixPanel from './components/FixPanel.vue'
import TracePanel from './components/TracePanel.vue'
import { useStore } from './lib/store'
import { clearGraph, exportJson, importJson } from './lib/storage'
import { createSampleGraph } from './lib/sample'

const store = useStore()
const fileInput = ref<HTMLInputElement | null>(null)

function onExport(): void {
  exportJson(store.state)
}

function onImportClick(): void {
  fileInput.value?.click()
}

function onFile(event: Event): void {
  const input = event.target as HTMLInputElement
  const file = input.files?.[0]
  if (!file) return
  importJson(file)
    .then((graph) => store.replaceGraph(graph))
    .catch((error: Error) => window.alert(`导入失败：${error.message}`))
  input.value = ''
}

function onResetSample(): void {
  if (window.confirm('将用内置示例覆盖当前图（浏览器本地数据也会被替换），确定？')) {
    store.replaceGraph(createSampleGraph())
  }
}

function onClear(): void {
  if (window.confirm('清空所有节点？该操作会同时清除浏览器本地数据。')) {
    store.replaceGraph({ nodes: [], fixes: [], version: 1 })
    clearGraph()
  }
}
</script>

<template>
  <div class="app">
    <header class="topbar">
      <div class="brand">
        <span class="logo">⛓</span>
        <div>
          <h1>数据管道血缘图编辑器</h1>
          <p>数据集 · 字段转换 · 输出目标，全部处理与持久化均在浏览器本地完成</p>
        </div>
      </div>
      <div class="actions">
        <button @click="onImportClick">导入 JSON</button>
        <button @click="onExport">导出 JSON</button>
        <button @click="onResetSample">恢复示例</button>
        <button @click="onClear">清空</button>
        <input ref="fileInput" type="file" accept="application/json" hidden @change="onFile" />
      </div>
    </header>
    <main class="main">
      <GraphCanvas />
      <div class="sidebar">
        <NodeInspector />
        <div class="sidebar-bottom">
          <TracePanel />
          <FixPanel />
        </div>
      </div>
    </main>
  </div>
</template>

<style scoped>
.app {
  height: 100vh;
  display: flex;
  flex-direction: column;
  background: var(--bg);
  color: var(--text);
}
.topbar {
  height: 58px;
  min-height: 58px;
  display: flex;
  align-items: center;
  justify-content: space-between;
  padding: 0 18px;
  background: var(--panel);
  border-bottom: 1px solid var(--border);
}
.brand {
  display: flex;
  align-items: center;
  gap: 10px;
}
.logo {
  font-size: 24px;
}
h1 {
  margin: 0;
  font-size: 15px;
}
.brand p {
  margin: 2px 0 0;
  font-size: 11px;
  color: var(--muted);
}
.actions {
  display: flex;
  gap: 8px;
}
.actions button {
  background: var(--bg);
  border: 1px solid var(--border);
  color: var(--text);
  border-radius: 6px;
  padding: 6px 12px;
  font-size: 12px;
  cursor: pointer;
}
.actions button:hover {
  border-color: var(--accent);
}
.main {
  flex: 1;
  display: flex;
  min-height: 0;
}
.sidebar {
  width: 320px;
  min-width: 320px;
  display: flex;
  flex-direction: column;
  border-left: 1px solid var(--border);
}
.sidebar-bottom {
  padding: 0 14px 14px;
  overflow-y: auto;
}
</style>
