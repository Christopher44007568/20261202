import type { DependencyEdge, EditorState } from './types';

export interface Adjacency {
  /** nodeId -> 后继（依赖该节点的节点） */
  out: Map<string, string[]>;
  /** nodeId -> 前驱（该节点依赖的节点） */
  in: Map<string, string[]>;
}

export function buildAdjacency(edges: DependencyEdge[]): Adjacency {
  const out = new Map<string, string[]>();
  const inn = new Map<string, string[]>();
  const add = (map: Map<string, string[]>, key: string, value: string) => {
    const list = map.get(key);
    if (list) list.push(value);
    else map.set(key, [value]);
  };
  for (const edge of edges) {
    add(out, edge.from, edge.to);
    add(inn, edge.to, edge.from);
  }
  return { out, in: inn };
}

/**
 * 边完整性校验：每条依赖边的两个端点都必须指向当前存在的零件节点。
 * 拆分子装配后用它保证“不允许依赖边指向不存在的节点”。
 */
export function findDanglingEdges(state: Pick<EditorState, 'nodes' | 'edges'>): DependencyEdge[] {
  const ids = new Set(state.nodes.map((node) => node.id));
  return state.edges.filter((edge) => !ids.has(edge.from) || !ids.has(edge.to));
}

export function assertEdgesIntact(state: Pick<EditorState, 'nodes' | 'edges'>): void {
  const dangling = findDanglingEdges(state);
  if (dangling.length > 0) {
    const ids = dangling.map((edge) => edge.id).join(', ');
    throw new Error(`依赖边 ${ids} 指向了不存在的节点`);
  }
}

/** 从 start 出发沿依赖边（from -> to）可到达的全部节点，含 start */
export function reachableFrom(edges: DependencyEdge[], start: string): Set<string> {
  const { out } = buildAdjacency(edges);
  const seen = new Set<string>([start]);
  const stack = [start];
  while (stack.length > 0) {
    const current = stack.pop() as string;
    for (const next of out.get(current) ?? []) {
      if (!seen.has(next)) {
        seen.add(next);
        stack.push(next);
      }
    }
  }
  return seen;
}

/** a 与 b 是否存在任意方向的先后依赖路径（即二者不能同时装配） */
export function areOrdered(edges: DependencyEdge[], a: string, b: string): boolean {
  return reachableFrom(edges, a).has(b) || reachableFrom(edges, b).has(a);
}

/** 新增边 from -> to 是否会制造环（含自环与重复边判断） */
export function wouldCreateCycle(edges: DependencyEdge[], from: string, to: string): boolean {
  if (from === to) return true;
  if (edges.some((edge) => edge.from === from && edge.to === to)) return true;
  return reachableFrom(edges, to).has(from);
}

/** Kahn 分层：返回每个节点所在的并行层；出现环时返回环上节点 id */
export function kahnLevels(
  nodeIds: string[],
  edges: DependencyEdge[],
): { levels: string[][]; cycleNodeIds: string[] } {
  const { in: inn, out } = buildAdjacency(edges);
  const indegree = new Map<string, number>();
  for (const id of nodeIds) indegree.set(id, inn.get(id)?.length ?? 0);

  let current = nodeIds.filter((id) => (indegree.get(id) ?? 0) === 0);
  const remaining = new Set(nodeIds);
  const levels: string[][] = [];

  while (current.length > 0) {
    levels.push(current.slice().sort());
    const next: string[] = [];
    for (const id of current) {
      remaining.delete(id);
      for (const successor of out.get(id) ?? []) {
        const degree = (indegree.get(successor) ?? 0) - 1;
        indegree.set(successor, degree);
        if (degree === 0) next.push(successor);
      }
    }
    current = next.sort();
  }

  return { levels, cycleNodeIds: [...remaining].sort() };
}
