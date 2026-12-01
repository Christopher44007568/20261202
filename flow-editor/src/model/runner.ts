import { evaluateCondition, type VariableValues } from './condition'
import type { FlowEdge, FlowGraph, FlowNode, RunResult, RunStep } from './types'

const MAX_STEPS = 200

export function runFlow(
  graph: FlowGraph,
  startId: string,
  variables: VariableValues
): RunResult {
  const nodeMap = new Map(graph.nodes.map((node) => [node.id, node]))
  const start = nodeMap.get(startId)
  const steps: RunStep[] = []
  const visitedNodeIds: string[] = []
  const visitedEdgeIds: string[] = []
  const addStep = (step: Omit<RunStep, 'index'>): void => {
    steps.push({ ...step, index: steps.length + 1 })
  }

  if (!start) {
    addStep({ kind: 'error', message: `无法从状态 ${startId} 启动：状态不存在` })
    return {
      steps,
      visitedNodeIds,
      visitedEdgeIds,
      status: 'missing-start'
    }
  }

  const outgoing = new Map<string, FlowEdge[]>()
  for (const edge of graph.edges) {
    const list = outgoing.get(edge.source) ?? []
    list.push(edge)
    outgoing.set(edge.source, list)
  }

  let current: FlowNode = start
  visitedNodeIds.push(current.id)
  addStep({ kind: 'enter', nodeId: current.id, message: `进入状态「${current.label}」` })
  const nodePath = [current.id]

  while (steps.length < MAX_STEPS) {
    if (current.kind === 'end') {
      addStep({ kind: 'end', nodeId: current.id, message: `到达终止状态「${current.label}」，流程结束` })
      return {
        steps,
        visitedNodeIds: unique(visitedNodeIds),
        visitedEdgeIds: unique(visitedEdgeIds),
        stoppedAtNodeId: current.id,
        status: 'terminated'
      }
    }

    const candidates = outgoing.get(current.id) ?? []
    const selected = selectEdge(current, candidates, variables)
    if (selected instanceof Error) {
      addStep({
        kind: 'error',
        nodeId: current.id,
        message: selected.message
      })
      return {
        steps,
        visitedNodeIds: unique(visitedNodeIds),
        visitedEdgeIds: unique(visitedEdgeIds),
        stoppedAtNodeId: current.id,
        status: candidates.some((edge) => edge.condition.trim() !== '') ? 'syntax-error' : 'dead-end'
      }
    }

    visitedEdgeIds.push(selected.id)
    addStep({
      kind: current.kind === 'decision' ? 'decision' : 'transition',
      nodeId: current.id,
      edgeId: selected.id,
      message: describeTransition(current, selected)
    })

    const next = nodeMap.get(selected.target)
    if (!next) {
      addStep({ kind: 'error', edgeId: selected.id, message: '转移目标状态不存在' })
      return {
        steps,
        visitedNodeIds: unique(visitedNodeIds),
        visitedEdgeIds: unique(visitedEdgeIds),
        status: 'dead-end'
      }
    }
    current = next
    visitedNodeIds.push(current.id)
    addStep({ kind: 'enter', nodeId: current.id, message: `进入状态「${current.label}」` })
    if (nodePath.includes(current.id)) {
      addStep({
        kind: 'error',
        nodeId: current.id,
        edgeId: selected.id,
        message: '状态路径重复出现，判定输入未改变，停止运行以避免无限循环'
      })
      return {
        steps,
        visitedNodeIds: unique(visitedNodeIds),
        visitedEdgeIds: unique(visitedEdgeIds),
        stoppedAtNodeId: current.id,
        status: 'cycle'
      }
    }
    nodePath.push(current.id)
  }

  addStep({ kind: 'error', nodeId: current.id, message: '运行步数超过上限，已停止' })
  return {
    steps,
    visitedNodeIds: unique(visitedNodeIds),
    visitedEdgeIds: unique(visitedEdgeIds),
    stoppedAtNodeId: current.id,
    status: 'cycle'
  }
}

function selectEdge(
  node: FlowNode,
  edges: FlowEdge[],
  variables: VariableValues
): FlowEdge | Error {
  if (edges.length === 0) {
    return new Error(`状态「${node.label}」没有任何出口转移`)
  }
  if (node.kind !== 'decision') {
    return edges[0]
  }
  const conditionalEdges: FlowEdge[] = []
  const fallbackEdges: FlowEdge[] = []
  for (const edge of edges) {
    if (edge.condition.trim() === '') {
      fallbackEdges.push(edge)
    } else {
      conditionalEdges.push(edge)
    }
  }
  for (const edge of conditionalEdges) {
    try {
      if (evaluateCondition(edge.condition, variables)) {
        return edge
      }
    } catch (error) {
      const reason = error instanceof Error ? error.message : '条件求值失败'
      return new Error(`转移「${edge.condition}」求值失败：${reason}`)
    }
  }
  if (fallbackEdges.length > 0) {
    return fallbackEdges[0]
  }
  return new Error(`判定「${node.label}」没有条件成立，且未配置 else 分支`)
}

function describeTransition(node: FlowNode, edge: FlowEdge): string {
  const condition = edge.condition.trim()
  if (node.kind === 'decision') {
    return condition
      ? `条件 "${condition}" 成立，沿转移 ${edge.id} 继续`
      : `沿 else 转移 ${edge.id} 继续`
  }
  return `沿转移 ${edge.id} 继续`
}

function unique(values: string[]): string[] {
  return [...new Set(values)]
}
