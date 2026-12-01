import { computed, reactive, ref, watch } from 'vue'
import { analyzeGraph } from '../model/diagnostics'
import { runFlow } from '../model/runner'
import { createDiagnosticDemoGraph, createSampleGraph, SAMPLE_VARIABLES } from '../model/samples'
import type {
  FlowEdge,
  FlowGraph,
  FlowNode,
  NodeKind,
  RunResult
} from '../model/types'
import type { VariableValues } from '../model/condition'

const STORAGE_KEY = 'flow-editor-graph-v1'

const state = reactive<FlowGraph>(loadInitialGraph())
const selectedNodeId = ref<string | null>(state.nodes[0]?.id ?? null)
const selectedEdgeId = ref<string | null>(null)
const variablesText = ref(JSON.stringify(SAMPLE_VARIABLES, null, 2))
const runResult = ref<RunResult | null>(null)
let nodeSequence = state.nodes.length
let edgeSequence = state.edges.length

const diagnostics = computed(() => analyzeGraph(state))

watch(
  state,
  (value) => {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(value))
  },
  { deep: true }
)

watch(
  () => [state.nodes, state.edges],
  () => {
    if (runResult.value) {
      runResult.value = null
    }
  },
  { deep: true }
)

function loadInitialGraph(): FlowGraph {
  const stored = localStorage.getItem(STORAGE_KEY)
  if (stored) {
    try {
      const parsed = JSON.parse(stored) as FlowGraph
      if (Array.isArray(parsed.nodes) && Array.isArray(parsed.edges)) {
        return parsed
      }
    } catch {
      localStorage.removeItem(STORAGE_KEY)
    }
  }
  return createSampleGraph()
}

function generateNodeId(kind: NodeKind): string {
  nodeSequence += 1
  return `${kind}-${nodeSequence}`
}

function generateEdgeId(): string {
  edgeSequence += 1
  return `edge-${edgeSequence}`
}

function addNode(kind: NodeKind, x = 420, y = 300): void {
  const labels: Record<NodeKind, string> = {
    start: '开始',
    action: '新操作',
    decision: '新判定',
    end: '终止'
  }
  const node: FlowNode = {
    id: generateNodeId(kind),
    kind,
    label: labels[kind],
    x,
    y
  }
  state.nodes.push(node)
  selectNode(node.id)
}

function updateNode(id: string, patch: Partial<Omit<FlowNode, 'id'>>): void {
  const node = state.nodes.find((item) => item.id === id)
  if (node) {
    Object.assign(node, patch)
  }
}

function deleteNode(id: string): void {
  state.edges = state.edges.filter((edge) => edge.source !== id && edge.target !== id)
  state.nodes = state.nodes.filter((node) => node.id !== id)
  if (selectedNodeId.value === id) {
    selectedNodeId.value = state.nodes[0]?.id ?? null
  }
  if (runResult.value) {
    clearRun()
  }
}

function addEdge(source: string, target: string): void {
  if (source === target) {
    return
  }
  const duplicated = state.edges.some(
    (edge) => edge.source === source && edge.target === target
  )
  if (duplicated) {
    return
  }
  const edge: FlowEdge = {
    id: generateEdgeId(),
    source,
    target,
    condition: ''
  }
  state.edges.push(edge)
  selectEdge(edge.id)
}

function updateEdge(id: string, patch: Partial<Omit<FlowEdge, 'id'>>): void {
  const edge = state.edges.find((item) => item.id === id)
  if (edge) {
    Object.assign(edge, patch)
  }
}

function deleteEdge(id: string): void {
  state.edges = state.edges.filter((edge) => edge.id !== id)
  if (selectedEdgeId.value === id) {
    selectedEdgeId.value = null
  }
  clearRun()
}

function selectNode(id: string | null): void {
  selectedNodeId.value = id
  if (id) {
    selectedEdgeId.value = null
  }
}

function selectEdge(id: string | null): void {
  selectedEdgeId.value = id
  if (id) {
    selectedNodeId.value = null
  }
}

function clearSelection(): void {
  selectedNodeId.value = null
  selectedEdgeId.value = null
}

function loadSample(): void {
  replaceGraph(createSampleGraph())
}

function loadDiagnosticDemo(): void {
  replaceGraph(createDiagnosticDemoGraph())
}

function replaceGraph(graph: FlowGraph): void {
  state.nodes = graph.nodes.map((node) => ({ ...node }))
  state.edges = graph.edges.map((edge) => ({ ...edge }))
  nodeSequence = state.nodes.length
  edgeSequence = state.edges.length
  selectedNodeId.value = state.nodes[0]?.id ?? null
  selectedEdgeId.value = null
  clearRun()
}

function parseVariables(): { values: VariableValues; error: string | null } {
  try {
    const parsed = JSON.parse(variablesText.value) as Record<string, unknown>
    const values: VariableValues = {}
    for (const [key, value] of Object.entries(parsed)) {
      if (typeof value === 'number' || typeof value === 'boolean') {
        values[key] = value
      } else {
        return { values: {}, error: `变量 ${key} 必须是数字或布尔值` }
      }
    }
    return { values, error: null }
  } catch (error) {
    return { values: {}, error: error instanceof Error ? error.message : 'JSON 解析失败' }
  }
}

function executeRun(startId?: string): string | null {
  const targetId = startId ?? selectedNodeId.value
  if (!targetId) {
    return '请先选择一个状态作为运行起点'
  }
  const { values, error } = parseVariables()
  if (error) {
    return error
  }
  runResult.value = runFlow({ nodes: [...state.nodes], edges: [...state.edges] }, targetId, values)
  return null
}

function clearRun(): void {
  runResult.value = null
}

export function useFlowStore() {
  return {
    state,
    diagnostics,
    selectedNodeId,
    selectedEdgeId,
    variablesText,
    runResult,
    addNode,
    updateNode,
    deleteNode,
    addEdge,
    updateEdge,
    deleteEdge,
    selectNode,
    selectEdge,
    clearSelection,
    loadSample,
    loadDiagnosticDemo,
    executeRun,
    clearRun
  }
}
