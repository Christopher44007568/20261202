<script setup>
import { ref } from 'vue'
import { downloadJson, parseGraphJson } from '../engine/storage.js'

const props = defineProps({
  store: { type: Object, required: true }
})

const snapshotNote = ref('')

function formatTime(iso) {
  return new Date(iso).toLocaleString('zh-CN', { hour12: false })
}

function triggerImport(event) {
  const file = event.target.files?.[0]
  if (!file) return
  const reader = new FileReader()
  reader.onload = () => {
    try {
      props.store.importGraph(parseGraphJson(reader.result))
    } catch (error) {
      props.store.showToast(error.message)
    }
  }
  reader.readAsText(file)
  event.target.value = ''
}
</script>

<template>
  <aside class="panel">
    <h2>内置图</h2>
    <button
      v-for="sample in store.samples"
      :key="sample.name"
      class="graph-card"
      :class="{ active: store.activeSample === sample.name }"
      @click="store.loadSample(sample.build)"
    >
      <div>{{ sample.name }}</div>
      <div class="desc">{{ sample.desc }}</div>
    </button>

    <h2>添加节点</h2>
    <div class="btn-row">
      <button @click="store.addNode('region')">页面区域</button>
      <button @click="store.addNode('control')">控件</button>
      <button @click="store.addNode('modal')">弹窗</button>
      <button @click="store.addNode('drawer')">抽屉</button>
    </div>

    <h2>布局快照（本地）</h2>
    <div class="prop-group">
      <input v-model="snapshotNote" placeholder="快照备注，例如：删除返回边前" />
    </div>
    <div class="btn-row">
      <button class="primary" @click="store.takeSnapshot(snapshotNote); snapshotNote = ''">
        保存当前布局
      </button>
    </div>
    <p class="empty-hint" v-if="store.snapshots.length === 0">
      暂无快照。快照仅保存在浏览器 localStorage。
    </p>
    <div v-for="snapshot in store.snapshots" :key="snapshot.id" class="snapshot-row">
      <div class="meta">
        <div class="note">{{ snapshot.note }}</div>
        <div class="time">{{ formatTime(snapshot.savedAt) }}</div>
      </div>
      <button class="tiny" @click="store.applySnapshot(snapshot.id)">恢复</button>
      <button class="tiny danger" @click="store.removeSnapshotById(snapshot.id)">删</button>
    </div>

    <h2>导入 / 导出</h2>
    <div class="btn-row">
      <button
        @click="downloadJson(store.graph, `${store.graph.name}.json`)"
      >
        导出 JSON
      </button>
      <label class="tiny" style="display:inline-block">
        <input type="file" accept="application/json" style="display:none" @change="triggerImport" />
        <span class="tiny" style="border:1px solid var(--border);border-radius:6px;padding:6px 10px;cursor:pointer">
          导入 JSON
        </span>
      </label>
    </div>
  </aside>
</template>
