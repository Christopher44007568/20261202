export type NodeKind = 'start' | 'action' | 'decision' | 'end'

export interface FlowNode {
  id: string
  kind: NodeKind
  label: string
  x: number
  y: number
}

export interface FlowEdge {
  id: string
  source: string
  target: string
  /** 判定节点上的布尔条件；空字符串表示无条件/else。 */
  condition: string
}

export interface FlowGraph {
  nodes: FlowNode[]
  edges: FlowEdge[]
}

export type DiagnosticLevel = 'error' | 'warning' | 'info'

export type DiagnosticCode =
  | 'unreachable'
  | 'missing-terminal'
  | 'condition-overlap'
  | 'condition-syntax'
  | 'invalid-edge'
  | 'structure'

export interface FlowDiagnostic {
  id: string
  code: DiagnosticCode
  level: DiagnosticLevel
  message: string
  nodeId?: string
  edgeIds: string[]
}

export type RunStepKind = 'enter' | 'transition' | 'decision' | 'end' | 'error'

export interface RunStep {
  index: number
  kind: RunStepKind
  nodeId?: string
  edgeId?: string
  message: string
}

export interface RunResult {
  steps: RunStep[]
  visitedNodeIds: string[]
  visitedEdgeIds: string[]
  stoppedAtNodeId?: string
  status: 'terminated' | 'dead-end' | 'cycle' | 'syntax-error' | 'missing-start'
}
