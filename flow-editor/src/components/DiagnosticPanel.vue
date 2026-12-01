<script setup lang="ts">
import { computed } from 'vue'
import { useFlowStore } from '../store/useFlowStore'
import type { DiagnosticCode } from '../model/types'

const store = useFlowStore()

const labels: Record<DiagnosticCode, string> = {
  unreachable: '不可达状态',
  'missing-terminal': '缺少终止路径',
  'condition-overlap': '条件重叠',
  'condition-syntax': '条件语法错误',
  'invalid-edge': '无效转移',
  structure: '结构问题'
}

const sorted = computed(() =>
  [...store.diagnostics.value].sort((left, right) => {
    if (left.level === right.level) return left.code.localeCompare(right.code)
    return left.level === 'error' ? -1 : 1
  })
)

function focusDiagnostic(nodeId?: string, edgeIds?: string[]): void {
  if (nodeId) {
    store.selectNode(nodeId)
  } else if (edgeIds && edgeIds.length > 0) {
    store.selectEdge(edgeIds[0])
  }
}
</script>

<template>
  <section class="diagnostic-panel">
    <header>
      <h2>诊断结果</h2>
      <span class="count">{{ sorted.length }} 条</span>
    </header>
    <p v-if="sorted.length === 0" class="ok">未发现结构或条件问题。</p>
    <ul v-else>
      <li
        v-for="diagnostic in sorted"
        :key="diagnostic.id"
        :class="diagnostic.level"
        @click="focusDiagnostic(diagnostic.nodeId, diagnostic.edgeIds)"
      >
        <span class="badge">{{ labels[diagnostic.code] }}</span>
        <p>{{ diagnostic.message }}</p>
      </li>
    </ul>
  </section>
</template>

<style scoped>
.diagnostic-panel {
  background: #ffffff;
  border: 1px solid #cbd5e1;
  border-radius: 12px;
  padding: 14px;
  min-height: 150px;
  max-height: 260px;
  overflow: auto;
}
header {
  display: flex;
  align-items: center;
  justify-content: space-between;
  margin-bottom: 10px;
}
h2 {
  margin: 0;
  font-size: 15px;
}
.count {
  font-size: 12px;
  color: #64748b;
  background: #f1f5f9;
  padding: 3px 8px;
  border-radius: 999px;
}
.ok {
  margin: 0;
  color: #15803d;
  font-size: 13px;
}
ul {
  list-style: none;
  margin: 0;
  padding: 0;
  display: flex;
  flex-direction: column;
  gap: 8px;
}
li {
  border: 1px solid #e2e8f0;
  border-left-width: 4px;
  border-radius: 8px;
  padding: 8px 10px;
  cursor: pointer;
}
li.error {
  border-left-color: #dc2626;
  background: #fef2f2;
}
li.warning {
  border-left-color: #d97706;
  background: #fffbeb;
}
li.info {
  border-left-color: #2563eb;
  background: #eff6ff;
}
.badge {
  display: inline-block;
  font-size: 11px;
  font-weight: 800;
  color: #334155;
  background: #ffffff;
  border: 1px solid #cbd5e1;
  border-radius: 999px;
  padding: 2px 7px;
  margin-bottom: 4px;
}
p {
  margin: 0;
  font-size: 12px;
  line-height: 1.45;
  color: #334155;
}
</style>
