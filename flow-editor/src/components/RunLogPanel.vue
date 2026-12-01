<script setup lang="ts">
import { computed } from 'vue'
import { useFlowStore } from '../store/useFlowStore'

const store = useFlowStore()

const statusText = computed(() => {
  const status = store.runResult.value?.status
  const mapping: Record<string, { text: string; className: string }> = {
    terminated: { text: '正常终止', className: 'ok' },
    'dead-end': { text: '死路：缺少出口', className: 'error' },
    cycle: { text: '检测到循环', className: 'warning' },
    'syntax-error': { text: '条件错误', className: 'error' },
    'missing-start': { text: '起点无效', className: 'error' }
  }
  return status ? mapping[status] : null
})
</script>

<template>
  <section class="run-panel">
    <header>
      <h2>运行轨迹</h2>
      <span v-if="statusText" :class="['status', statusText.className]">{{ statusText.text }}</span>
    </header>
    <p v-if="!store.runResult.value" class="empty">选择起点并运行后，这里显示与判定条件一致的高亮路径和逐步日志。</p>
    <ol v-else>
      <li v-for="step in store.runResult.value.steps" :key="step.index" :class="step.kind">
        <span class="index">{{ step.index }}</span>
        <span>{{ step.message }}</span>
      </li>
    </ol>
  </section>
</template>

<style scoped>
.run-panel {
  background: #ffffff;
  border: 1px solid #cbd5e1;
  border-radius: 12px;
  padding: 14px;
  min-height: 130px;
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
.status {
  font-size: 12px;
  font-weight: 800;
  padding: 3px 8px;
  border-radius: 999px;
}
.status.ok {
  color: #15803d;
  background: #dcfce7;
}
.status.error {
  color: #b91c1c;
  background: #fee2e2;
}
.status.warning {
  color: #b45309;
  background: #fef3c7;
}
.empty {
  margin: 0;
  color: #64748b;
  font-size: 12px;
  line-height: 1.5;
}
ol {
  margin: 0;
  padding: 0;
  list-style: none;
  display: flex;
  flex-direction: column;
  gap: 6px;
}
li {
  display: flex;
  gap: 8px;
  align-items: flex-start;
  font-size: 12px;
  color: #334155;
  line-height: 1.4;
}
.index {
  flex: 0 0 22px;
  height: 22px;
  border-radius: 999px;
  display: grid;
  place-items: center;
  background: #e2e8f0;
  color: #334155;
  font-weight: 800;
}
li.decision .index,
li.transition .index {
  background: #dbeafe;
  color: #1d4ed8;
}
li.end .index {
  background: #dcfce7;
  color: #15803d;
}
li.error .index {
  background: #fee2e2;
  color: #b91c1c;
}
</style>
