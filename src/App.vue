<script setup>
import { computed, onBeforeUnmount, ref } from 'vue'
import ArgumentCanvas from './components/ArgumentCanvas.vue'
import IconGlyph from './components/IconGlyph.vue'
import NodeInspector from './components/NodeInspector.vue'
import ReviewPanel from './components/ReviewPanel.vue'
import { useArgumentWorkspace } from './composables/useArgumentWorkspace'
import { NODE_TYPES, RELATION_TYPES } from './data/seed'
import {
  analyzeArgument,
  createId,
  getNodeType,
  getRelationType,
} from './lib/argumentGraph'

const workspace = useArgumentWorkspace()
const {
  nodes,
  relations,
  filters,
  canUndo,
  canRedo,
  undoLabel,
  lastSavedAt,
} = workspace

const selectedNodeId = ref('')
const selectedRelationId = ref('')
const panelTab = ref('review')
const activeEditKey = ref('')
const toast = ref(null)
const batchMode = ref(false)
const batchStage = ref('sources')
const batchSourceIds = ref([])
const batchTargetId = ref('')
const batchKind = ref('support')
const canvasRef = ref(null)
let toastTimer
let batchReturnTargetId = ''

const analysis = computed(() => analyzeArgument(nodes.value, relations.value))
const selectedNode = computed(
  () => nodes.value.find((node) => node.id === selectedNodeId.value) || null,
)
const selectedRelation = computed(
  () => relations.value.find((relation) => relation.id === selectedRelationId.value) || null,
)
const nodeMap = computed(() =>
  Object.fromEntries(nodes.value.map((node) => [node.id, node])),
)
const selectedAssessment = computed(
  () => analysis.value.assessments[selectedNodeId.value] || null,
)
const batchTarget = computed(
  () => nodes.value.find((node) => node.id === batchTargetId.value) || null,
)
const batchNewCount = computed(() => {
  if (!batchTargetId.value) return 0
  return batchSourceIds.value.filter(
    (sourceId) =>
      sourceId !== batchTargetId.value &&
      !relations.value.some(
        (relation) =>
          relation.from === sourceId &&
          relation.to === batchTargetId.value &&
          relation.kind === batchKind.value,
      ),
  ).length
})
const savedTime = computed(() =>
  lastSavedAt.value.toLocaleTimeString('zh-CN', {
    hour: '2-digit',
    minute: '2-digit',
    hour12: false,
  }),
)
const relationCounts = computed(() => ({
  all: relations.value.length,
  support: relations.value.filter((relation) => relation.kind === 'support').length,
  weaken: relations.value.filter((relation) => relation.kind === 'weaken').length,
}))
const viewMeta = computed(() => {
  if (filters.value.view === 'unsupported') {
    return {
      label: '未支持主张',
      count: analysis.value.unsupportedClaims.length,
      hint: '只突出缺少直接支持的主张',
    }
  }
  if (filters.value.view === 'rebutted') {
    return {
      label: '被反驳链',
      count: analysis.value.rebuttedChains.length,
      hint: '沿削弱关系追踪到受影响结论',
    }
  }
  return null
})

function notify(message, tone = 'default') {
  window.clearTimeout(toastTimer)
  toast.value = { message, tone }
  toastTimer = window.setTimeout(() => {
    toast.value = null
  }, 3600)
}

function selectNode(node) {
  selectedNodeId.value = node.id
  selectedRelationId.value = ''
  panelTab.value = 'properties'
  activeEditKey.value = ''
}

function selectRelation(relation) {
  selectedRelationId.value = relation.id
  selectedNodeId.value = ''
  panelTab.value = 'properties'
  activeEditKey.value = ''
}

function clearSelection() {
  if (batchMode.value) return
  selectedNodeId.value = ''
  selectedRelationId.value = ''
  if (panelTab.value === 'properties') panelTab.value = 'review'
}

function setView(view) {
  filters.value.view = view
  if (view !== 'all') panelTab.value = 'review'
}

function addNode(type) {
  const node = workspace.addNode(type)
  selectNode(node)
  notify(`已添加${getNodeType(type).label}节点`)
}

function beginEdit(key) {
  if (activeEditKey.value === key) return
  workspace.capture('编辑属性')
  activeEditKey.value = key
}

function updateNode({ id, field, value }) {
  const node = nodes.value.find((item) => item.id === id)
  if (!node) return
  if (field === 'type') workspace.capture('切换节点类型')
  node[field] = value
}

function updateRelation({ id, field, value }) {
  const relation = relations.value.find((item) => item.id === id)
  if (!relation) return
  if (field === 'kind') workspace.capture('修改关系类型')
  relation[field] = value
}

function deleteNode(nodeId) {
  const node = nodes.value.find((item) => item.id === nodeId)
  if (!node) return
  const before = analysis.value.assessments
  workspace.capture(`删除${getNodeType(node.type).label}`)
  const removedRelations = workspace.removeNode(nodeId)
  const afterAnalysis = analyzeArgument(nodes.value, relations.value)
  const changedClaims = nodes.value
    .filter((item) => item.type === 'claim')
    .filter((item) => before[item.id]?.status !== afterAnalysis.assessments[item.id]?.status)

  selectedNodeId.value = ''
  selectedRelationId.value = ''
  panelTab.value = 'review'
  activeEditKey.value = ''

  if (changedClaims.length) {
    const impact = changedClaims
      .slice(0, 2)
      .map(
        (claim) =>
          `${claim.title} → ${afterAnalysis.assessments[claim.id]?.label}`,
      )
      .join('；')
    notify(
      `已删除${getNodeType(node.type).label}“${node.title}”，移除 ${removedRelations} 条关系。${impact}`,
      'impact',
    )
  } else {
    notify(`已删除${getNodeType(node.type).label}“${node.title}”，移除 ${removedRelations} 条关系`)
  }
}

function deleteRelation(relationId) {
  const relation = relations.value.find((item) => item.id === relationId)
  if (!relation) return
  workspace.capture('删除关系')
  workspace.removeRelation(relationId)
  selectedRelationId.value = ''
  panelTab.value = 'review'
  notify(`已删除${getRelationType(relation.kind).label}关系`)
}

function undo() {
  const label = workspace.undo()
  if (!label) return
  selectedNodeId.value = ''
  selectedRelationId.value = ''
  panelTab.value = 'review'
  activeEditKey.value = ''
  cancelBatch(false)
  notify(`已撤销：${label}`, 'undo')
}

function redo() {
  const label = workspace.redo()
  if (!label) return
  selectedNodeId.value = ''
  selectedRelationId.value = ''
  panelTab.value = 'review'
  activeEditKey.value = ''
  cancelBatch(false)
  notify(`已重做：${label}`)
}

function moveNode({ id, x, y }) {
  const node = nodes.value.find((item) => item.id === id)
  if (!node) return
  node.x = x
  node.y = y
}

function startBatch() {
  batchReturnTargetId = selectedNodeId.value
  batchMode.value = true
  batchStage.value = 'sources'
  batchSourceIds.value = []
  batchTargetId.value = ''
  selectedNodeId.value = ''
  selectedRelationId.value = ''
  panelTab.value = 'review'
}

function cancelBatch(showToast = true) {
  if (!batchMode.value) return
  batchMode.value = false
  batchStage.value = 'sources'
  batchSourceIds.value = []
  batchTargetId.value = ''
  if (showToast) notify('已退出批量连线')
  if (batchReturnTargetId && nodes.value.some((node) => node.id === batchReturnTargetId)) {
    selectedNodeId.value = batchReturnTargetId
  }
  batchReturnTargetId = ''
}

function handleBatchNodeClick(node) {
  if (batchStage.value === 'sources') {
    const index = batchSourceIds.value.indexOf(node.id)
    if (index >= 0) batchSourceIds.value.splice(index, 1)
    else batchSourceIds.value.push(node.id)
    return
  }
  if (batchSourceIds.value.includes(node.id)) {
    notify('目标节点不能同时作为来源')
    return
  }
  batchTargetId.value = node.id
}

function confirmBatchTarget() {
  if (!batchSourceIds.value.length) {
    notify('请至少选择一个来源节点')
    return
  }
  batchStage.value = 'target'
  batchTargetId.value = ''
}

function returnToSources() {
  batchStage.value = 'sources'
  batchTargetId.value = ''
}

function createBatchRelations() {
  if (!batchTargetId.value || !batchNewCount.value) return
  const relationsToAdd = batchSourceIds.value
    .filter((sourceId) => sourceId !== batchTargetId.value)
    .filter(
      (sourceId) =>
        !relations.value.some(
          (relation) =>
            relation.from === sourceId &&
            relation.to === batchTargetId.value &&
            relation.kind === batchKind.value,
        ),
    )
    .map((sourceId) => ({
      id: createId('rel'),
      from: sourceId,
      to: batchTargetId.value,
      kind: batchKind.value,
      note: '',
    }))

  workspace.capture(`批量连线 ${relationsToAdd.length} 条`)
  workspace.addRelations(relationsToAdd)
  const targetTitle = batchTarget.value?.title
  batchMode.value = false
  batchStage.value = 'sources'
  batchSourceIds.value = []
  batchTargetId.value = ''
  batchReturnTargetId = ''
  panelTab.value = 'review'
  notify(
    `已创建 ${relationsToAdd.length} 条${getRelationType(batchKind.value).label}关系 → ${targetTitle}`,
    'success',
  )
}

function exportWorkspace() {
  const payload = {
    title: '滨河夜骑网络论证结构',
    exportedAt: new Date().toISOString(),
    nodes: nodes.value,
    relations: relations.value,
    view: filters.value,
  }
  const blob = new Blob([JSON.stringify(payload, null, 2)], { type: 'application/json' })
  const url = URL.createObjectURL(blob)
  const anchor = document.createElement('a')
  anchor.href = url
  anchor.download = 'argument-atlas.json'
  anchor.click()
  URL.revokeObjectURL(url)
  notify('论证结构已导出为 JSON', 'success')
}

function restoreExample() {
  workspace.restoreSeed()
  selectedNodeId.value = ''
  selectedRelationId.value = ''
  panelTab.value = 'review'
  notify('示例论证已恢复', 'success')
}

onBeforeUnmount(() => {
  window.clearTimeout(toastTimer)
})
</script>

<template>
  <div class="app-shell">
    <header class="topbar">
      <div class="brand">
        <div class="brand-mark"><IconGlyph name="chain" :size="21" /></div>
        <div class="brand-copy">
          <strong>论证图谱</strong>
          <span>ARGUMENT ATLAS</span>
        </div>
      </div>

      <div class="project-identity">
        <span class="project-kicker">当前论证</span>
        <button type="button" class="project-name">
          滨河夜骑网络
          <span>v2</span>
          <IconGlyph name="chevron" :size="13" />
        </button>
      </div>

      <div class="top-actions">
        <span class="save-state"><i></i>已保存 {{ savedTime }}</span>
        <div class="history-actions">
          <button
            type="button"
            class="icon-button"
            :disabled="!canUndo"
            :title="canUndo ? `撤销：${undoLabel}` : '没有可撤销的操作'"
            aria-label="撤销"
            @click="undo"
          >
            <IconGlyph name="undo" :size="17" />
          </button>
          <button
            type="button"
            class="icon-button"
            :disabled="!canRedo"
            title="重做"
            aria-label="重做"
            @click="redo"
          >
            <IconGlyph name="redo" :size="17" />
          </button>
        </div>
        <button type="button" class="export-button" @click="exportWorkspace">
          <IconGlyph name="download" :size="15" />
          导出
        </button>
        <span class="avatar">林</span>
      </div>
    </header>

    <div class="workspace">
      <aside class="left-rail">
        <div class="rail-scroll">
          <section class="rail-section build-section">
            <div class="section-heading">
              <span class="eyebrow">BUILD</span>
              <h2>构件库</h2>
            </div>
            <p class="section-copy">单击添加节点，然后在属性面板中补充论证内容。</p>
            <div class="node-library">
              <button
                v-for="[key, meta] in Object.entries(NODE_TYPES)"
                :key="key"
                type="button"
                :class="`library-${key}`"
                @click="addNode(key)"
              >
                <span class="library-icon">{{ meta.short }}</span>
                <span>
                  <strong>{{ meta.label }}</strong>
                  <small>{{ meta.hint }}</small>
                </span>
                <IconGlyph name="plus" :size="15" />
              </button>
            </div>
          </section>

          <section class="rail-section">
            <div class="section-heading inline">
              <div>
                <span class="eyebrow">RELATIONS</span>
                <h2>关系筛选</h2>
              </div>
              <button
                v-if="filters.relation !== 'all'"
                type="button"
                class="text-reset"
                @click="filters.relation = 'all'"
              >
                重置
              </button>
            </div>
            <div class="relation-filter">
              <button
                v-for="item in [
                  { key: 'all', label: '全部' },
                  { key: 'support', label: '支持' },
                  { key: 'weaken', label: '削弱' },
                ]"
                :key="item.key"
                type="button"
                :class="[`filter-${item.key}`, { active: filters.relation === item.key }]"
                @click="filters.relation = item.key"
              >
                <i></i>{{ item.label }}<span>{{ relationCounts[item.key] }}</span>
              </button>
            </div>
          </section>

          <section class="rail-section">
            <div class="section-heading">
              <span class="eyebrow">LENS</span>
              <h2>结构视图</h2>
            </div>
            <div class="view-filter">
              <button
                type="button"
                :class="{ active: filters.view === 'all' }"
                @click="setView('all')"
              >
                <span class="view-icon all"><IconGlyph name="inspect" :size="15" /></span>
                <span><strong>全部结构</strong><small>查看完整论证图</small></span>
                <IconGlyph name="chevron" :size="14" />
              </button>
              <button
                type="button"
                :class="{ active: filters.view === 'unsupported' }"
                @click="setView('unsupported')"
              >
                <span class="view-icon warning"><IconGlyph name="alert" :size="15" /></span>
                <span><strong>未支持主张</strong><small>缺少直接支持</small></span>
                <b>{{ analysis.counts.unsupported }}</b>
              </button>
              <button
                type="button"
                :class="{ active: filters.view === 'rebutted' }"
                @click="setView('rebutted')"
              >
                <span class="view-icon danger"><IconGlyph name="chain" :size="15" /></span>
                <span><strong>被反驳链</strong><small>追踪削弱传播</small></span>
                <b>{{ analysis.counts.chains }}</b>
              </button>
            </div>
          </section>

          <section class="rail-section canvas-stats">
            <div>
              <strong>{{ analysis.counts.nodes }}</strong>
              <span>节点</span>
            </div>
            <i></i>
            <div>
              <strong>{{ analysis.counts.relations }}</strong>
              <span>关系</span>
            </div>
            <i></i>
            <div>
              <strong>{{ analysis.counts.support }}</strong>
              <span>支持</span>
            </div>
          </section>
        </div>

        <div class="rail-footer">
          <div class="storage-note">
            <span class="storage-icon"><IconGlyph name="check" :size="13" /></span>
            <span><strong>本地草稿</strong><small>浏览器自动保存</small></span>
          </div>
          <button type="button" class="restore-link" @click="restoreExample">恢复示例</button>
        </div>
      </aside>

      <main class="canvas-column">
        <div class="canvas-toolbar">
          <div class="canvas-title">
            <span class="eyebrow">ARGUMENT MAP</span>
            <div>
              <h1>滨河夜骑网络 · 结构画布</h1>
              <span>{{ analysis.counts.nodes }} 个节点 / {{ analysis.counts.relations }} 条关系</span>
            </div>
          </div>
          <div class="canvas-actions">
            <div class="live-pill"><i></i>状态实时计算</div>
            <button
              type="button"
              class="batch-button"
              :class="{ active: batchMode }"
              @click="batchMode ? cancelBatch() : startBatch()"
            >
              <IconGlyph name="link" :size="16" />
              {{ batchMode ? '退出连线' : '批量连线' }}
            </button>
          </div>
        </div>

        <div v-if="viewMeta" class="view-ribbon">
          <IconGlyph :name="filters.view === 'unsupported' ? 'alert' : 'chain'" :size="16" />
          <div>
            <strong>正在查看：{{ viewMeta.label }} · {{ viewMeta.count }}</strong>
            <span>{{ viewMeta.hint }}</span>
          </div>
          <button type="button" @click="setView('all')">
            <IconGlyph name="close" :size="15" />
            退出聚焦
          </button>
        </div>

        <div class="canvas-frame">
          <ArgumentCanvas
            ref="canvasRef"
            :nodes="nodes"
            :relations="relations"
            :analysis="analysis"
            :filters="filters"
            :selected-node-id="selectedNodeId"
            :selected-relation-id="selectedRelationId"
            :batch-mode="batchMode"
            :batch-stage="batchStage"
            :batch-source-ids="batchSourceIds"
            :batch-target-id="batchTargetId"
            :batch-kind="batchKind"
            @select-node="selectNode"
            @select-relation="selectRelation"
            @clear-selection="clearSelection"
            @move-node="moveNode"
            @drag-start="workspace.capture('移动节点')"
            @batch-node-click="handleBatchNodeClick"
          />

          <Transition name="dock">
            <div v-if="batchMode" class="batch-dock">
              <div class="batch-head">
                <span class="batch-symbol"><IconGlyph name="link" :size="17" /></span>
                <div>
                  <strong>批量连线</strong>
                  <span>{{ batchStage === 'sources' ? '步骤 1 / 2 · 选择来源' : '步骤 2 / 2 · 选择目标' }}</span>
                </div>
                <button type="button" class="icon-button" aria-label="取消批量连线" @click="cancelBatch()">
                  <IconGlyph name="close" :size="16" />
                </button>
              </div>

              <template v-if="batchStage === 'sources'">
                <div class="batch-source-area">
                  <div v-if="batchSourceIds.length" class="source-chips">
                    <button
                      v-for="sourceId in batchSourceIds"
                      :key="sourceId"
                      type="button"
                      @click="handleBatchNodeClick(nodeMap[sourceId])"
                    >
                      <span>{{ getNodeType(nodeMap[sourceId].type).short }}</span>
                      {{ nodeMap[sourceId].title }}
                      <IconGlyph name="close" :size="12" />
                    </button>
                  </div>
                  <p v-else>点击画布中的节点添加来源，可多选。</p>
                </div>
                <div class="batch-foot">
                  <span class="selection-count">已选 <b>{{ batchSourceIds.length }}</b> 个来源</span>
                  <button type="button" class="secondary-button" @click="cancelBatch()">取消</button>
                  <button
                    type="button"
                    class="primary-button"
                    :disabled="!batchSourceIds.length"
                    @click="confirmBatchTarget"
                  >
                    下一步：选择目标
                    <IconGlyph name="arrow-right" :size="15" />
                  </button>
                </div>
              </template>

              <template v-else>
                <div class="batch-route">
                  <div class="batch-route-sources">
                    <span>{{ batchSourceIds.length }}</span>
                    <p>个来源节点</p>
                  </div>
                  <div class="batch-arrow">
                    <span :class="`arrow-${batchKind}`">{{ batchKind === 'support' ? '+' : '−' }}</span>
                    <IconGlyph name="arrow-right" :size="22" />
                  </div>
                  <div class="batch-route-target" :class="{ empty: !batchTarget }">
                    <strong>{{ batchTarget?.title || '点击目标节点' }}</strong>
                    <p>{{ batchTarget ? getNodeType(batchTarget.type).label : '在画布中选择结论' }}</p>
                  </div>
                </div>
                <div class="batch-foot">
                  <div class="batch-kind">
                    <button
                      v-for="[key, meta] in Object.entries(RELATION_TYPES)"
                      :key="key"
                      type="button"
                      :class="[`kind-${key}`, { active: batchKind === key }]"
                      @click="batchKind = key"
                    >
                      {{ key === 'support' ? '+' : '−' }} {{ meta.label }}
                    </button>
                  </div>
                  <button type="button" class="secondary-button" @click="returnToSources">返回</button>
                  <button
                    type="button"
                    class="primary-button"
                    :disabled="!batchNewCount"
                    @click="createBatchRelations"
                  >
                    创建 {{ batchNewCount }} 条关系
                  </button>
                </div>
              </template>
            </div>
          </Transition>

          <Transition name="toast">
            <div v-if="toast" class="toast" :class="`toast-${toast.tone}`" role="status">
              <span class="toast-icon">
                <IconGlyph :name="toast.tone === 'impact' ? 'alert' : toast.tone === 'undo' ? 'undo' : 'check'" :size="15" />
              </span>
              <p>{{ toast.message }}</p>
            </div>
          </Transition>
        </div>
      </main>

      <aside class="right-rail">
        <div class="panel-tabs">
          <button
            type="button"
            :class="{ active: panelTab === 'review' }"
            @click="panelTab = 'review'"
          >
            结构检查
            <span v-if="analysis.counts.unsupported">{{ analysis.counts.unsupported }}</span>
          </button>
          <button
            type="button"
            :class="{ active: panelTab === 'properties' }"
            @click="panelTab = 'properties'"
          >
            节点属性
          </button>
        </div>

        <div class="right-content">
          <ReviewPanel
            v-if="panelTab === 'review'"
            :nodes="nodes"
            :relations="relations"
            :analysis="analysis"
            :filters="filters"
            @select-node="selectNode"
            @set-view="setView"
          />
          <NodeInspector
            v-else-if="selectedNode || selectedRelation"
            :node="selectedNode"
            :relation="selectedRelation"
            :relations="relations"
            :node-map="nodeMap"
            :assessment="selectedAssessment"
            @update-node="updateNode"
            @update-relation="updateRelation"
            @delete-node="deleteNode"
            @delete-relation="deleteRelation"
            @select-relation="selectRelation"
            @edit-start="beginEdit"
            @close="panelTab = 'review'"
          />
          <div v-else class="empty-inspector">
            <span><IconGlyph name="cursor" :size="21" /></span>
            <h2>选择一个节点</h2>
            <p>在画布中点击节点或关系，即可查看并编辑属性。</p>
          </div>
        </div>
      </aside>
    </div>
  </div>
</template>
