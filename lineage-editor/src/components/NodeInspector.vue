<script setup lang="ts">
import { computed } from 'vue'
import { fieldPortId, transformInPortId, transformOutPortId } from '../lib/geometry'
import { describePort, useStore } from '../lib/store'

const store = useStore()
const node = computed(() => store.selectedNode.value)

const kindLabel = computed(() => {
  if (!node.value) return ''
  return node.value.kind === 'dataset' ? '数据集' : node.value.kind === 'transform' ? '转换节点' : '输出目标'
})

const brokenMap = computed(() => {
  const map = new Map<string, Set<string>>()
  for (const ref of store.brokenRefs.value) {
    const set = map.get(ref.ownerPortId) ?? new Set<string>()
    set.add(ref.referencedPortId)
    map.set(ref.ownerPortId, set)
  }
  return map
})

function refsOf(portId: string): string[] {
  const resolved = store.resolvePort(portId)
  if (!resolved) return []
  if (resolved.kind === 'field') {
    const field = resolved.node.fields.find((item) => item.id === resolved.localId)
    return field?.sources ?? []
  }
  const mapping = resolved.node.mappings.find((item) => item.id === resolved.localId)
  if (!mapping) return []
  return resolved.kind === 'in' ? mapping.inputFieldIds : mapping.outputFieldIds
}
</script>

<template>
  <aside class="inspector">
    <div v-if="!node" class="placeholder">
      <h3>属性检查器</h3>
      <p>点击画布中的节点进行编辑；点击字段行可反向高亮来源链路。</p>
      <p class="tip">连线方式：先点来源端口（右侧圆点），再点目标端口（左侧圆点）。</p>
    </div>

    <template v-else>
      <header class="inspector-head">
        <span class="badge">{{ kindLabel }}</span>
        <button class="danger" @click="store.removeNode(node!.id)">删除节点</button>
      </header>

      <label class="field-block">
        <span>节点名称</span>
        <input
          :value="node!.title"
          @input="store.updateNodeTitle(node!.id, ($event.target as HTMLInputElement).value)"
        />
      </label>

      <section v-if="node!.kind !== 'transform'">
        <div class="section-head">
          <h4>字段（{{ node!.fields.length }}）</h4>
          <button @click="store.addField(node!)">+ 字段</button>
        </div>
        <div v-for="field in node!.fields" :key="field.id" class="row-card">
          <div class="row-line">
            <input v-model="field.name" />
            <input v-model="field.type" class="type-input" />
            <button class="mini danger" @click="store.removeField(node!, field.id)">×</button>
          </div>
          <div
            v-if="node!.kind === 'output'"
            class="refs"
          >
            <div class="refs-title">来源端口（{{ (field.sources ?? []).length }}）</div>
            <div
              v-for="ref in refsOf(fieldPortId(node!.id, field.id))"
              :key="ref"
              class="ref-chip"
              :class="{ broken: brokenMap.get(fieldPortId(node!.id, field.id))?.has(ref) }"
            >
              <span>{{ describePort(ref) }}</span>
              <button class="mini" @click="store.unlink(fieldPortId(node!.id, field.id), ref)">断开</button>
            </div>
            <div v-if="(field.sources ?? []).length === 0" class="warn">暂无来源，需在图中连线修复</div>
          </div>
        </div>
      </section>

      <section v-else>
        <div class="section-head">
          <h4>字段转换映射（{{ node!.mappings.length }}）</h4>
          <button @click="store.addMapping(node!)">+ 映射</button>
        </div>
        <div v-for="mapping in node!.mappings" :key="mapping.id" class="row-card">
          <div class="row-line">
            <input v-model="mapping.name" />
            <input v-model="mapping.type" class="type-input" />
            <button class="mini danger" @click="store.removeMapping(node!, mapping.id)">×</button>
          </div>
          <div class="refs">
            <div class="refs-title">输入来源（{{ mapping.inputFieldIds.length }}）</div>
            <div
              v-for="ref in mapping.inputFieldIds"
              :key="ref"
              class="ref-chip"
              :class="{ broken: brokenMap.get(transformInPortId(node!.id, mapping.id))?.has(ref) }"
            >
              <span>{{ describePort(ref) }}</span>
              <button class="mini" @click="store.unlink(transformInPortId(node!.id, mapping.id), ref)">断开</button>
            </div>
            <div v-if="mapping.inputFieldIds.length === 0" class="warn">无输入来源</div>

            <div class="refs-title">输出目标（{{ mapping.outputFieldIds.length }}）</div>
            <div
              v-for="ref in mapping.outputFieldIds"
              :key="ref"
              class="ref-chip"
              :class="{ broken: brokenMap.get(transformOutPortId(node!.id, mapping.id))?.has(ref) }"
            >
              <span>{{ describePort(ref) }}</span>
              <button class="mini" @click="store.unlink(transformOutPortId(node!.id, mapping.id), ref)">断开</button>
            </div>
            <div v-if="mapping.outputFieldIds.length === 0" class="warn">无输出目标</div>
          </div>
        </div>
      </section>
    </template>
  </aside>
</template>

<style scoped>
.inspector {
  width: 320px;
  min-width: 320px;
  background: var(--panel);
  border-left: 1px solid var(--border);
  overflow-y: auto;
  padding: 14px;
  display: flex;
  flex-direction: column;
  gap: 12px;
}
.placeholder h3 {
  margin: 0 0 8px;
  font-size: 14px;
}
.placeholder p {
  font-size: 12px;
  color: var(--muted);
  line-height: 1.6;
}
.placeholder .tip {
  color: var(--text);
  background: rgba(91, 141, 239, 0.12);
  padding: 8px;
  border-radius: 6px;
}
.inspector-head {
  display: flex;
  align-items: center;
  justify-content: space-between;
}
.badge {
  font-size: 11px;
  padding: 3px 8px;
  border-radius: 999px;
  background: rgba(168, 117, 255, 0.2);
  color: var(--text);
}
button {
  border: 1px solid var(--border);
  background: var(--bg);
  color: var(--text);
  border-radius: 5px;
  padding: 4px 8px;
  font-size: 12px;
  cursor: pointer;
}
button:hover {
  border-color: var(--accent);
}
button.danger {
  color: var(--danger);
  border-color: rgba(235, 87, 87, 0.5);
}
.field-block {
  display: flex;
  flex-direction: column;
  gap: 4px;
  font-size: 12px;
  color: var(--muted);
}
input {
  background: var(--bg);
  border: 1px solid var(--border);
  border-radius: 5px;
  color: var(--text);
  padding: 6px 8px;
  font-size: 12px;
  min-width: 0;
}
.section-head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  margin: 8px 0;
}
.section-head h4 {
  margin: 0;
  font-size: 13px;
}
.row-card {
  border: 1px solid var(--border);
  border-radius: 8px;
  padding: 8px;
  margin-bottom: 8px;
  display: flex;
  flex-direction: column;
  gap: 8px;
}
.row-line {
  display: flex;
  gap: 6px;
}
.row-line input {
  flex: 1;
}
.row-line .type-input {
  flex: 0.7;
}
.mini {
  padding: 2px 7px;
}
.refs-title {
  font-size: 11px;
  color: var(--muted);
  margin: 4px 0;
}
.ref-chip {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 6px;
  background: var(--bg);
  border: 1px solid var(--border);
  border-radius: 6px;
  padding: 4px 6px;
  margin-bottom: 4px;
  font-size: 11px;
}
.ref-chip.broken {
  border-color: var(--danger);
  color: var(--danger);
}
.warn {
  font-size: 11px;
  color: #d99a2b;
}
</style>
