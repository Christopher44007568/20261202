<script setup lang="ts">
import { useStore } from '../lib/store'

const store = useStore()
</script>

<template>
  <section class="fix-panel">
    <header>
      <h3>待修复清单</h3>
      <span class="count" :class="{ active: store.state.fixes.length > 0 }">
        {{ store.state.fixes.length }}
      </span>
    </header>
    <div v-if="store.state.fixes.length === 0" class="empty">暂无受影响输出字段，链路完整。</div>
    <ul v-else>
      <li v-for="fix in store.state.fixes" :key="fix.id">
        <div class="fix-main" @click="store.focusFix(fix.ownerNodeId, fix.ownerFieldId)">
          <strong>{{ fix.ownerFieldName }}</strong>
          <p>{{ fix.reason }}</p>
        </div>
        <button @click="store.dismissFix(fix.id)">忽略</button>
      </li>
    </ul>
  </section>
</template>

<style scoped>
.fix-panel {
  border-top: 1px solid var(--border);
  padding-top: 10px;
}
header {
  display: flex;
  align-items: center;
  gap: 8px;
}
h3 {
  margin: 0;
  font-size: 13px;
}
.count {
  font-size: 11px;
  background: var(--bg);
  border: 1px solid var(--border);
  border-radius: 999px;
  padding: 1px 8px;
}
.count.active {
  background: rgba(235, 87, 87, 0.15);
  border-color: var(--danger);
  color: var(--danger);
}
.empty {
  font-size: 12px;
  color: var(--muted);
  padding: 8px 0;
}
ul {
  list-style: none;
  margin: 8px 0 0;
  padding: 0;
  display: flex;
  flex-direction: column;
  gap: 6px;
}
li {
  display: flex;
  align-items: center;
  gap: 8px;
  border: 1px solid rgba(235, 87, 87, 0.4);
  background: rgba(235, 87, 87, 0.08);
  border-radius: 8px;
  padding: 6px 8px;
}
.fix-main {
  flex: 1;
  cursor: pointer;
  min-width: 0;
}
.fix-main strong {
  font-size: 12px;
}
.fix-main p {
  margin: 2px 0 0;
  font-size: 11px;
  color: var(--muted);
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
</style>
