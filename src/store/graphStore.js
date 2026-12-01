// 全局图状态：增量重算、撤销/重做、localStorage 持久化与跨标签页同步。
import { reactive, shallowRef, computed } from 'vue'
import { buildIndex, collectDownstream, makeEdgeId, NODE_TYPES } from '../core/graph.js'
import { computeAllStatuses, recomputeSubset, criticalPath, todayISO } from '../core/status.js'
import { diagnose } from '../core/diagnose.js'
import { generateSeedGraph } from '../core/seed.js'

const STORAGE_KEY = 'mdeg:graph:v1'
const clientId = `c_${Math.random().toString(36).slice(2, 10)}`

export const store = reactive({
  nodes: [],
  edges: [],
  selectedId: null,
  selectedEdgeId: null,
  connectFrom: null, // 连线起点（键盘/鼠标共用）
  viewport: { x: 0, y: 0, k: 1 },
  filters: { types: [...NODE_TYPES], text: '', status: '' },
  rev: 0,
  syncNotice: '',
  today: todayISO()
})

export const statuses = shallowRef(new Map())
const undoStack = []
const redoStack = []
export const undoInfo = shallowRef({ undo: 0, redo: 0 })

function bumpUndo() {
  undoInfo.value = { undo: undoStack.length, redo: redoStack.length }
}

function pushUndo(entry) {
  undoStack.push(entry)
  if (undoStack.length > 100) undoStack.shift()
  redoStack.length = 0
  bumpUndo()
}

// 仅重算受影响下游，保留其余状态、记录、筛选与视口。
function recomputeFrom(ids) {
  const { out } = buildIndex(store.nodes, store.edges)
  const affected = collectDownstream(out, ids)
  statuses.value = recomputeSubset(store.nodes, store.edges, affected, statuses.value, store.today)
}

function recomputeAll() {
  statuses.value = computeAllStatuses(store.nodes, store.edges, store.today)
}

function mutate(fn) {
  fn()
  store.rev++
  scheduleSave()
}

let nodeSeq = 0
function nextNodeId() {
  let id
  do {
    id = `n_${Date.now().toString(36)}_${nodeSeq++}`
  } while (store.nodes.some((n) => n.id === id))
  return id
}

export const actions = {
  addNode(type, x, y) {
    const node = { id: nextNodeId(), type, label: `新建${type}`, x, y, duration: 1 }
    if (type === 'batch') node.substitutes = []
    if (type === 'detect') node.records = []
    mutate(() => store.nodes.push(node))
    pushUndo({ label: '添加节点', undo: () => mutate(() => removeNodeRaw(node.id)), redo: () => mutate(() => store.nodes.push(node)) })
    recomputeFrom([node.id])
    store.selectedId = node.id
    return node.id
  },

  moveNode(id, x, y) {
    const node = store.nodes.find((n) => n.id === id)
    if (!node) return
    const from = { x: node.x, y: node.y }
    if (from.x === x && from.y === y) return
    mutate(() => {
      node.x = x
      node.y = y
    })
    pushUndo({
      label: '移动节点',
      undo: () => mutate(() => Object.assign(node, from)),
      redo: () => mutate(() => Object.assign(node, { x, y }))
    })
  },

  // 拖拽结束时提交一次可撤销移动（拖拽过程只改坐标不进撤销栈）。
  commitMove(id, from, to) {
    const node = store.nodes.find((n) => n.id === id)
    if (!node || (from.x === to.x && from.y === to.y)) return
    pushUndo({
      label: '移动节点',
      undo: () => mutate(() => Object.assign(node, from)),
      redo: () => mutate(() => Object.assign(node, to))
    })
    store.rev++
    scheduleSave()
  },

  deleteNode(id) {
    const idx = store.nodes.findIndex((n) => n.id === id)
    if (idx < 0) return
    const node = store.nodes[idx]
    const removedEdges = store.edges.filter((e) => e.from === id || e.to === id)
    const neighbors = [...new Set(removedEdges.map((e) => (e.from === id ? e.to : e.from)))]
    mutate(() => removeNodeRaw(id))
    pushUndo({
      label: '删除节点',
      undo: () =>
        mutate(() => {
          store.nodes.splice(Math.min(idx, store.nodes.length), 0, node)
          store.edges.push(...removedEdges)
        }),
      redo: () => mutate(() => removeNodeRaw(id))
    })
    if (store.selectedId === id) store.selectedId = null
    recomputeFrom(neighbors)
  },

  replaceNode(id, newType) {
    const node = store.nodes.find((n) => n.id === id)
    if (!node || node.type === newType) return
    const snapshot = JSON.parse(JSON.stringify(node))
    const apply = (src) => {
      const keep = { id: src.id, x: src.x, y: src.y }
      for (const k of Object.keys(node)) delete node[k]
      Object.assign(node, src, keep)
    }
    mutate(() => {
      apply({ id, type: newType, label: node.label, duration: node.duration || 1 })
      if (newType === 'batch') node.substitutes = []
      if (newType === 'detect') node.records = node.records || []
    })
    const after = JSON.parse(JSON.stringify(node))
    pushUndo({
      label: '替换节点类型',
      undo: () => mutate(() => apply(snapshot)),
      redo: () => mutate(() => apply(after))
    })
    recomputeFrom([id])
  },

  addEdge(from, to) {
    if (from === to) return false
    if (store.edges.some((e) => e.from === from && e.to === to)) return false
    const edge = { id: makeEdgeId(from, to), from, to }
    mutate(() => store.edges.push(edge))
    pushUndo({
      label: '添加连线',
      undo: () => mutate(() => removeEdgeRaw(edge.id)),
      redo: () => mutate(() => store.edges.push(edge))
    })
    recomputeFrom([to])
    return true
  },

  deleteEdge(id) {
    const idx = store.edges.findIndex((e) => e.id === id)
    if (idx < 0) return
    const edge = store.edges[idx]
    mutate(() => store.edges.splice(idx, 1))
    pushUndo({
      label: '删除连线',
      undo: () => mutate(() => store.edges.splice(Math.min(idx, store.edges.length), 0, edge)),
      redo: () => mutate(() => removeEdgeRaw(id))
    })
    recomputeFrom([edge.to])
  },

  updateNode(id, patch, { structural = false } = {}) {
    const node = store.nodes.find((n) => n.id === id)
    if (!node) return
    const before = {}
    for (const k of Object.keys(patch)) before[k] = JSON.parse(JSON.stringify(node[k]))
    mutate(() => Object.assign(node, JSON.parse(JSON.stringify(patch))))
    pushUndo({
      label: '编辑节点',
      undo: () => mutate(() => Object.assign(node, JSON.parse(JSON.stringify(before)))),
      redo: () => mutate(() => Object.assign(node, JSON.parse(JSON.stringify(patch))))
    })
    if (structural) recomputeFrom([id])
  },

  undo() {
    const entry = undoStack.pop()
    if (!entry) return
    entry.undo()
    redoStack.push(entry)
    recomputeAll()
    bumpUndo()
  },

  redo() {
    const entry = redoStack.pop()
    if (!entry) return
    entry.redo()
    undoStack.push(entry)
    recomputeAll()
    bumpUndo()
  }
}

function removeNodeRaw(id) {
  const i = store.nodes.findIndex((n) => n.id === id)
  if (i >= 0) store.nodes.splice(i, 1)
  for (let j = store.edges.length - 1; j >= 0; j--) {
    if (store.edges[j].from === id || store.edges[j].to === id) store.edges.splice(j, 1)
  }
}

function removeEdgeRaw(id) {
  const i = store.edges.findIndex((e) => e.id === id)
  if (i >= 0) store.edges.splice(i, 1)
}

// ---- 持久化与跨标签页并发同步 ----
let saveTimer = null
let lastSavedAt = 0

function scheduleSave() {
  clearTimeout(saveTimer)
  saveTimer = setTimeout(saveNow, 250)
}

function saveNow() {
  lastSavedAt = Date.now()
  const payload = {
    rev: store.rev,
    clientId,
    savedAt: lastSavedAt,
    nodes: store.nodes,
    edges: store.edges
  }
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(payload))
  } catch {
    /* 存储不可用时静默降级 */
  }
}

function loadInitial() {
  try {
    const raw = localStorage.getItem(STORAGE_KEY)
    if (raw) {
      const data = JSON.parse(raw)
      store.nodes = data.nodes || []
      store.edges = data.edges || []
      store.rev = data.rev || 0
      lastSavedAt = data.savedAt || 0
      return
    }
  } catch {
    /* 损坏数据回退到种子图 */
  }
  const seed = generateSeedGraph(500)
  store.nodes = seed.nodes
  store.edges = seed.edges
}

// 其他标签页写入时合并：以 savedAt 较新者为准（last-write-wins）。
window.addEventListener('storage', (e) => {
  if (e.key !== STORAGE_KEY || !e.newValue) return
  try {
    const data = JSON.parse(e.newValue)
    if (data.clientId === clientId) return
    if (data.savedAt > lastSavedAt) {
      lastSavedAt = data.savedAt
      store.nodes = data.nodes || []
      store.edges = data.edges || []
      store.rev = data.rev || 0
      undoStack.length = 0
      redoStack.length = 0
      bumpUndo()
      recomputeAll()
      store.syncNotice = `已同步另一窗口的更改（rev ${data.rev}）`
      setTimeout(() => (store.syncNotice = ''), 3000)
    }
  } catch {
    /* 忽略非法同步负载 */
  }
})

// ---- 派生数据 ----
export const critical = computed(() => criticalPath(store.nodes, store.edges, statuses.value))
export const diagnostics = computed(() => diagnose(store.nodes, store.edges, statuses.value, store.today))

export function initStore() {
  loadInitial()
  recomputeAll()
}
