export const NODE_TYPES = ['region', 'control', 'modal', 'drawer']

export const EDGE_TYPES = ['tab', 'shift', 'enter', 'back']

export const EDGE_LABELS = {
  tab: 'Tab',
  shift: 'Shift+Tab',
  enter: '进入',
  back: '返回'
}

export const NODE_LABELS = {
  region: '页面区域',
  control: '控件',
  modal: '弹窗',
  drawer: '抽屉'
}

let seq = 0
export function uid(prefix = 'id') {
  seq += 1
  return `${prefix}_${Date.now().toString(36)}_${seq}`
}

export function createNode(partial = {}) {
  return {
    id: partial.id || uid('n'),
    label: partial.label || '新节点',
    type: partial.type || 'control',
    group: partial.group || null,
    x: partial.x ?? 120,
    y: partial.y ?? 120,
    w: partial.w ?? 150,
    h: partial.h ?? 64
  }
}

export function createEdge(partial = {}) {
  return {
    id: partial.id || uid('e'),
    source: partial.source,
    target: partial.target,
    type: partial.type || 'tab'
  }
}

export function createGraph(partial = {}) {
  return {
    id: partial.id || uid('g'),
    name: partial.name || '未命名图',
    nodes: partial.nodes ? partial.nodes.map(createNode) : [],
    edges: partial.edges ? partial.edges.map(createEdge) : [],
    entryNodeId: partial.entryNodeId || null
  }
}

export function outgoing(edges, nodeId, type = null) {
  return edges.filter((e) => e.source === nodeId && (type === null || e.type === type))
}

export function findEdge(edges, source, target, type) {
  return edges.find((e) => e.source === source && e.target === target && e.type === type) || null
}
