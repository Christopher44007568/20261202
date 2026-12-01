<script setup>
import { store, actions, undoInfo } from '../store/graphStore.js'
import { NODE_TYPES, TYPE_META } from '../core/graph.js'
import { STATUS } from '../core/status.js'

const statusOptions = [
  { value: '', label: '全部状态' },
  { value: STATUS.OK, label: '正常' },
  { value: STATUS.EXPIRED, label: '过期' },
  { value: STATUS.INCOMPLETE, label: '缺失输入' },
  { value: STATUS.BLOCKED, label: '被阻断' },
  { value: STATUS.CYCLE, label: '环' }
]

function toggleType(t) {
  const i = store.filters.types.indexOf(t)
  if (i >= 0) store.filters.types.splice(i, 1)
  else store.filters.types.push(t)
}
</script>

<template>
  <header class="bar">
    <strong class="title">实验材料依赖图</strong>
    <label v-for="t in NODE_TYPES" :key="t" class="chip" :class="{ off: !store.filters.types.includes(t) }">
      <input type="checkbox" :checked="store.filters.types.includes(t)" @change="toggleType(t)" />
      {{ TYPE_META[t].label }}
    </label>
    <input v-model="store.filters.text" class="search" placeholder="搜索名称…" />
    <select v-model="store.filters.status">
      <option v-for="o in statusOptions" :key="o.value" :value="o.value">{{ o.label }}</option>
    </select>
    <span class="spacer" />
    <button :disabled="!undoInfo.undo" @click="actions.undo()">撤销 {{ undoInfo.undo }}</button>
    <button :disabled="!undoInfo.redo" @click="actions.redo()">重做 {{ undoInfo.redo }}</button>
    <span class="rev">rev {{ store.rev }}</span>
    <span v-if="store.syncNotice" class="sync">{{ store.syncNotice }}</span>
  </header>
</template>

<style scoped>
.bar {
  display: flex;
  align-items: center;
  gap: 10px;
  padding: 8px 14px;
  background: #1d2334;
  border-bottom: 1px solid #2c3550;
  color: #dbe2f0;
  font-size: 13px;
  flex-wrap: wrap;
}
.title {
  margin-right: 6px;
}
.chip {
  display: flex;
  align-items: center;
  gap: 4px;
  background: #2c3550;
  border-radius: 12px;
  padding: 3px 10px;
  cursor: pointer;
}
.chip.off {
  opacity: 0.4;
}
.chip input {
  display: none;
}
.search {
  width: 140px;
}
input,
select {
  background: #141928;
  color: #dbe2f0;
  border: 1px solid #34405e;
  border-radius: 5px;
  padding: 4px 8px;
}
.spacer {
  flex: 1;
}
button {
  background: #2c3550;
  color: #dbe2f0;
  border: none;
  border-radius: 5px;
  padding: 5px 12px;
  cursor: pointer;
}
button:disabled {
  opacity: 0.4;
  cursor: default;
}
.rev {
  color: #8b95ad;
  font-size: 12px;
}
.sync {
  color: #35b57f;
  font-size: 12px;
}
</style>
