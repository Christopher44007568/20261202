export function buildArcs(routes, closedSet) {
  const arcs = []
  for (const r of routes) {
    if (closedSet.has(r.from) || closedSet.has(r.to)) continue
    arcs.push({ id: r.id, from: r.from, to: r.to, durationMin: r.durationMin, capacity: r.capacity })
    if (r.bidirectional) {
      arcs.push({ id: r.id + ':rev', from: r.to, to: r.from, durationMin: r.durationMin, capacity: r.capacity })
    }
  }
  return arcs
}

export function adjacency(arcs) {
  const adj = new Map()
  for (const a of arcs) {
    if (!adj.has(a.from)) adj.set(a.from, [])
    adj.get(a.from).push(a)
  }
  return adj
}

// Dijkstra by walking duration; returns { nodes, arcs, cost } or null
export function shortestPath(adj, start, end) {
  const dist = new Map([[start, 0]])
  const prev = new Map()
  const done = new Set()
  while (true) {
    let cur = null
    let best = Infinity
    for (const [n, d] of dist) {
      if (!done.has(n) && d < best) { best = d; cur = n }
    }
    if (cur === null) break
    if (cur === end) break
    done.add(cur)
    for (const a of adj.get(cur) || []) {
      const nd = best + a.durationMin
      if (nd < (dist.get(a.to) ?? Infinity)) {
        dist.set(a.to, nd)
        prev.set(a.to, { node: cur, arc: a })
      }
    }
  }
  if (!dist.has(end)) return null
  const nodes = [end]
  const arcsUsed = []
  let cur = end
  while (cur !== start) {
    const p = prev.get(cur)
    nodes.unshift(p.node)
    arcsUsed.unshift(p.arc)
    cur = p.node
  }
  return { nodes, arcs: arcsUsed, cost: dist.get(end) }
}

// K shortest simple (loop-free) paths via uniform-cost search over path states.
// Simple paths guarantee the start node can never reappear mid-path, so a ring
// route can never turn the "起点" into multiple starts.
export function kShortestPaths(adj, start, end, k = 3, maxCost = Infinity) {
  const results = []
  const heap = [{ cost: 0, nodes: [start], arcs: [] }]
  while (heap.length && results.length < k) {
    heap.sort((a, b) => a.cost - b.cost)
    const cur = heap.shift()
    const last = cur.nodes[cur.nodes.length - 1]
    if (last === end) {
      results.push(cur)
      continue
    }
    for (const a of adj.get(last) || []) {
      if (cur.nodes.includes(a.to)) continue // loop-free: no repeated node
      const cost = cur.cost + a.durationMin
      if (cost > maxCost) continue
      heap.push({ cost, nodes: [...cur.nodes, a.to], arcs: [...cur.arcs, a] })
    }
  }
  return results
}

export function reachableFrom(adj, start) {
  const seen = new Set([start])
  const queue = [start]
  while (queue.length) {
    const n = queue.shift()
    for (const a of adj.get(n) || []) {
      if (!seen.has(a.to)) { seen.add(a.to); queue.push(a.to) }
    }
  }
  return seen
}
