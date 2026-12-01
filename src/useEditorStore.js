import { computed, reactive, ref, watch } from 'vue'
import {
  createEdge,
  createNode,
  EDGE_TYPES,
  NODE_TYPES
} from './engine/model.js'
import { analyzeGraph } from './engine/analysis.js'
import { createSimState, simulateAction } from './engine/simulator.js'
import {
  buildDrawerGraph,
  buildNestedModalGraph,
  buildNormalPageGraph
} from './engine/sampleGraphs.js'
import {
  clearDraft,
  deleteSnapshot as removeSnapshot,
  listSnapshots,
  loadDraft,
  loadSnapshot,
  saveDraft,
  saveSnapshot
} from './engine/storage.js'

const builders = [buildNormalPageGraph, buildNestedModalGraph, buildDrawerGraph]

function cloneGraph(graph) {
  return JSON.parse(JSON.stringify(graph))
}

export function useEditorStore() {
  const samples = [
    { name: '普通页面', desc: '重复 Tab 路径、不可达横幅、自环焦点陷阱', build: buildNormalPageGraph },
    { name: '嵌套弹窗', desc: '二层弹窗缺少返回边、孤立不可达弹窗', build: buildNestedModalGraph },
    { name: '侧边抽屉', desc: '抽屉内弹窗自环陷阱、不可达弹窗', build: buildDrawerGraph }
  ]

  const restored = loadDraft()
  const graph = reactive(restored || buildNormalPageGraph())
  const activeSample = ref(restored ? '' : '普通页面')
  const selectedNodeId = ref(null)
  const selectedEdgeId = ref(null)
  const edgeDraft = reactive({ sourceId: null, targetId: null, type: 'tab' })
  const sim = reactive(createSimState(graph))
  const replayIndex = ref(0)
  const isReplaying = ref(false)
  const snapshots = ref(listSnapshots())
  const toast = ref('')

  let toastTimer = null
  function showToast(message) {
    toast.value = message
    clearTimeout(toastTimer)
    toastTimer = setTimeout(() => {
      toast.value = ''
    }, 2200)
  }

  const report = computed(() => analyzeGraph(graph))
  const nodeById = computed(() => new Map(graph.nodes.map((node) => [node.id, node])))

  const currentNode = computed(() => nodeById.value.get(sim.currentId) || null)

  watch(
    graph,
    () => {
      saveDraft(graph)
      if (!graph.nodes.some((node) => node.id === sim.currentId)) {
        sim.currentId = graph.entryNodeId
      }
    },
    { deep: true }
  )

  function loadSample(builder) {
    const fresh = builder()
    Object.keys(graph).forEach((key) => delete graph[key])
    Object.assign(graph, fresh)
    activeSample.value = fresh.name
    resetSimulation()
    selectedNodeId.value = null
    selectedEdgeId.value = null
    edgeDraft.sourceId = null
    edgeDraft.targetId = null
  }

  function addNode(type) {
    const node = createNode({
      label: `${type === 'region' ? '区域' : type === 'modal' ? '弹窗' : type === 'drawer' ? '抽屉' : '控件'} ${graph.nodes.length + 1}`,
      type,
      x: 120 + (graph.nodes.length % 6) * 30,
      y: 120 + (graph.nodes.length % 6) * 26
    })
    graph.nodes.push(node)
    selectedNodeId.value = node.id
    selectedEdgeId.value = null
  }

  function updateNode(nodeId, patch) {
    const node = nodeById.value.get(nodeId)
    if (node) Object.assign(node, patch)
  }

  function deleteNode(nodeId) {
    graph.nodes = graph.nodes.filter((node) => node.id !== nodeId)
    graph.edges = graph.edges.filter(
      (edge) => edge.source !== nodeId && edge.target !== nodeId
    )
    if (graph.entryNodeId === nodeId) graph.entryNodeId = graph.nodes[0]?.id || null
    if (selectedNodeId.value === nodeId) selectedNodeId.value = null
    if (edgeDraft.sourceId === nodeId) edgeDraft.sourceId = null
    if (edgeDraft.targetId === nodeId) edgeDraft.targetId = null
  }

  function addEdge() {
    if (!edgeDraft.sourceId || !edgeDraft.targetId) {
      showToast('请先选择起点和终点节点')
      return
    }
    const edge = createEdge({
      source: edgeDraft.sourceId,
      target: edgeDraft.targetId,
      type: edgeDraft.type
    })
    graph.edges.push(edge)
    selectedEdgeId.value = edge.id
    showToast(`已添加 ${edge.type} 连线`)
  }

  function deleteEdge(edgeId) {
    graph.edges = graph.edges.filter((edge) => edge.id !== edgeId)
    if (selectedEdgeId.value === edgeId) selectedEdgeId.value = null
    showToast('连线已删除，受影响路径已重新标记')
  }

  function setEntry(nodeId) {
    graph.entryNodeId = nodeId
    resetSimulation()
  }

  function runAction(action) {
    if (isReplaying.value) return
    const record = simulateAction(graph, sim, action)
    replayIndex.value = sim.steps.length - 1
    if (record?.warning) showToast(record.warning)
  }

  function resetSimulation() {
    const fresh = createSimState(graph)
    sim.currentId = fresh.currentId
    sim.openLayers = fresh.openLayers
    sim.openers = fresh.openers
    sim.steps = fresh.steps
    replayIndex.value = 0
    isReplaying.value = false
  }

  const replayStep = computed(() => sim.steps[replayIndex.value] || null)

  function replaySeek(index) {
    replayIndex.value = Math.max(0, Math.min(index, sim.steps.length - 1))
  }

  let replayTimer = null
  function replayPlay() {
    if (sim.steps.length <= 1) {
      showToast('请先进行键盘模拟，再回放')
      return
    }
    if (isReplaying.value) return
    isReplaying.value = true
    if (replayIndex.value >= sim.steps.length - 1) replayIndex.value = 0
    replayTimer = setInterval(() => {
      if (replayIndex.value >= sim.steps.length - 1) {
        replayPause()
        return
      }
      replayIndex.value += 1
    }, 700)
  }

  function replayPause() {
    isReplaying.value = false
    clearInterval(replayTimer)
  }

  function replayStop() {
    replayPause()
    replayIndex.value = 0
  }

  function takeSnapshot(note) {
    const snapshot = saveSnapshot(cloneGraph(graph), note)
    snapshots.value = listSnapshots()
    showToast(`快照已保存：${snapshot.note}`)
  }

  function applySnapshot(snapshotId) {
    const snapshot = loadSnapshot(snapshotId)
    if (!snapshot) return
    Object.keys(graph).forEach((key) => delete graph[key])
    Object.assign(graph, cloneGraph(snapshot.graph))
    resetSimulation()
    showToast(`已恢复快照：${snapshot.note}`)
  }

  function removeSnapshotById(snapshotId) {
    removeSnapshot(snapshotId)
    snapshots.value = listSnapshots()
  }

  function importGraph(parsed) {
    Object.keys(graph).forEach((key) => delete graph[key])
    Object.assign(graph, cloneGraph(parsed))
    activeSample.value = ''
    clearDraft()
    resetSimulation()
    showToast('布局已导入')
  }

  function selectNode(nodeId) {
    selectedNodeId.value = nodeId
    selectedEdgeId.value = null
  }

  function selectEdge(edgeId) {
    selectedEdgeId.value = edgeId
    selectedNodeId.value = null
  }

  return reactive({
    samples,
    graph,
    report,
    nodeById,
    currentNode,
    activeSample,
    selectedNodeId,
    selectedEdgeId,
    edgeDraft,
    sim,
    replayIndex,
    replayStep,
    isReplaying,
    snapshots,
    toast,
    nodeTypes: NODE_TYPES,
    edgeTypes: EDGE_TYPES,
    loadSample,
    addNode,
    updateNode,
    deleteNode,
    addEdge,
    deleteEdge,
    setEntry,
    runAction,
    resetSimulation,
    replaySeek,
    replayPlay,
    replayPause,
    replayStop,
    takeSnapshot,
    applySnapshot,
    removeSnapshotById,
    importGraph,
    selectNode,
    selectEdge,
    showToast
  })
}
