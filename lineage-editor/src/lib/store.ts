import { computed, reactive, watch } from 'vue'
import {
  deriveEdges,
  enumerateSourcePaths,
  findBrokenRefs,
  syncFixes,
  deleteNode as deleteNodeLogic
} from './lineage'
import { fieldPortId, parsePortId, transformInPortId, transformOutPortId } from './geometry'
import { loadGraph, saveGraph } from './storage'
import { createSampleGraph } from './sample'
import type { FieldDef, GraphState, NodeKind, PipelineNode, TransformMapping } from './types'

let idSeq = 0
export const newId = (prefix: string): string => `${prefix}_${Date.now().toString(36)}_${(idSeq += 1)}`

const initial: GraphState = loadGraph() ?? createSampleGraph()

const state = reactive<GraphState>({
  nodes: initial.nodes,
  fixes: initial.fixes,
  version: initial.version
})

const ui = reactive({
  tracePortId: null as string | null,
  selectedNodeId: null as string | null,
  /** 连线草稿：先点一个输出端口，再点一个输入端口 */
  pendingFrom: null as string | null,
  zoom: 1,
  panX: 0,
  panY: 0
})

const edges = computed(() => deriveEdges(state.nodes))
const brokenRefs = computed(() => findBrokenRefs(state.nodes))
const brokenPortSet = computed(() => {
  const set = new Set<string>()
  for (const ref of brokenRefs.value) {
    set.add(ref.ownerPortId)
    set.add(ref.referencedPortId)
  }
  return set
})

const tracePaths = computed(() =>
  ui.tracePortId ? enumerateSourcePaths(ui.tracePortId, state.nodes) : []
)
const traceCoverage = computed(() => {
  const ports = new Set<string>()
  const edgeKeys = new Set<string>()
  for (const path of tracePaths.value) {
    path.forEach((port) => ports.add(port))
    for (let index = 0; index < path.length - 1; index += 1) {
      edgeKeys.add(`${path[index + 1]}->${path[index]}`)
    }
  }
  return { ports, edgeKeys }
})

const selectedNode = computed(
  () => state.nodes.find((node) => node.id === ui.selectedNodeId) ?? null
)

function trace(portId: string | null): void {
  ui.tracePortId = ui.tracePortId === portId ? null : portId
}

function selectNode(nodeId: string | null): void {
  ui.selectedNodeId = nodeId
}

function addNode(kind: NodeKind, x: number, y: number): void {
  const node: PipelineNode = {
    id: newId(kind),
    kind,
    title: kind === 'dataset' ? '新数据集' : kind === 'transform' ? '新转换' : '新输出目标',
    x,
    y,
    fields: [],
    mappings: []
  }
  state.nodes.push(node)
  ui.selectedNodeId = node.id
}

function removeNode(nodeId: string): void {
  const next = deleteNodeLogic(state, nodeId)
  state.nodes.splice(0, state.nodes.length, ...next.nodes)
  state.fixes.splice(0, state.fixes.length, ...next.fixes)
  state.version = next.version
  if (ui.selectedNodeId === nodeId) ui.selectedNodeId = null
  if (ui.tracePortId) {
    const ref = parsePortId(ui.tracePortId)
    if (ref?.nodeId === nodeId) ui.tracePortId = null
  }
}

function updateNodeTitle(nodeId: string, title: string): void {
  const node = state.nodes.find((item) => item.id === nodeId)
  if (node) node.title = title
}

function addField(node: PipelineNode): void {
  const field: FieldDef = { id: newId('f'), name: 'new_field', type: 'string', sources: [] }
  node.fields.push(field)
}

function addMapping(node: PipelineNode): void {
  const mapping: TransformMapping = {
    id: newId('m'),
    name: '新映射',
    type: 'expression',
    inputFieldIds: [],
    outputFieldIds: []
  }
  node.mappings.push(mapping)
}

function removeField(node: PipelineNode, fieldId: string): void {
  const index = node.fields.findIndex((field) => field.id === fieldId)
  if (index >= 0) node.fields.splice(index, 1)
  if (ui.tracePortId === fieldPortId(node.id, fieldId)) ui.tracePortId = null
}

function removeMapping(node: PipelineNode, mappingId: string): void {
  const index = node.mappings.findIndex((mapping) => mapping.id === mappingId)
  if (index >= 0) node.mappings.splice(index, 1)
  const inPort = transformInPortId(node.id, mappingId)
  const outPort = transformOutPortId(node.id, mappingId)
  if (ui.tracePortId === inPort || ui.tracePortId === outPort) ui.tracePortId = null
}

function replaceGraph(next: GraphState): void {
  state.nodes.splice(0, state.nodes.length, ...next.nodes)
  state.fixes.splice(0, state.fixes.length, ...next.fixes)
  state.version = next.version
  ui.tracePortId = null
  ui.selectedNodeId = null
}

function dismissFix(fixId: string): void {
  const index = state.fixes.findIndex((item) => item.id === fixId)
  if (index >= 0) state.fixes.splice(index, 1)
}

function focusFix(nodeId: string, fieldId: string): void {
  ui.selectedNodeId = nodeId
  ui.tracePortId = fieldPortId(nodeId, fieldId)
}

/** 找到端口所属节点与本地对象，供属性面板使用 */
export function resolvePort(portId: string): { node: PipelineNode; localId: string; kind: string } | null {
  const ref = parsePortId(portId)
  if (!ref) return null
  const node = state.nodes.find((item) => item.id === ref.nodeId)
  if (!node) return null
  return { node, localId: ref.localId, kind: ref.kind }
}

/** 人类可读的端口描述：节点标题 / 行名称 */
export function describePort(portId: string): string {
  const resolved = resolvePort(portId)
  if (!resolved) return `已删除端口 ${portId}`
  const { node, localId } = resolved
  if (node.kind === 'transform') {
    const mapping = node.mappings.find((item) => item.id === localId)
    return `${node.title} / ${mapping?.name ?? localId}`
  }
  const field = node.fields.find((item) => item.id === localId)
  return `${node.title} / ${field?.name ?? localId}`
}

function findContainer(portId: string): { node: PipelineNode; list: string[] } | null {
  const ref = parsePortId(portId)
  if (!ref) return null
  const node = state.nodes.find((item) => item.id === ref.nodeId)
  if (!node) return null
  if (ref.kind === 'field') {
    const field = node.fields.find((item) => item.id === ref.localId)
    return field ? { node, list: field.sources ?? (field.sources = []) } : null
  }
  const mapping = node.mappings.find((item) => item.id === ref.localId)
  if (!mapping) return null
  return { node, list: ref.kind === 'in' ? mapping.inputFieldIds : mapping.outputFieldIds }
}

/** 端口点击：第一次登记任一端口，第二次根据两侧方向把引用写入正确的列表 */
function clickPort(portId: string, isOutput: boolean): void {
  if (!ui.pendingFrom) {
    ui.pendingFrom = portId
    return
  }
  if (ui.pendingFrom === portId) {
    ui.pendingFrom = null
    return
  }
  const firstRef = parsePortId(ui.pendingFrom)
  const secondRef = parsePortId(portId)
  if (!firstRef || !secondRef) {
    ui.pendingFrom = null
    return
  }
  // 同方向端口不能相连
  const firstIsOutput = firstRef.kind === 'out' || (firstRef.kind === 'field' && isDatasetField(ui.pendingFrom))
  const secondIsOutput = isOutput
  if (firstIsOutput === secondIsOutput) {
    ui.pendingFrom = null
    return
  }
  const outputPort = firstIsOutput ? ui.pendingFrom : portId
  const inputPort = firstIsOutput ? portId : ui.pendingFrom
  const target = findContainer(inputPort)
  if (target && !target.list.includes(outputPort)) target.list.push(outputPort)
  ui.pendingFrom = null
}

function isDatasetField(portId: string): boolean {
  const ref = parsePortId(portId)
  if (!ref || ref.kind !== 'field') return false
  const node = state.nodes.find((item) => item.id === ref.nodeId)
  return node?.kind === 'dataset'
}

/** 断开某条引用（属性面板中移除单个来源 / 目标） */
function unlink(ownerPortId: string, referencedPortId: string): void {
  const target = findContainer(ownerPortId)
  if (!target) return
  const index = target.list.indexOf(referencedPortId)
  if (index >= 0) target.list.splice(index, 1)
}

let saveTimer: ReturnType<typeof setTimeout> | undefined
watch(
  state,
  () => {
    clearTimeout(saveTimer)
    saveTimer = setTimeout(() => {
      const synced = syncFixes(state)
      if (synced !== state) state.fixes.splice(0, state.fixes.length, ...synced.fixes)
      saveGraph(state)
    }, 400)
  },
  { deep: true }
)

export function useStore() {
  return {
    state,
    ui,
    edges,
    brokenRefs,
    brokenPortSet,
    tracePaths,
    traceCoverage,
    selectedNode,
    trace,
    selectNode,
    addNode,
    removeNode,
    updateNodeTitle,
    addField,
    addMapping,
    removeField,
    removeMapping,
    replaceGraph,
    dismissFix,
    focusFix,
    clickPort,
    unlink,
    resolvePort
  }
}
