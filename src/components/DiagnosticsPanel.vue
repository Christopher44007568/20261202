<script setup>
import { computed } from 'vue'
import { store, diagnostics, critical } from '../store/graphStore.js'

const groups = computed(() => [
  { key: 'cycles', title: '环', items: diagnostics.value.cycles },
  { key: 'missing', title: '缺失输入', items: diagnostics.value.missingInputs },
  { key: 'expired', title: '过期替代料', items: diagnostics.value.expiredSubs },
  { key: 'blocked', title: '被阻断路径', items: diagnostics.value.blockedPaths }
])

function jump(item) {
  const id = item.nodes[0]
  const node = store.nodes.find((n) => n.id === id)
  if (!node) return
  store.selectedId = id
  store.focusRequest = { x: node.x, y: node.y, t: Date.now() }
}
</script>

<template>
  <section class="diag">
    <div class="crit">
      关键路径：{{ critical.length }} 天
      <span v-if="critical.path.length">（{{ critical.path.length }} 个节点）</span>
      <span v-else>— 无（存在环或空图）</span>
    </div>
    <div v-for="g in groups" :key="g.key" class="diag-group">
      <h4>
        {{ g.title }}
        <span class="count" :class="{ bad: g.items.length }">{{ g.items.length }}</span>
      </h4>
      <ul>
        <li v-for="(item, i) in g.items.slice(0, 20)" :key="i" @click="jump(item)">{{ item.message }}</li>
        <li v-if="g.items.length > 20" class="more">… 其余 {{ g.items.length - 20 }} 条</li>
      </ul>
    </div>
  </section>
</template>

<style scoped>
.diag {
  padding: 12px 14px;
  border-top: 1px solid #2c3550;
  color: #dbe2f0;
  font-size: 12px;
  max-height: 40%;
  overflow-y: auto;
}
.crit {
  color: #ffd54a;
  margin-bottom: 8px;
}
.diag-group h4 {
  margin: 8px 0 4px;
  font-size: 12px;
  color: #9aa5bb;
}
.count {
  background: #2c3550;
  border-radius: 8px;
  padding: 0 7px;
  margin-left: 4px;
}
.count.bad {
  background: #5a2b2b;
  color: #ffb4b4;
}
ul {
  list-style: none;
  margin: 0;
  padding: 0;
}
li {
  padding: 2px 4px;
  border-radius: 4px;
  cursor: pointer;
  color: #b8c2d8;
}
li:hover {
  background: #2c3550;
}
.more {
  color: #8b95ad;
  cursor: default;
}
</style>
