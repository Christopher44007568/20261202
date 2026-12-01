<script setup>
import { computed, ref } from 'vue'
import { store, actions, statuses } from '../store/graphStore.js'
import { NODE_TYPES, TYPE_META } from '../core/graph.js'

const node = computed(() => store.nodes.find((n) => n.id === store.selectedId))
const status = computed(() => (node.value ? statuses.value.get(node.value.id) : null))
const newSub = ref({ name: '', expiry: '' })
const newRecord = ref('')

function update(patch, structural = false) {
  if (!node.value) return
  actions.updateNode(node.value.id, patch, { structural })
}

function addSubstitute() {
  if (!newSub.value.name || !newSub.value.expiry) return
  const subs = [...(node.value.substitutes || []), { ...newSub.value, active: false }]
  update({ substitutes: subs }, true)
  newSub.value = { name: '', expiry: '' }
}

function removeSubstitute(i) {
  const subs = node.value.substitutes.filter((_, idx) => idx !== i)
  update({ substitutes: subs }, true)
}

function toggleSubstitute(i) {
  const subs = node.value.substitutes.map((s, idx) => ({ ...s, active: idx === i ? !s.active : s.active }))
  update({ substitutes: subs }, true)
}

function addRecord() {
  if (!newRecord.value.trim()) return
  const records = [
    ...(node.value.records || []),
    { id: `r_${Date.now().toString(36)}`, name: newRecord.value.trim(), result: '待复检', at: store.today }
  ]
  update({ records })
  newRecord.value = ''
}

function removeRecord(id) {
  update({ records: node.value.records.filter((r) => r.id !== id) })
}
</script>

<template>
  <aside class="inspector" v-if="node">
    <h3>节点详情</h3>
    <label>名称 <input :value="node.label" @change="update({ label: $event.target.value })" /></label>
    <label>
      类型
      <select :value="node.type" @change="actions.replaceNode(node.id, $event.target.value)">
        <option v-for="t in NODE_TYPES" :key="t" :value="t">{{ TYPE_META[t].label }}</option>
      </select>
    </label>
    <label>工期(天) <input type="number" min="1" :value="node.duration" @change="update({ duration: Number($event.target.value) || 1 }, true)" /></label>
    <label v-if="node.type === 'batch'">
      批次有效期 <input type="date" :value="node.expiry || ''" @change="update({ expiry: $event.target.value }, true)" />
    </label>
    <p class="status-line">状态：<b :data-status="status">{{ status }}</b></p>

    <template v-if="node.type === 'batch'">
      <h4>本地替代资源</h4>
      <ul class="subs">
        <li v-for="(s, i) in node.substitutes || []" :key="i">
          <input type="checkbox" :checked="s.active" title="启用" @change="toggleSubstitute(i)" />
          <span>{{ s.name }}（{{ s.expiry }}）</span>
          <button @click="removeSubstitute(i)">×</button>
        </li>
      </ul>
      <div class="sub-add">
        <input v-model="newSub.name" placeholder="替代料名称" />
        <input v-model="newSub.expiry" type="date" />
        <button @click="addSubstitute">添加</button>
      </div>
    </template>

    <template v-if="node.type === 'detect'">
      <h4>检测记录（{{ (node.records || []).length }}）</h4>
      <ul class="records">
        <li v-for="r in node.records || []" :key="r.id">
          <span>{{ r.name }} · {{ r.result }} · {{ r.at }}</span>
          <button @click="removeRecord(r.id)">×</button>
        </li>
      </ul>
      <div class="sub-add">
        <input v-model="newRecord" placeholder="新检测记录" @keyup.enter="addRecord" />
        <button @click="addRecord">添加</button>
      </div>
    </template>

    <button class="danger" @click="actions.deleteNode(node.id)">删除节点 (Del)</button>
  </aside>
  <aside class="inspector empty" v-else>
    <h3>节点详情</h3>
    <p>点击或 Tab 选择节点。</p>
    <p class="hint">快捷键：方向键导航 · Alt+方向移动 · E 连线 · 1-4 添加节点 · Del 删除 · Ctrl+Z/Y 撤销重做</p>
  </aside>
</template>

<style scoped>
.inspector {
  width: 280px;
  padding: 14px;
  background: #1d2334;
  border-left: 1px solid #2c3550;
  overflow-y: auto;
  color: #dbe2f0;
  font-size: 13px;
}
h3 {
  margin: 0 0 10px;
}
h4 {
  margin: 14px 0 6px;
}
label {
  display: block;
  margin-bottom: 8px;
}
input,
select {
  width: 100%;
  margin-top: 3px;
  background: #141928;
  color: #dbe2f0;
  border: 1px solid #34405e;
  border-radius: 5px;
  padding: 5px 7px;
}
.subs,
.records {
  list-style: none;
  padding: 0;
  margin: 0;
}
.subs li,
.records li {
  display: flex;
  align-items: center;
  gap: 6px;
  padding: 3px 0;
}
.subs input[type='checkbox'] {
  width: auto;
}
.sub-add {
  display: flex;
  gap: 4px;
  margin-top: 6px;
}
button {
  background: #2c3550;
  color: #dbe2f0;
  border: none;
  border-radius: 5px;
  padding: 5px 10px;
  cursor: pointer;
}
button:hover {
  background: #3a4568;
}
.danger {
  margin-top: 16px;
  background: #5a2b2b;
  width: 100%;
}
.danger:hover {
  background: #7a3636;
}
.status-line b[data-status='ok'] {
  color: #35b57f;
}
.status-line b[data-status='expired'] {
  color: #e05252;
}
.status-line b[data-status='blocked'] {
  color: #8a8f9c;
}
.status-line b[data-status='incomplete'] {
  color: #f0a13c;
}
.status-line b[data-status='cycle'] {
  color: #c03fd4;
}
.hint {
  color: #8b95ad;
  line-height: 1.7;
}
</style>
