/** 条件支持的运算符 */
export type Operator = 'eq' | 'neq' | 'gt' | 'gte' | 'lt' | 'lte' | 'in' | 'not_in';

/** 条件节点上的一个谓词条件 */
export interface Condition {
  id: string;
  field: string;
  operator: Operator;
  /** 单值比较时为 string/number；in/not_in 时为数组 */
  value: string | number | Array<string | number>;
}

export type NodeType = 'condition' | 'role' | 'outcome';

export interface BaseNode {
  id: string;
  type: NodeType;
  title: string;
  x: number;
  y: number;
}

/** 条件节点：按 branches 顺序逐条匹配，首个命中者胜出，否则走 fallback */
export interface ConditionNode extends BaseNode {
  type: 'condition';
  branches: Branch[];
  /** 未命中任何分支时跳转的节点 id */
  fallback: string | null;
}

export interface Branch {
  id: string;
  label: string;
  conditions: Condition[];
  /** AND 组合；该分支命中后跳转的节点 id */
  target: string | null;
}

/** 角色节点：审批岗位，approver 为空串表示未分配 */
export interface RoleNode extends BaseNode {
  type: 'role';
  approver: string;
  /** 审批完成后跳转的节点 id */
  next: string | null;
}

export type OutcomeKind = 'approved' | 'rejected' | 'escalated';

/** 结果节点：规则链的终点 */
export interface OutcomeNode extends BaseNode {
  type: 'outcome';
  kind: OutcomeKind;
  note: string;
}

export type GraphNode = ConditionNode | RoleNode | OutcomeNode;

export interface Graph {
  rootId: string | null;
  nodes: GraphNode[];
}

/** 样例数据（本地管理） */
export type SampleValue = string | number | boolean;
export type SampleData = Record<string, SampleValue>;

export interface Sample {
  id: string;
  name: string;
  data: SampleData;
}

/** 追踪过程中的单步记录 */
export interface TraceStep {
  nodeId: string;
  kind: 'enter' | 'branch' | 'fallback' | 'role' | 'end';
  detail: string;
  /** 条件节点命中的分支 id（fallback 时为 null） */
  branchId?: string | null;
}

export interface TraceResult {
  sampleIndex: number;
  sampleId: string;
  sampleName: string;
  steps: TraceStep[];
  /** 命中路径上的节点 id（有序、去重保留首次顺序） */
  pathNodeIds: string[];
  /** 命中路径上的边 id */
  pathEdgeIds: string[];
  outcomeNodeId: string | null;
  error: string | null;
}

/** 两个互斥分支的重叠告警 */
export interface OverlapWarning {
  nodeId: string;
  branchAId: string;
  branchBId: string;
  /** 同时命中两个分支的样例序号（从 1 开始，面向用户） */
  sampleIndexes: number[];
}

export interface RoleReference {
  roleNodeId: string;
  /** 引用来源：条件分支 id、条件节点 fallback、或角色节点 next */
  fromNodeId: string;
  fromLabel: string;
}
