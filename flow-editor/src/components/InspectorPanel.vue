<script setup lang="ts">
import { computed, ref } from 'vue'
import { useFlowStore } from '../store/useFlowStore'
import { validateCondition } from '../model/condition'
import type { NodeKind } from '../model/types'

const store = useFlowStore()

const selectedNode = computed(() =>
  store.state.nodes.find((node) => node.id === store.selectedNodeId.value)
)
const selectedEdge = computed(() =>
  store.state.edges.find((edge) => edge.id === store.selectedEdgeId.value)
)

const nodeKinds: { value: NodeKind; label: string }[] = [
  { value: 'start', label: '开始状态' },
  { value: 'action', label: '操作状态' },
  { value: 'decision', label: '判定状态' },
  { value: 'end', label: '终止状态' }
]

const conditionError = computed(() => {
  if (!selectedEdge.value || selectedEdge.value.condition.trim() === '') return null
  return validateCondition(selectedEdge.value.condition)
})

const runError = ref<string | null>(null)

function runFromSelected(): void {
  runError.value = store.executeRun()
}

function runFromStart(): void {
  const start = store.state.nodes.find((node) => node.kind === 'start')
  runError.value = store.executeRun(start?.id)
}
</script>

<template>
  <aside class="inspector">
    <section class="panel-block">
      <h2>检查器</h2>
      <div v-if="selectedNode" class="form">
        <label>
          状态名称
          <input
            :value="selectedNode.label"
            @input="store.updateNode(selectedNode.id, { label: ($event.target as HTMLInputElement).value })"
          />
        </label>
        <label>
          状态类型
          <select
            :value="selectedNode.kind"
            @change="store.updateNode(selectedNode.id, { kind: ($event.target as HTMLSelectElement).value as NodeKind })"
          >
            <option v-for="kind in nodeKinds" :key="kind.value" :value="kind.value">
              {{ kind.label }}
            </option>
          </select>
        </label>
        <div class="coordinates">
          <span>X：{{ Math.round(selectedNode.x) }}</span>
          <span>Y：{{ Math.round(selectedNode.y) }}</span>
        </div>
        <button class="danger" @click="store.deleteNode(selectedNode.id)">删除状态及其转移</button>
      </div>

      <div v-else-if="selectedEdge" class="form">
        <label>
          转移条件
          <textarea
            rows="4"
            :value="selectedEdge.condition"
            placeholder="例如 temp &gt;= 180 and deviation &lt;= 0.05；留空表示 else/无条件"
            @input="store.updateEdge(selectedEdge.id, { condition: ($event.target as HTMLTextAreaElement).value })"
          />
        </label>
        <p v-if="conditionError" class="inline-error">{{ conditionError }}</p>
        <p v-else class="hint">支持 &gt;、&lt;、&gt;=、&lt;=、==、!=、and、or、not、括号。</p>
        <div class="edge-meta">
          <span>{{ selectedEdge.source }}</span>
          <strong>→</strong>
          <span>{{ selectedEdge.target }}</span>
        </div>
        <button class="danger" @click="store.deleteEdge(selectedEdge.id)">删除转移</button>
      </div>

      <p v-else class="hint">单击状态或转移进行编辑；拖拽右侧蓝色端口可创建转移。</p>
    </section>

    <section class="panel-block">
      <h2>运行变量（JSON）</h2>
      <textarea
        v-model="store.variablesText.value"
        class="variables"
        rows="7"
        spellcheck="false"
      />
      <div class="run-actions">
        <button @click="runFromStart">从开始运行</button>
        <button :disabled="!selectedNode" @click="runFromSelected">从选中状态运行</button>
        <button class="secondary" @click="store.clearRun()">清除高亮</button>
      </div>
      <p v-if="runError" class="inline-error">{{ runError }}</p>
    </section>
  </aside>
</template>

<style scoped>
.inspector {
  width: 330px;
  display: flex;
  flex-direction: column;
  gap: 14px;
}
.panel-block {
  background: #ffffff;
  border: 1px solid #cbd5e1;
  border-radius: 12px;
  padding: 14px;
}
h2 {
  margin: 0 0 12px;
  font-size: 15px;
  color: #0f172a;
}
.form {
  display: flex;
  flex-direction: column;
  gap: 10px;
}
label {
  display: flex;
  flex-direction: column;
  gap: 5px;
  font-size: 12px;
  color: #475569;
  font-weight: 600;
}
input,
select,
textarea {
  border: 1px solid #cbd5e1;
  border-radius: 8px;
  padding: 8px 9px;
  font: inherit;
  color: #0f172a;
  background: #ffffff;
}
textarea {
  resize: vertical;
}
input:focus,
select:focus,
textarea:focus {
  outline: 2px solid #93c5fd;
  border-color: #2563eb;
}
.coordinates {
  display: flex;
  justify-content: space-between;
  color: #64748b;
  font-size: 12px;
}
.edge-meta {
  display: flex;
  align-items: center;
  gap: 8px;
  font-family: monospace;
  font-size: 12px;
  color: #334155;
}
.hint {
  margin: 0;
  color: #64748b;
  font-size: 12px;
  line-height: 1.5;
}
.inline-error {
  margin: 0;
  color: #b91c1c;
  font-size: 12px;
  line-height: 1.45;
}
button {
  border: 1px solid #2563eb;
  background: #2563eb;
  color: #ffffff;
  border-radius: 8px;
  padding: 8px 10px;
  font-weight: 700;
  cursor: pointer;
}
button:hover {
  background: #1d4ed8;
}
button:disabled {
  background: #94a3b8;
  border-color: #94a3b8;
  cursor: not-allowed;
}
button.secondary {
  background: #ffffff;
  color: #2563eb;
}
button.danger {
  background: #dc2626;
  border-color: #dc2626;
}
button.danger:hover {
  background: #b91c1c;
}
.run-actions {
  display: grid;
  grid-template-columns: 1fr 1fr;
  gap: 8px;
  margin-top: 10px;
}
.run-actions .secondary {
  grid-column: span 2;
}
.variables {
  width: 100%;
  box-sizing: border-box;
  font-family: monospace;
}
</style>
