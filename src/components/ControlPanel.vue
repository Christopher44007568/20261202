<script setup>
import { computed } from 'vue'

const props = defineProps({
  map: { type: Object, required: true },
  closedHallIds: { type: Object, required: true },
  startId: { type: String, required: true },
  endId: { type: String, required: true },
  mainPath: { type: Object, default: null },
  altPaths: { type: Array, default: () => [] },
  bottlenecks: { type: Array, default: () => [] },
  breakpoints: { type: Array, default: () => [] },
  unreachableExhibits: { type: Array, default: () => [] }
})
const emit = defineEmits(['toggle-hall', 'update:startId', 'update:endId'])

const hallName = id => props.map.halls.find(h => h.id === id)?.name ?? id
const routeName = a => `${hallName(a.from)} → ${hallName(a.to)}`

const mainSteps = computed(() => {
  if (!props.mainPath) return []
  return props.mainPath.arcs.map(a => ({
    text: routeName(a),
    detail: `${a.durationMin} 分钟 · 容量 ${a.capacity} 人/分`,
    bottleneck: props.bottlenecks.some(b => b.id === a.id)
  }))
})
</script>

<template>
  <aside class="panel">
    <section>
      <h3>起终点</h3>
      <label>起点
        <select :value="startId" @change="emit('update:startId', $event.target.value)">
          <option v-for="h in map.halls" :key="h.id" :value="h.id">{{ h.name }}</option>
        </select>
      </label>
      <label>终点
        <select :value="endId" @change="emit('update:endId', $event.target.value)">
          <option v-for="h in map.halls" :key="h.id" :value="h.id">{{ h.name }}</option>
        </select>
      </label>
    </section>

    <section>
      <h3>展厅开关</h3>
      <div v-for="h in map.halls" :key="h.id" class="hall-row">
        <span :class="{ off: closedHallIds.has(h.id) }">{{ h.name }}</span>
        <button @click="emit('toggle-hall', h.id)">
          {{ closedHallIds.has(h.id) ? '重新开放' : '关闭' }}
        </button>
      </div>
    </section>

    <section>
      <h3>主路径</h3>
      <p v-if="!mainPath" class="warn">当前无可通行路径，请检查断点。</p>
      <template v-else>
        <p class="summary">全程 {{ mainPath.cost }} 分钟 · {{ mainPath.nodes.length }} 个节点</p>
        <ol>
          <li v-for="(s, i) in mainSteps" :key="i" :class="{ bn: s.bottleneck }">
            {{ s.text }} <small>{{ s.detail }}</small>
            <strong v-if="s.bottleneck">瓶颈</strong>
          </li>
        </ol>
      </template>
    </section>

    <section>
      <h3>替代路径（{{ altPaths.length }}）</h3>
      <p v-if="!altPaths.length" class="muted">暂无替代路径</p>
      <div v-for="(p, i) in altPaths" :key="i" class="alt">
        <span>方案 {{ i + 2 }}：{{ p.nodes.map(hallName).join(' → ') }}</span>
        <small>{{ p.cost }} 分钟</small>
      </div>
    </section>

    <section>
      <h3>瓶颈与断点</h3>
      <p v-if="bottlenecks.length" class="warn">
        瓶颈路段：{{ bottlenecks.map(routeName).join('、') }}
        （容量 {{ bottlenecks[0].capacity }} 人/分）
      </p>
      <p v-if="breakpoints.length" class="warn">
        断点展厅：{{ breakpoints.map(hallName).join('、') }}
      </p>
      <p v-if="unreachableExhibits.length" class="muted">
        受影响展项：{{ unreachableExhibits.map(e => e.name).join('、') }}
      </p>
      <p v-if="!bottlenecks.length && !breakpoints.length" class="ok">动线健康，无瓶颈与断点。</p>
    </section>
  </aside>
</template>

<style scoped>
.panel { width: 320px; flex-shrink: 0; overflow-y: auto; }
section { background: #fff; border-radius: 10px; padding: 12px 14px; margin-bottom: 12px; box-shadow: 0 1px 4px rgba(30,45,70,.08); }
h3 { margin: 0 0 8px; font-size: 14px; color: #22314a; }
label { display: flex; justify-content: space-between; align-items: center; gap: 8px; margin-bottom: 6px; font-size: 13px; }
select { flex: 1; padding: 4px; }
.hall-row { display: flex; justify-content: space-between; align-items: center; padding: 3px 0; font-size: 13px; }
.hall-row .off { color: #9aa1ad; text-decoration: line-through; }
button { font-size: 12px; padding: 2px 10px; border: 1px solid #4a6fa5; background: #fff; color: #4a6fa5; border-radius: 6px; cursor: pointer; }
button:hover { background: #4a6fa5; color: #fff; }
.summary { font-size: 13px; color: #1f9d55; margin: 4px 0; }
ol { margin: 4px 0 0; padding-left: 20px; font-size: 13px; }
li.bn { color: #d63031; }
li strong { margin-left: 6px; font-size: 11px; background: #d63031; color: #fff; border-radius: 4px; padding: 0 5px; }
small { color: #7a828f; margin-left: 4px; }
.alt { display: flex; justify-content: space-between; font-size: 12px; padding: 3px 0; color: #8a5a00; }
.warn { color: #d63031; font-size: 13px; margin: 4px 0; }
.ok { color: #1f9d55; font-size: 13px; margin: 4px 0; }
.muted { color: #7a828f; font-size: 12px; margin: 4px 0; }
</style>
