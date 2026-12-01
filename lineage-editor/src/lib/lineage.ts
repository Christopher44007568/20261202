import {
  fieldPortId,
  parsePortId,
  transformInPortId,
  transformOutPortId
} from './geometry'
import type { Edge, FieldPath, FixItem, GraphState, PipelineNode } from './types'

/** 由节点映射关系派生全部端口级连线 */
export function deriveEdges(nodes: PipelineNode[]): Edge[] {
  const edges: Edge[] = []
  const seen = new Set<string>()
  const push = (from: string, to: string): void => {
    const key = `${from}->${to}`
    if (seen.has(key)) return
    seen.add(key)
    edges.push({ from, to })
  }
  for (const node of nodes) {
    if (node.kind !== 'transform') {
      for (const field of node.fields) {
        for (const source of field.sources ?? []) {
          push(source, fieldPortId(node.id, field.id))
        }
      }
      continue
    }
    for (const mapping of node.mappings) {
      const inPort = transformInPortId(node.id, mapping.id)
      const outPort = transformOutPortId(node.id, mapping.id)
      for (const source of mapping.inputFieldIds) {
        push(source, inPort)
      }
      for (const target of mapping.outputFieldIds) {
        push(outPort, target)
      }
    }
  }
  return edges
}

export function allPortIds(nodes: PipelineNode[]): Set<string> {
  const ids = new Set<string>()
  for (const node of nodes) {
    if (node.kind === 'transform') {
      for (const mapping of node.mappings) {
        ids.add(transformInPortId(node.id, mapping.id))
        ids.add(transformOutPortId(node.id, mapping.id))
      }
    } else {
      for (const field of node.fields) ids.add(fieldPortId(node.id, field.id))
    }
  }
  return ids
}

export interface BrokenRef {
  ownerNodeId: string
  ownerPortId: string
  referencedPortId: string
  missingNodeId: string | null
}

/** 检测指向已删除节点 / 已移除字段的悬空引用 */
export function findBrokenRefs(nodes: PipelineNode[]): BrokenRef[] {
  const portSet = allPortIds(nodes)
  const nodeIds = new Set(nodes.map((node) => node.id))
  const broken: BrokenRef[] = []
  const check = (ownerNodeId: string, ownerPortId: string, ref: string): void => {
    if (portSet.has(ref)) return
    const parsed = parsePortId(ref)
    const missingNodeId = parsed && !nodeIds.has(parsed.nodeId) ? parsed.nodeId : null
    broken.push({ ownerNodeId, ownerPortId, referencedPortId: ref, missingNodeId })
  }
  for (const node of nodes) {
    if (node.kind === 'transform') {
      for (const mapping of node.mappings) {
        const inPort = transformInPortId(node.id, mapping.id)
        const outPort = transformOutPortId(node.id, mapping.id)
        mapping.inputFieldIds.forEach((ref) => check(node.id, inPort, ref))
        mapping.outputFieldIds.forEach((ref) => check(node.id, outPort, ref))
      }
    } else {
      for (const field of node.fields) {
        const port = fieldPortId(node.id, field.id)
        ;(field.sources ?? []).forEach((ref) => check(node.id, port, ref))
      }
    }
  }
  return broken
}

/** 反向邻接表：端口 -> 所有上游端口 */
function reverseAdjacency(edges: Edge[]): Map<string, string[]> {
  const map = new Map<string, string[]>()
  for (const edge of edges) {
    const list = map.get(edge.to) ?? []
    list.push(edge.from)
    map.set(edge.to, list)
  }
  return map
}

/**
 * 从目标字段反向枚举所有来源路径。
 * 关键约束：仅用“当前路径集合”防止成环，绝不使用全局 visited，
 * 因此多条路径汇聚时共享的中间节点会在每条路径中各自保留，不会被去重。
 */
export function enumerateSourcePaths(targetPortId: string, nodes: PipelineNode[]): FieldPath[] {
  const upstream = reverseAdjacency(deriveEdges(nodes))
  const results: FieldPath[] = []

  const walk = (portId: string, currentPath: string[], onPath: Set<string>): void => {
    const ref = parsePortId(portId)
    const internal =
      ref && ref.kind === 'out' ? [transformInPortId(ref.nodeId, ref.localId)] : []
    const parents = [...(upstream.get(portId) ?? []), ...internal]
    if (parents.length === 0) {
      results.push([...currentPath])
      return
    }
    for (const parent of parents) {
      if (onPath.has(parent)) {
        results.push([...currentPath, parent])
        continue
      }
      onPath.add(parent)
      walk(parent, [...currentPath, parent], onPath)
      onPath.delete(parent)
    }
  }

  walk(targetPortId, [targetPortId], new Set([targetPortId]))
  return results
}

/** 路径集合覆盖到的全部端口与连线（用于高亮） */
export function pathsCoverage(paths: FieldPath[]): { ports: Set<string>; edges: Set<string> } {
  const ports = new Set<string>()
  const edges = new Set<string>()
  for (const path of paths) {
    path.forEach((port) => ports.add(port))
    for (let index = 0; index < path.length - 1; index += 1) {
      edges.add(`${path[index + 1]}->${path[index]}`)
    }
  }
  return { ports, edges }
}

/** 前向邻接表：端口 -> 所有下游端口 */
export function forwardAdjacency(nodes: PipelineNode[]): Map<string, string[]> {
  const map = new Map<string, string[]>()
  for (const edge of deriveEdges(nodes)) {
    const list = map.get(edge.from) ?? []
    list.push(edge.to)
    map.set(edge.from, list)
  }
  return map
}

/** 节点内部的跨端口跳转，用于断链时绕过缺失边继续前向追踪 */
function internalJump(portId: string, nodes: PipelineNode[]): string[] {
  const ref = parsePortId(portId)
  if (!ref || ref.kind === 'field') return []
  const node = nodes.find((item) => item.id === ref.nodeId)
  if (!node || node.kind !== 'transform') return []
  const inPort = transformInPortId(node.id, ref.localId)
  const outPort = transformOutPortId(node.id, ref.localId)
  return ref.kind === 'in' ? [outPort] : [inPort]
}

/** 从断链端口前向收集所有受影响的输出字段端口 */
export function affectedOutputPorts(broken: BrokenRef[], nodes: PipelineNode[]): Set<string> {
  const forward = forwardAdjacency(nodes)
  const outputNodeIds = new Set(
    nodes.filter((node) => node.kind === 'output').map((node) => node.id)
  )
  const affected = new Set<string>()
  const livePorts = allPortIds(nodes)
  // 断链两侧：断在哪一端、原本要指向的目标端，都作为传播起点，跨越被删除的节点
  const queue = broken.flatMap((item) => [item.ownerPortId, item.referencedPortId])
  const seen = new Set(queue)
  while (queue.length > 0) {
    const port = queue.shift() as string
    const ref = parsePortId(port)
    if (ref && ref.kind === 'field' && outputNodeIds.has(ref.nodeId)) {
      affected.add(port)
    }
    if (!livePorts.has(port)) continue
    const forwardNeighbors = (forward.get(port) ?? []).filter((next) => livePorts.has(next))
    const neighbors = [...forwardNeighbors, ...internalJump(port, nodes)]
    for (const next of neighbors) {
      if (!seen.has(next)) {
        seen.add(next)
        queue.push(next)
      }
    }
  }
  return affected
}

/** 在完整图上从一组起点收集可达的输出字段端口（可穿越转换节点的输入/输出端口） */
function reachableOutputs(startPorts: string[], nodes: PipelineNode[]): Set<string> {
  const forward = forwardAdjacency(nodes)
  const outputNodeIds = new Set(
    nodes.filter((node) => node.kind === 'output').map((node) => node.id)
  )
  const result = new Set<string>()
  const queue = [...startPorts]
  const seen = new Set(queue)
  while (queue.length > 0) {
    const port = queue.shift() as string
    const ref = parsePortId(port)
    if (ref && ref.kind === 'field' && outputNodeIds.has(ref.nodeId)) {
      result.add(port)
    }
    const neighbors = [...(forward.get(port) ?? []), ...internalJump(port, nodes)]
    for (const next of neighbors) {
      if (!seen.has(next)) {
        seen.add(next)
        queue.push(next)
      }
    }
  }
  return result
}

let fixSeq = 0

/** 删除节点：移除后重算断链，把受影响输出字段写入待修复清单 */
export function deleteNode(state: GraphState, nodeId: string): GraphState {
  const removed = state.nodes.find((node) => node.id === nodeId)

  const removedPorts = [...allPortIds([removed as PipelineNode])]
  // 在删除前的完整图上，找出被删节点各端口的全部下游输出字段
  const downstreamOutputs = reachableOutputs(removedPorts, state.nodes)

  const remaining = state.nodes.filter((node) => node.id !== nodeId)
  const broken = findBrokenRefs(remaining)
  // 合并：删除前可到达的输出字段 + 删除后因悬空引用仍可前向追踪到的输出字段
  const affected = new Set([...downstreamOutputs, ...affectedOutputPorts(broken, remaining)])
  const existingKeys = new Set(state.fixes.map((item) => `${item.ownerNodeId}::${item.ownerFieldId}`))
  const added: FixItem[] = []
  for (const portId of affected) {
    const ref = parsePortId(portId)
    if (!ref) continue
    const key = `${ref.nodeId}::${ref.localId}`
    if (existingKeys.has(key)) continue
    const owner = remaining.find((node) => node.id === ref.nodeId)
    const field = owner?.fields.find((item) => item.id === ref.localId)
    added.push({
      id: `fix_${Date.now()}_${(fixSeq += 1)}`,
      ownerNodeId: ref.nodeId,
      ownerFieldId: ref.localId,
      ownerFieldName: field?.name ?? ref.localId,
      missingNodeId: nodeId,
      reason: removed
        ? `${removed.kind === 'transform' ? '转换' : removed.kind === 'dataset' ? '数据集' : '输出'}节点「${removed.title}」已删除，来源链路中断`
        : '来源节点已删除，来源链路中断',
      createdAt: Date.now()
    })
  }
  return { ...state, nodes: remaining, version: state.version + 1, fixes: [...state.fixes, ...added] }
}

/** 清理已经恢复正常的待修复条目（断链或其上游已重新接通） */
export function syncFixes(state: GraphState): GraphState {
  const broken = findBrokenRefs(state.nodes)
  const affected = affectedOutputPorts(broken, state.nodes)
  const fixes = state.fixes.filter((item) =>
    affected.has(fieldPortId(item.ownerNodeId, item.ownerFieldId))
  )
  return fixes.length === state.fixes.length ? state : { ...state, fixes }
}
