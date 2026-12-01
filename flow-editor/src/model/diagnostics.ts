import { evaluateCondition, extractVariables, validateCondition, type VariableValues } from './condition'
import type { FlowDiagnostic, FlowEdge, FlowGraph, FlowNode } from './types'

interface Leaf {
  name: string
  operator: string
  value: number
}

export function analyzeGraph(graph: FlowGraph): FlowDiagnostic[] {
  const diagnostics: FlowDiagnostic[] = []
  const nodeMap = new Map(graph.nodes.map((node) => [node.id, node]))
  const validEdges = filterInvalidEdges(graph, nodeMap, diagnostics)

  analyzeConditions(validEdges, diagnostics)
  analyzeStructure(graph, diagnostics)
  analyzeReachability(graph, validEdges, diagnostics)
  analyzeTerminalPaths(graph, validEdges, diagnostics)
  analyzeOverlaps(validEdges, diagnostics)
  return diagnostics
}

function analyzeStructure(graph: FlowGraph, diagnostics: FlowDiagnostic[]): void {
  const starts = graph.nodes.filter((node) => node.kind === 'start')
  const ends = graph.nodes.filter((node) => node.kind === 'end')
  if (starts.length === 0) {
    diagnostics.push({
      id: 'diagnostic-missing-start',
      code: 'structure',
      level: 'error',
      message: '流程图缺少开始状态',
      edgeIds: []
    })
  }
  if (starts.length > 1) {
    diagnostics.push({
      id: 'diagnostic-multiple-start',
      code: 'structure',
      level: 'warning',
      message: `存在 ${starts.length} 个开始状态，流程入口不唯一`,
      edgeIds: starts.map((node) => node.id)
    })
  }
  if (ends.length === 0) {
    diagnostics.push({
      id: 'diagnostic-missing-end',
      code: 'structure',
      level: 'error',
      message: '流程图缺少终止状态',
      edgeIds: []
    })
  }
  for (const node of graph.nodes) {
    const outgoing = graph.edges.filter((edge) => edge.source === node.id)
    if (node.kind === 'end' && outgoing.length > 0) {
      diagnostics.push({
        id: `diagnostic-end-outgoing-${node.id}`,
        code: 'structure',
        level: 'error',
        message: `终止状态 "${node.label}" 不应存在出口转移`,
        nodeId: node.id,
        edgeIds: outgoing.map((edge) => edge.id)
      })
    }
    if (node.kind === 'start' && outgoing.length === 0) {
      diagnostics.push({
        id: `diagnostic-start-no-edge-${node.id}`,
        code: 'structure',
        level: 'error',
        message: `开始状态 "${node.label}" 没有出口转移`,
        nodeId: node.id,
        edgeIds: []
      })
    }
  }
}

function filterInvalidEdges(
  graph: FlowGraph,
  nodeMap: Map<string, FlowNode>,
  diagnostics: FlowDiagnostic[]
): FlowEdge[] {
  return graph.edges.filter((edge) => {
    if (!nodeMap.has(edge.source) || !nodeMap.has(edge.target)) {
      diagnostics.push({
        id: `diagnostic-${edge.id}-invalid`,
        code: 'invalid-edge',
        level: 'error',
        message: `转移 ${edge.id} 引用了不存在的状态`,
        edgeIds: [edge.id]
      })
      return false
    }
    return true
  })
}

function analyzeConditions(edges: FlowEdge[], diagnostics: FlowDiagnostic[]): void {
  for (const edge of edges) {
    if (edge.condition.trim() === '') {
      continue
    }
    const error = validateCondition(edge.condition)
    if (error) {
      diagnostics.push({
        id: `diagnostic-${edge.id}-syntax`,
        code: 'condition-syntax',
        level: 'error',
        message: `转移条件 "${edge.condition}" 语法错误：${error}`,
        edgeIds: [edge.id]
      })
    }
  }
}

function analyzeReachability(
  graph: FlowGraph,
  edges: FlowEdge[],
  diagnostics: FlowDiagnostic[]
): void {
  const starts = graph.nodes.filter((node) => node.kind === 'start')
  const outgoing = groupOutgoing(edges)
  const reachable = new Set<string>()
  const queue: string[] = starts.map((node) => node.id)
  for (const id of queue) {
    reachable.add(id)
  }
  while (queue.length > 0) {
    const current = queue.shift() as string
    for (const edge of outgoing.get(current) ?? []) {
      if (!reachable.has(edge.target)) {
        reachable.add(edge.target)
        queue.push(edge.target)
      }
    }
  }
  if (starts.length === 0) {
    return
  }
  for (const node of graph.nodes) {
    if (!reachable.has(node.id)) {
      diagnostics.push({
        id: `diagnostic-${node.id}-unreachable`,
        code: 'unreachable',
        level: 'warning',
        message: `状态 "${node.label}" 不可达：没有任何路径能从开始状态到达它`,
        nodeId: node.id,
        edgeIds: []
      })
    }
  }
}

function analyzeTerminalPaths(
  graph: FlowGraph,
  edges: FlowEdge[],
  diagnostics: FlowDiagnostic[]
): void {
  const canReachEnd = new Set<string>()
  const incoming = new Map<string, Set<string>>()
  for (const edge of edges) {
    const sources = incoming.get(edge.target) ?? new Set<string>()
    sources.add(edge.source)
    incoming.set(edge.target, sources)
  }
  const queue: string[] = []
  for (const node of graph.nodes) {
    if (node.kind === 'end') {
      canReachEnd.add(node.id)
      queue.push(node.id)
    }
  }
  while (queue.length > 0) {
    const current = queue.shift() as string
    const predecessors = incoming.get(current)
    if (!predecessors) {
      continue
    }
    for (const source of predecessors) {
      if (!canReachEnd.has(source)) {
        canReachEnd.add(source)
        queue.push(source)
      }
    }
  }
  for (const node of graph.nodes) {
    if (node.kind === 'end' || canReachEnd.has(node.id)) {
      continue
    }
    diagnostics.push({
      id: `diagnostic-${node.id}-no-terminal`,
      code: 'missing-terminal',
      level: 'error',
      message: `状态 "${node.label}" 缺少终止路径：从这里出发无法到达终止状态`,
      nodeId: node.id,
      edgeIds: (edges.filter((edge) => edge.source === node.id) ?? []).map((edge) => edge.id)
    })
  }
}

function analyzeOverlaps(edges: FlowEdge[], diagnostics: FlowDiagnostic[]): void {
  const outgoing = groupOutgoing(edges)
  const reportedPairs = new Set<string>()
  for (const [sourceId, sourceEdges] of outgoing) {
    const decisionEdges = sourceEdges.filter(
      (edge) => edge.condition.trim() !== '' && validateCondition(edge.condition) === null
    )
    for (let leftIndex = 0; leftIndex < decisionEdges.length; leftIndex += 1) {
      for (let rightIndex = leftIndex + 1; rightIndex < decisionEdges.length; rightIndex += 1) {
        const left = decisionEdges[leftIndex]
        const right = decisionEdges[rightIndex]
        const overlapReason = findOverlap(sourceId, left.condition, right.condition)
        if (overlapReason) {
          const pairKey = [...[left.id, right.id]].sort().join(':')
          if (reportedPairs.has(pairKey)) {
            continue
          }
          reportedPairs.add(pairKey)
          diagnostics.push({
            id: `diagnostic-overlap-${pairKey}`,
            code: 'condition-overlap',
            level: 'warning',
            message: `状态 ${sourceId} 的转移条件存在重叠：${overlapReason}`,
            edgeIds: [left.id, right.id]
          })
        }
      }
    }
  }
}

function findOverlap(
  sourceId: string,
  leftExpression: string,
  rightExpression: string
): string | null {
  const normalizedLeft = leftExpression.replace(/\s+/g, ' ').trim()
  const normalizedRight = rightExpression.replace(/\s+/g, ' ').trim()
  if (normalizedLeft === normalizedRight) {
    return `"${leftExpression}" 与 "${rightExpression}" 完全相同（来源：${sourceId}）`
  }
  const leftVariables = new Set(extractVariables(leftExpression))
  const rightVariables = new Set(extractVariables(rightExpression))
  const sharedVariables = [...leftVariables].filter((name) => rightVariables.has(name))
  if (sharedVariables.length === 0) {
    return `"${leftExpression}" 与 "${rightExpression}" 依赖不同变量，可同时为真`
  }
  const variables = [...new Set([...leftVariables, ...rightVariables])].sort()
  for (const values of candidateAssignments(variables, leftExpression, rightExpression)) {
    try {
      if (
        evaluateCondition(leftExpression, values) &&
        evaluateCondition(rightExpression, values)
      ) {
        return `"${leftExpression}" 与 "${rightExpression}" 可在同一组变量下同时成立：${formatValues(values)}`
      }
    } catch {
      continue
    }
  }
  return null
}

function collectLeaves(expression: string): Leaf[] {
  const leaves: Leaf[] = []
  const pattern = /([A-Za-z_$][\w$]*)\s*(>=|<=|==|!=|>|<|=)\s*(-?\d+(?:\.\d+)?)/g
  let match: RegExpExecArray | null
  while ((match = pattern.exec(expression)) !== null) {
    leaves.push({
      name: match[1],
      operator: match[2] === '=' ? '==' : match[2],
      value: Number(match[3])
    })
  }
  const testPattern = /(?:^|&&|\|\||and|or|not|!|\(|\s)([A-Za-z_$][\w$]*)(?=\s*(?:&&|\|\||and|or|\)|$))/gi
  while ((match = testPattern.exec(expression)) !== null) {
    const name = match[1]
    if (['and', 'or', 'not'].includes(name.toLowerCase())) {
      continue
    }
    if (!leaves.some((leaf) => leaf.name === name)) {
      leaves.push({ name, operator: 'test', value: 0 })
    }
  }
  return leaves
}

function candidateAssignments(
  variables: string[],
  leftExpression: string,
  rightExpression: string
): VariableValues[] {
  const numericValues = new Set<number>([0, 1, -1, 5, 10, 100, -100])
  for (const expression of [leftExpression, rightExpression]) {
    for (const leaf of collectLeaves(expression)) {
      if (leaf.operator === 'test') continue
      numericValues.add(leaf.value)
      numericValues.add(leaf.value - 1)
      numericValues.add(leaf.value + 1)
    }
  }
  const numbers = [...numericValues].sort((left, right) => left - right)
  const booleanCombinations = variables
    .filter((name) => isBooleanVariable(name, leftExpression, rightExpression))
    .map((name) => [name, [true, false]] as const)
  const numericVariables = variables.filter(
    (name) => !booleanCombinations.some(([booleanName]) => booleanName === name)
  )
  const assignments: VariableValues[] = []
  const booleanBase: VariableValues = Object.fromEntries(
    booleanCombinations.map(([name]) => [name, true])
  )
  const numericBase: VariableValues = Object.fromEntries(
    numericVariables.map((name) => [name, 0])
  )
  for (const name of numericVariables) {
    for (const value of numbers) {
      assignments.push({ ...booleanBase, ...numericBase, [name]: value })
    }
  }
  for (const first of numbers) {
    for (const second of numbers) {
      if (numericVariables.length >= 2) {
        assignments.push({
          ...booleanBase,
          ...numericBase,
          [numericVariables[0]]: first,
          [numericVariables[1]]: second
        })
      }
    }
  }
  if (numericVariables.length === 0) {
    assignments.push(booleanBase)
  }
  return assignments
}

function isBooleanVariable(name: string, ...expressions: string[]): boolean {
  return expressions.some((expression) =>
    collectLeaves(expression).some((leaf) => leaf.name === name && leaf.operator === 'test')
  )
}

function formatValues(values: VariableValues): string {
  return Object.entries(values)
    .map(([name, value]) => `${name}=${String(value)}`)
    .join(', ')
}

function groupOutgoing(edges: FlowEdge[]): Map<string, FlowEdge[]> {
  const grouped = new Map<string, FlowEdge[]>()
  for (const edge of edges) {
    const list = grouped.get(edge.source) ?? []
    list.push(edge)
    grouped.set(edge.source, list)
  }
  return grouped
}
