export interface GraphNode {
  id: string;
  label: string;
  /** 负责人 */
  owner: string;
  /** 完成条件 */
  completionCondition: string;
  /** 层级：前置依赖必须位于更小（更早）的层级 */
  layer: number;
  x: number;
  y: number;
}

export interface GraphEdge {
  id: string;
  /** 前置依赖（先完成） */
  from: string;
  /** 依赖方（后完成） */
  to: string;
}

export interface Graph {
  nodes: GraphNode[];
  edges: GraphEdge[];
}

/** 一次事务中的连线操作 */
export type EdgeOp =
  | { kind: 'add'; edge: GraphEdge }
  | { kind: 'remove'; edgeId: string }
  | { kind: 'move'; edgeId: string; from: string; to: string };

export interface ValidationIssue {
  code: 'cycle' | 'layer' | 'duplicate' | 'missing-node' | 'self-loop';
  message: string;
  /** 参与环的节点 id（仅 cycle） */
  cycleNodes?: string[];
  edgeId?: string;
}

export interface HistoryEntry {
  id: number;
  label: string;
  ops: EdgeOp[];
  /** 逆操作，撤销时按相反顺序应用 */
  inverse: EdgeOp[];
}
