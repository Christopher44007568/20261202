export type DependencyKind = 'root' | 'runtime' | 'dev' | 'peer' | 'optional';

export type EdgeKind = Exclude<DependencyKind, 'root'>;

export type ViewFilter = 'all' | 'conflicts' | 'cycles';

export interface DependencyNode {
  id: string;
  name: string;
  version: string;
  kind: DependencyKind;
  description?: string;
  x: number;
  y: number;
}

export interface DependencyEdge {
  id: string;
  from: string;
  to: string;
  constraint: string;
  kind: EdgeKind;
}

export interface DependencyProject {
  schemaVersion: 1;
  name: string;
  version: string;
  source: string;
  importedAt: string;
  nodes: DependencyNode[];
  edges: DependencyEdge[];
  collapsed: string[];
}

export interface ConflictGroup {
  name: string;
  versions: string[];
  nodes: DependencyNode[];
  nodeIds: Set<string>;
}

export interface CycleGroup {
  id: string;
  nodeIds: string[];
  edgeIds: string[];
  label: string;
}

export interface CycleAnalysis {
  nodeIds: Set<string>;
  edgeIds: Set<string>;
  groups: CycleGroup[];
}

export interface VisibleGraph {
  nodes: DependencyNode[];
  edges: DependencyEdge[];
  visibleIds: Set<string>;
  highlightedIds: Set<string>;
  contextIds: Set<string>;
  collapsedChildCount: Map<string, number>;
}

export interface LayoutPosition {
  x: number;
  y: number;
}

export interface GraphStats {
  nodes: number;
  edges: number;
  packages: number;
  conflicts: number;
  cycles: number;
  collapsed: number;
}

export const NODE_WIDTH = 204;
export const NODE_HEIGHT = 68;
export const ROOT_WIDTH = 224;
export const ROOT_HEIGHT = 78;

export const KIND_LABEL: Record<DependencyKind, string> = {
  root: '根项目',
  runtime: '运行时',
  dev: '开发依赖',
  peer: '对等依赖',
  optional: '可选依赖',
};

export const FILTER_LABEL: Record<ViewFilter, string> = {
  all: '全部节点',
  conflicts: '版本冲突',
  cycles: '循环依赖',
};
