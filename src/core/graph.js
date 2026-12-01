// 纯图算法模块：索引、拓扑、下游集合、环检测。不依赖 Vue，可单测。
export const NODE_TYPES = ['batch', 'preprocess', 'detect', 'output']

export const TYPE_META = {
  batch: { label: '材料批次', color: '#4f8ef7', needsInput: false },
  preprocess: { label: '预处理', color: '#9b6df3', needsInput: true },
  detect: { label: '检测', color: '#f0a13c', needsInput: true },
  output: { label: '最终产出', color: '#35b57f', needsInput: true }
}

let edgeSeq = 0
export function makeEdgeId(from, to) {
  return `e_${from}_${to}_${edgeSeq++}`
}

export function buildIndex(nodes, edges) {
  const byId = new Map()
  const out = new Map()
  const inn = new Map()
  for (const n of nodes) {
    byId.set(n.id, n)
    out.set(n.id, [])
    inn.set(n.id, [])
  }
  for (const e of edges) {
    if (out.has(e.from) && inn.has(e.to)) {
      out.get(e.from).push(e.to)
      inn.get(e.to).push(e.from)
    }
  }
  return { byId, out, inn }
}

// 从给定节点集合出发收集全部下游（含自身），用于增量重算。
export function collectDownstream(out, ids) {
  const seen = new Set()
  const stack = [...ids]
  while (stack.length) {
    const id = stack.pop()
    if (seen.has(id)) continue
    seen.add(id)
    for (const next of out.get(id) || []) stack.push(next)
  }
  return seen
}

// Kahn 拓扑排序；环中节点按原顺序附加在末尾。
export function topoOrder(nodes, edges) {
  const { out, inn } = buildIndex(nodes, edges)
  const indeg = new Map()
  for (const n of nodes) indeg.set(n.id, inn.get(n.id).length)
  const queue = nodes.filter((n) => indeg.get(n.id) === 0).map((n) => n.id)
  const order = []
  while (queue.length) {
    const id = queue.shift()
    order.push(id)
    for (const next of out.get(id)) {
      indeg.set(next, indeg.get(next) - 1)
      if (indeg.get(next) === 0) queue.push(next)
    }
  }
  if (order.length < nodes.length) {
    const placed = new Set(order)
    for (const n of nodes) if (!placed.has(n.id)) order.push(n.id)
  }
  return order
}

// Tarjan SCC，返回所有规模>1 或自环的分量（节点 id 数组）。
export function findCycles(nodes, edges) {
  const { out } = buildIndex(nodes, edges)
  const index = new Map()
  const low = new Map()
  const onStack = new Set()
  const stack = []
  const cycles = []
  let counter = 0
  function strongconnect(v) {
    index.set(v, counter)
    low.set(v, counter)
    counter++
    stack.push(v)
    onStack.add(v)
    for (const w of out.get(v) || []) {
      if (!index.has(w)) {
        strongconnect(w)
        low.set(v, Math.min(low.get(v), low.get(w)))
      } else if (onStack.has(w)) {
        low.set(v, Math.min(low.get(v), index.get(w)))
      }
    }
    if (low.get(v) === index.get(v)) {
      const scc = []
      let w
      do {
        w = stack.pop()
        onStack.delete(w)
        scc.push(w)
      } while (w !== v)
      const selfLoop = scc.length === 1 && (out.get(v) || []).includes(v)
      if (scc.length > 1 || selfLoop) cycles.push(scc)
    }
  }
  for (const n of nodes) if (!index.has(n.id)) strongconnect(n.id)
  return cycles
}
