import { NODE_TYPES, RELATION_TYPES } from '../data/seed'

export const STATUS_META = {
  supported: { label: '已支持', tone: 'positive' },
  challenged: { label: '受质疑', tone: 'danger' },
  unsupported: { label: '未支持', tone: 'warning' },
  rebutted: { label: '受质疑', tone: 'danger' },
  valid: { label: '可使用', tone: 'positive' },
  restricted: { label: '限定生效', tone: 'warning' },
  counter: { label: '反驳来源', tone: 'danger' },
  neutral: { label: '结构节点', tone: 'neutral' },
}

export function cloneValue(value) {
  return JSON.parse(JSON.stringify(value))
}

export function createId(prefix) {
  const random = Math.random().toString(36).slice(2, 8)
  return `${prefix}-${Date.now().toString(36)}-${random}`
}

export function getNodeType(type) {
  return NODE_TYPES[type] || NODE_TYPES.claim
}

export function getRelationType(kind) {
  return RELATION_TYPES[kind] || RELATION_TYPES.support
}

export function analyzeArgument(nodes, relations) {
  const nodeMap = new Map(nodes.map((node) => [node.id, node]))
  const validRelations = relations.filter(
    (relation) => nodeMap.has(relation.from) && nodeMap.has(relation.to),
  )
  const incoming = new Map(nodes.map((node) => [node.id, []]))
  const outgoing = new Map(nodes.map((node) => [node.id, []]))

  for (const relation of validRelations) {
    incoming.get(relation.to)?.push(relation)
    outgoing.get(relation.from)?.push(relation)
  }

  const attackedNodeIds = new Set(
    validRelations
      .filter((relation) => relation.kind === 'weaken')
      .map((relation) => relation.to),
  )
  const claimStatus = new Map()
  const visiting = new Set()

  function resolveClaimStatus(claimId) {
    if (claimStatus.has(claimId)) return claimStatus.get(claimId)
    if (visiting.has(claimId)) return 'challenged'

    visiting.add(claimId)
    const supporters = incoming.get(claimId) || []
    const supportRelations = supporters.filter((relation) => relation.kind === 'support')
    const attacks = supporters.filter((relation) => relation.kind === 'weaken')
    let status = 'supported'

    if (supportRelations.length === 0) {
      status = attacks.length > 0 ? 'challenged' : 'unsupported'
    } else {
      const hasInvalidSupport = supportRelations.some((relation) => {
        const source = nodeMap.get(relation.from)
        if (!source) return true
        if (source.type === 'claim') {
          const sourceStatus = resolveClaimStatus(source.id)
          return sourceStatus !== 'supported'
        }
        if (source.type === 'evidence' || source.type === 'qualifier') {
          return attackedNodeIds.has(source.id)
        }
        return source.type === 'rebuttal'
      })
      if (attacks.length > 0 || hasInvalidSupport) status = 'challenged'
    }

    visiting.delete(claimId)
    claimStatus.set(claimId, status)
    return status
  }

  const assessments = {}
  for (const node of nodes) {
    let status = 'neutral'
    if (node.type === 'claim') {
      status = resolveClaimStatus(node.id)
    } else if (node.type === 'evidence') {
      status = attackedNodeIds.has(node.id) ? 'rebutted' : 'valid'
    } else if (node.type === 'qualifier') {
      status = attackedNodeIds.has(node.id) ? 'challenged' : 'restricted'
    } else if (node.type === 'rebuttal') {
      status = 'counter'
    }

    const incomingRelations = incoming.get(node.id) || []
    const outgoingRelations = outgoing.get(node.id) || []
    assessments[node.id] = {
      status,
      ...STATUS_META[status],
      supportCount: incomingRelations.filter((relation) => relation.kind === 'support').length,
      attackCount: incomingRelations.filter((relation) => relation.kind === 'weaken').length,
      outgoingCount: outgoingRelations.length,
    }
  }

  const claims = nodes.filter((node) => node.type === 'claim')
  const unsupportedClaims = claims.filter(
    (node) => assessments[node.id]?.status === 'unsupported',
  )
  const challengedClaims = claims.filter(
    (node) => assessments[node.id]?.status === 'challenged',
  )
  const rebuttedEvidence = nodes.filter(
    (node) => node.type === 'evidence' && attackedNodeIds.has(node.id),
  )
  const rebuttedChains = buildRebuttalChains(nodes, validRelations)

  return {
    assessments,
    attackedNodeIds,
    unsupportedClaims,
    challengedClaims,
    rebuttedEvidence,
    rebuttedChains,
    counts: {
      nodes: nodes.length,
      relations: validRelations.length,
      support: validRelations.filter((relation) => relation.kind === 'support').length,
      weaken: validRelations.filter((relation) => relation.kind === 'weaken').length,
      unsupported: unsupportedClaims.length,
      challenged: challengedClaims.length,
      chains: rebuttedChains.length,
    },
  }
}

function buildRebuttalChains(nodes, relations) {
  const nodeMap = new Map(nodes.map((node) => [node.id, node]))
  const supportBySource = new Map()
  const edgeByPair = new Map()

  for (const relation of relations) {
    edgeByPair.set(`${relation.from}:${relation.to}:${relation.kind}`, relation)
    if (relation.kind === 'support') {
      if (!supportBySource.has(relation.from)) supportBySource.set(relation.from, [])
      supportBySource.get(relation.from).push(relation)
    }
  }

  function extendPath(path, edgeIds, visited) {
    const currentId = path[path.length - 1]
    const outgoingSupport = supportBySource.get(currentId) || []
    const nextRelations = outgoingSupport.filter(
      (relation) => !visited.has(relation.to) && nodeMap.has(relation.to),
    )
    if (nextRelations.length === 0) return [{ nodeIds: path, edgeIds }]

    return nextRelations.flatMap((relation) =>
      extendPath([...path, relation.to], [...edgeIds, relation.id], new Set([...visited, relation.to])),
    )
  }

  const chains = []
  const seen = new Set()
  for (const attack of relations.filter((relation) => relation.kind === 'weaken')) {
    const paths = extendPath([attack.from, attack.to], [attack.id], new Set([attack.from, attack.to]))
    for (const path of paths) {
      const key = `${path.nodeIds.join('>')}|${path.edgeIds.join(',')}`
      if (seen.has(key) || path.nodeIds.length < 2) continue
      seen.add(key)
      const nodesInPath = path.nodeIds.map((id) => nodeMap.get(id)).filter(Boolean)
      chains.push({
        id: key,
        nodeIds: path.nodeIds,
        edgeIds: path.edgeIds,
        nodes: nodesInPath,
        target: nodesInPath[nodesInPath.length - 1],
      })
    }
  }

  return chains.sort((a, b) => b.nodeIds.length - a.nodeIds.length).slice(0, 8)
}

export function isNodeAffectedByView(nodeId, analysis, view) {
  if (view === 'all') return true
  if (view === 'unsupported') {
    return (
      analysis.unsupportedClaims.some((node) => node.id === nodeId) ||
      analysis.rebuttedEvidence.some((node) => node.id === nodeId)
    )
  }
  if (view === 'rebutted') {
    return analysis.rebuttedChains.some((chain) => chain.nodeIds.includes(nodeId))
  }
  return true
}

export function getEdgePath(from, to) {
  const startX = from.x + from.width / 2
  const startY = from.y
  const endX = to.x + to.width / 2
  const endY = to.y + to.height
  const start = from.y > to.y
    ? { x: from.x + from.width / 2, y: from.y }
    : { x: from.x + from.width / 2, y: from.y + from.height }
  const end = from.y > to.y
    ? { x: to.x + to.width / 2, y: to.y + to.height }
    : { x: to.x + to.width / 2, y: to.y }

  const fromCenterY = from.y + from.height / 2
  const toCenterY = to.y + to.height / 2
  if (Math.abs(fromCenterY - toCenterY) < 30) {
    const isRightward = to.x > from.x
    const horizontalStart = {
      x: isRightward ? from.x + from.width : from.x,
      y: fromCenterY,
    }
    const horizontalEnd = {
      x: isRightward ? to.x : to.x + to.width,
      y: toCenterY,
    }
    const controlX = (horizontalStart.x + horizontalEnd.x) / 2
    return {
      d: `M ${horizontalStart.x} ${horizontalStart.y} C ${controlX} ${horizontalStart.y}, ${controlX} ${horizontalEnd.y}, ${horizontalEnd.x} ${horizontalEnd.y}`,
      labelX: controlX,
      labelY: (horizontalStart.y + horizontalEnd.y) / 2 - 15,
    }
  }

  if (Math.abs(start.x - end.x) < 1) {
    const midpointY = (start.y + end.y) / 2
    return {
      d: `M ${start.x} ${start.y} L ${end.x} ${end.y}`,
      labelX: startX,
      labelY: midpointY,
    }
  }

  const controlY = start.y + (end.y - start.y) * 0.46
  return {
    d: `M ${start.x} ${start.y} C ${start.x} ${controlY}, ${end.x} ${controlY}, ${end.x} ${end.y}`,
    labelX: (start.x + end.x) / 2,
    labelY: (start.y + end.y) / 2 + (start.y > end.y ? -4 : 4),
  }
}
