import { outgoing } from './model.js'

export function layerOf(node) {
  if (node.group) return node.group
  return node.type === 'modal' || node.type === 'drawer' ? node.id : null
}

export function reachableNodeIds(graph) {
  const seen = new Set()
  if (!graph.entryNodeId) return seen
  const stack = [graph.entryNodeId]
  while (stack.length) {
    const current = stack.pop()
    if (seen.has(current)) continue
    seen.add(current)
    for (const edge of outgoing(graph.edges, current)) {
      if (!seen.has(edge.target)) stack.push(edge.target)
    }
  }
  return seen
}

export function findUnreachable(graph) {
  const reachable = reachableNodeIds(graph)
  const layerHasReachableControl = new Map()
  for (const node of graph.nodes) {
    if (node.type !== 'control' || !reachable.has(node.id)) continue
    const layer = layerOf(node)
    if (layer !== null) layerHasReachableControl.set(layer, true)
  }
  return graph.nodes
    .filter((node) => {
      if (reachable.has(node.id)) return false
      if (node.type === 'region') return false
      if (node.type === 'control') return true
      const layer = layerOf(node)
      return layer === null || !layerHasReachableControl.get(layer)
    })
    .map((node) => ({ nodeId: node.id }))
}

export function findDuplicates(edges) {
  const groups = new Map()
  for (const edge of edges) {
    const key = `${edge.source}->${edge.target}:${edge.type}`
    if (!groups.has(key)) groups.set(key, [])
    groups.get(key).push(edge.id)
  }
  const issues = []
  for (const [key, edgeIds] of groups) {
    if (edgeIds.length > 1) {
      const [source, rest] = key.split('->')
      const [target, type] = rest.split(':')
      issues.push({ key, source, target, type, edgeIds: [...edgeIds] })
    }
  }
  return issues
}

function tarjanScc(nodes, edges) {
  const indexOf = new Map()
  const low = new Map()
  const onStack = new Set()
  const stack = []
  const components = []
  let index = 0

  const adjacency = new Map(nodes.map((node) => [node.id, []]))
  for (const edge of edges) {
    if (adjacency.has(edge.source) && adjacency.has(edge.target)) {
      adjacency.get(edge.source).push(edge.target)
    }
  }

  function strongConnect(nodeId) {
    indexOf.set(nodeId, index)
    low.set(nodeId, index)
    index += 1
    stack.push(nodeId)
    onStack.add(nodeId)

    for (const neighbor of adjacency.get(nodeId) || []) {
      if (!indexOf.has(neighbor)) {
        strongConnect(neighbor)
        low.set(nodeId, Math.min(low.get(nodeId), low.get(neighbor)))
      } else if (onStack.has(neighbor)) {
        low.set(nodeId, Math.min(low.get(nodeId), indexOf.get(neighbor)))
      }
    }

    if (low.get(nodeId) === indexOf.get(nodeId)) {
      const component = []
      let member
      do {
        member = stack.pop()
        onStack.delete(member)
        component.push(member)
      } while (member !== nodeId)
      components.push(component)
    }
  }

  for (const node of nodes) {
    if (!indexOf.has(node.id)) strongConnect(node.id)
  }
  return components
}

export function findTraps(graph) {
  const components = tarjanScc(graph.nodes, graph.edges)
  const nodeById = new Map(graph.nodes.map((node) => [node.id, node]))
  const traps = []

  for (const component of components) {
    const memberSet = new Set(component)
    if (graph.entryNodeId && memberSet.has(graph.entryNodeId)) continue
    const selfLoop = component.length === 1 &&
      graph.edges.some((edge) => edge.source === edge.target && memberSet.has(edge.source))
    if (component.length === 1 && !selfLoop) continue

    const hasExit = graph.edges.some(
      (edge) => memberSet.has(edge.source) && !memberSet.has(edge.target)
    )
    if (hasExit) continue

    const edgeIds = graph.edges
      .filter((edge) => memberSet.has(edge.source) && memberSet.has(edge.target))
      .map((edge) => edge.id)
    traps.push({
      nodeIds: component,
      edgeIds,
      label: component.map((id) => nodeById.get(id)?.label || id).join(' → ')
    })
  }
  return traps
}

export function findMissingBack(graph) {
  const nodeById = new Map(graph.nodes.map((node) => [node.id, node]))
  const issues = []

  for (const edge of graph.edges) {
    if (edge.type !== 'enter') continue
    const target = nodeById.get(edge.target)
    const source = nodeById.get(edge.source)
    if (!target || !source) continue
    const targetLayer = layerOf(target)
    if (targetLayer === null) continue

    const matched = graph.edges.some((candidate) => {
      if (candidate.type !== 'back' || candidate.target !== edge.source) return false
      const candidateSource = nodeById.get(candidate.source)
      return candidateSource && layerOf(candidateSource) === targetLayer
    })

    if (!matched) {
      issues.push({
        enterEdgeId: edge.id,
        sourceId: edge.source,
        targetId: edge.target,
        layer: targetLayer
      })
    }
  }
  return issues
}

export function analyzeGraph(graph) {
  const unreachable = findUnreachable(graph)
  const duplicates = findDuplicates(graph.edges)
  const traps = findTraps(graph)
  const missingBack = findMissingBack(graph)

  const flaggedNodeIds = new Set()
  const flaggedEdgeIds = new Set()

  unreachable.forEach((issue) => flaggedNodeIds.add(issue.nodeId))
  duplicates.forEach((issue) => issue.edgeIds.forEach((id) => flaggedEdgeIds.add(id)))
  traps.forEach((trap) => {
    trap.nodeIds.forEach((id) => flaggedNodeIds.add(id))
    trap.edgeIds.forEach((id) => flaggedEdgeIds.add(id))
  })
  missingBack.forEach((issue) => flaggedEdgeIds.add(issue.enterEdgeId))

  return {
    unreachable,
    duplicates,
    traps,
    missingBack,
    flaggedNodeIds: [...flaggedNodeIds],
    flaggedEdgeIds: [...flaggedEdgeIds],
    issueCount: unreachable.length + duplicates.length + traps.length + missingBack.length
  }
}
