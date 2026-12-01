<script setup>
import { computed, onMounted, onUnmounted } from 'vue'
import GraphCanvas from './components/GraphCanvas.vue'
import LeftPanel from './components/LeftPanel.vue'
import RightPanel from './components/RightPanel.vue'
import { useEditorStore } from './useEditorStore.js'

const store = useEditorStore()

const openLayers = computed(() => new Set(store.sim.openLayers))
const replayStep = computed(() => store.replayStep)

function onKeydown(event) {
  const tag = event.target?.tagName
  if (tag === 'INPUT' || tag === 'SELECT' || tag === 'TEXTAREA') return

  const keyMap = {
    Tab: event.shiftKey ? 'Shift+Tab' : 'Tab',
    Enter: 'Enter',
    Escape: 'Esc',
    Backspace: 'Back'
  }
  const action = keyMap[event.key]
  if (!action) return
  event.preventDefault()
  store.runAction(action)
}

onMounted(() => window.addEventListener('keydown', onKeydown))
onUnmounted(() => window.removeEventListener('keydown', onKeydown))
</script>

<template>
  <div class="app-shell">
    <header class="topbar">
      <h1>键盘焦点导航关系图编辑器</h1>
      <input
        :value="store.graph.name"
        @input="store.graph.name = $event.target.value"
        style="width:200px"
      />
      <span class="spacer"></span>
      <span class="empty-hint" style="padding:0">
        当前焦点：<b>{{ store.currentNode?.label || '无' }}</b>
        ｜已开弹层：{{ store.sim.openLayers.size }}
      </span>
    </header>

    <div class="main-grid">
      <LeftPanel :store="store" />

      <div class="canvas-column">
        <GraphCanvas
          :graph="store.graph"
          :report="store.report"
          :selected-node-id="store.selectedNodeId"
          :selected-edge-id="store.selectedEdgeId"
          :current-id="store.sim.currentId"
          :open-layers="openLayers"
          :replay-step="replayStep"
          @select-node="store.selectNode"
          @select-edge="store.selectEdge"
          @move-node="(id, pos) => store.updateNode(id, pos)"
        />
        <div v-if="store.toast" class="toast">{{ store.toast }}</div>
        <div class="sim-bar">
          <button @click="store.runAction('Shift+Tab')">⇧ Shift+Tab</button>
          <button class="primary" @click="store.runAction('Tab')">Tab ⇥</button>
          <button @click="store.runAction('Enter')">Enter 进入</button>
          <button @click="store.runAction('Back')">Back 返回</button>
          <button @click="store.runAction('Esc')">Esc 关闭</button>
          <button @click="store.resetSimulation()">重置</button>
          <span class="sim-status">
            也可直接按键盘：<span class="kbd">Tab</span>
            <span class="kbd">Shift+Tab</span>
            <span class="kbd">Enter</span>
            <span class="kbd">Esc</span>
            <span class="kbd">Backspace</span>
          </span>
        </div>
      </div>

      <RightPanel :store="store" />
    </div>
  </div>
</template>
