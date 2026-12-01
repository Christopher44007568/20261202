<script setup>
import { computed } from 'vue'
import { EDGE_LABELS, NODE_LABELS } from '../engine/model.js'

const props = defineProps({
  store: { type: Object, required: true }
})

const selectedNode = computed(
  () => props.store.graph.nodes.find((node) => node.id === props.store.selectedNodeId) || null
)
const selectedEdge = computed(
  () => props.store.graph.edges.find((edge) => edge.id === props.store.selectedEdgeId) || null
)

function nodeLabel(nodeId) {
  return props.store.nodeById.get(nodeId)?.label || nodeId
}

function issueKindLabel(kind) {
  return {
    traps: '焦点陷阱',
    unreachable: '不可达区域',
    duplicates: '重复路径',
    missingBack: '丢失返回点'
  }[kind]
}

const issueViews = computed(() => {
  const report = props.store.report
  const views = []
  report.traps.forEach((issue) =>
    views.push({
      kind: 'traps',
      sev: 'sev-trap',
      title: issueKindLabel('traps'),
      detail: `闭环节点：${issue.label}，无任何出边可逃逸`
    })
  )
  report.unreachable.forEach((issue) =>
    views.push({
      kind: 'unreachable',
      sev: 'sev-unreachable',
      title: issueKindLabel('unreachable'),
      detail: `节点「${nodeLabel(issue.nodeId)}」从入口无法到达`,
      nodeId: issue.nodeId
    })
  )
  report.duplicates.forEach((issue) =>
    views.push({
      kind: 'duplicates',
      sev: 'sev-duplicate',
      title: issueKindLabel('duplicates'),
      detail: `${nodeLabel(issue.source)} → ${nodeLabel(issue.target)} 存在 ${issue.edgeIds.length} 条相同的 ${EDGE_LABELS[issue.type]} 边`
    })
  )
  report.missingBack.forEach((issue) =>
    views.push({
      kind: 'missingBack',
      sev: 'sev-missing',
      title: issueKindLabel('missingBack'),
      detail: `进入边 ${nodeLabel(issue.sourceId)} → ${nodeLabel(issue.targetId)} 缺少匹配的返回边，关闭后可能丢失返回点`
    })
  )
  return views
})

function focusIssue(view) {
  if (view.nodeId) props.store.selectNode(view.nodeId)
}
</script>

<template>
  <aside class="panel right">
    <h2>
      检测结果
      <span class="badge-count" :class="{ ok: store.report.issueCount === 0 }">
        {{ store.report.issueCount }}
      </span>
    </h2>
    <p v-if="issueViews.length === 0" class="empty-hint">未发现焦点导航问题。</p>
    <ul v-else class="issue-list">
      <li
        v-for="(view, index) in issueViews"
        :key="index"
        :class="view.sev"
        @click="focusIssue(view)"
      >
        <div class="kind">{{ view.title }}</div>
        <div class="detail">{{ view.detail }}</div>
      </li>
    </ul>

    <h2>节点属性</h2>
    <template v-if="selectedNode">
      <div class="prop-group">
        <label>名称</label>
        <input :value="selectedNode.label"
          @input="store.updateNode(selectedNode.id, { label: $event.target.value })" />
      </div>
      <div class="prop-group">
        <label>类型</label>
        <select :value="selectedNode.type"
          @change="store.updateNode(selectedNode.id, { type: $event.target.value })">
          <option v-for="type in store.nodeTypes" :key="type" :value="type">
            {{ NODE_LABELS[type] }}
          </option>
        </select>
      </div>
      <div class="prop-group" v-if="selectedNode.type === 'control'">
        <label>所属弹层 group（留空表示页面层）</label>
        <input :value="selectedNode.group || ''"
          @input="store.updateNode(selectedNode.id, { group: $event.target.value || null })" />
      </div>
      <div class="btn-row">
        <button
          v-if="selectedNode.type === 'control'"
          @click="store.setEntry(selectedNode.id)"
        >
          设为入口
        </button>
        <button class="danger" @click="store.deleteNode(selectedNode.id)">删除节点</button>
      </div>
    </template>
    <p v-else class="empty-hint">点击画布中的节点查看属性。</p>

    <h2>连线</h2>
    <template v-if="selectedEdge">
      <div class="prop-group">
        <label>类型</label>
        <select :value="selectedEdge.type"
          @change="Object.assign(selectedEdge, { type: $event.target.value })">
          <option v-for="type in store.edgeTypes" :key="type" :value="type">
            {{ EDGE_LABELS[type] }}
          </option>
        </select>
      </div>
      <p class="empty-hint">
        {{ nodeLabel(selectedEdge.source) }} → {{ nodeLabel(selectedEdge.target) }}
      </p>
      <button class="danger" @click="store.deleteEdge(selectedEdge.id)">删除这条边</button>
    </template>
    <template v-else>
      <div class="prop-group">
        <label>起点</label>
        <select v-model="store.edgeDraft.sourceId">
          <option :value="null">请选择节点</option>
          <option v-for="node in store.graph.nodes" :key="node.id" :value="node.id">
            {{ node.label }}
          </option>
        </select>
      </div>
      <div class="prop-group">
        <label>终点</label>
        <select v-model="store.edgeDraft.targetId">
          <option :value="null">请选择节点</option>
          <option v-for="node in store.graph.nodes" :key="node.id" :value="node.id">
            {{ node.label }}
          </option>
        </select>
      </div>
      <div class="prop-group">
        <label>连线类型</label>
        <select v-model="store.edgeDraft.type">
          <option v-for="type in store.edgeTypes" :key="type" :value="type">
            {{ EDGE_LABELS[type] }}
          </option>
        </select>
      </div>
      <button class="primary" @click="store.addEdge()">添加连线</button>
    </template>

    <h2>模拟记录与回放</h2>
    <div class="replay-controls">
      <button class="tiny" @click="store.replaySeek(store.replayIndex - 1)">上一步</button>
      <button class="tiny primary" @click="store.isReplaying ? store.replayPause() : store.replayPlay()">
        {{ store.isReplaying ? '暂停' : '播放' }}
      </button>
      <button class="tiny" @click="store.replaySeek(store.replayIndex + 1)">下一步</button>
      <button class="tiny" @click="store.replayStop()">回到起点</button>
    </div>
    <p class="empty-hint replay-position">
      第 {{ store.replayIndex }} / {{ store.sim.steps.length - 1 }} 步
      <template v-if="store.replayStep?.warning"> — {{ store.replayStep.warning }}</template>
    </p>
    <ul class="step-list">
      <li
        v-for="step in store.sim.steps"
        :key="step.index"
        :class="{
          'replay-current': step.index === store.replayIndex,
          'warn-step': !step.ok
        }"
        @click="store.replaySeek(step.index)"
      >
        <div>
          <span class="idx">#{{ step.index }}</span>{{ step.action }}
          <template v-if="step.toId"> → {{ nodeLabel(step.toId) }}</template>
        </div>
        <div v-if="step.warning" class="warn-text">{{ step.warning }}</div>
      </li>
    </ul>
  </aside>
</template>
