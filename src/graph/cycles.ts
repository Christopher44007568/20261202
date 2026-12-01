import type { GraphEdge } from './types';

type Adj = Map<string, string[]>;

function buildAdj(nodeIds: string[], edges: GraphEdge[]): Adj {
  const adj: Adj = new Map(nodeIds.map((id) => [id, []]));
  for (const e of edges) {
    if (adj.has(e.from) && adj.has(e.to)) adj.get(e.from)!.push(e.to);
  }
  return adj;
}

/** Tarjan 强连通分量，仅返回“非平凡”分量：大小 > 1，或含自环的单节点。 */
export function nontrivialSCCs(nodeIds: string[], edges: GraphEdge[]): string[][] {
  const adj = buildAdj(nodeIds, edges);
  const index = new Map<string, number>();
  const low = new Map<string, number>();
  const onStack = new Set<string>();
  const stack: string[] = [];
  const result: string[][] = [];
  let counter = 0;

  const visit = (v: string) => {
    index.set(v, counter);
    low.set(v, counter);
    counter += 1;
    stack.push(v);
    onStack.add(v);
    for (const w of adj.get(v) ?? []) {
      if (!index.has(w)) {
        visit(w);
        low.set(v, Math.min(low.get(v)!, low.get(w)!));
      } else if (onStack.has(w)) {
        low.set(v, Math.min(low.get(v)!, index.get(w)!));
      }
    }
    if (low.get(v) === index.get(v)) {
      const scc: string[] = [];
      let w: string;
      do {
        w = stack.pop()!;
        onStack.delete(w);
        scc.push(w);
      } while (w !== v);
      const isSelfLoop = scc.length === 1 && (adj.get(scc[0]) ?? []).includes(scc[0]);
      if (scc.length > 1 || isSelfLoop) result.push(scc);
    }
  };

  for (const v of nodeIds) if (!index.has(v)) visit(v);
  return result;
}

/** 参与任意环的节点集合（准确、无遗漏）。 */
export function nodesInAnyCycle(nodeIds: string[], edges: GraphEdge[]): Set<string> {
  const inCycle = new Set<string>();
  for (const scc of nontrivialSCCs(nodeIds, edges)) for (const id of scc) inCycle.add(id);
  return inCycle;
}

/**
 * Johnson 算法：枚举图中所有基本环（elementary cycles）。
 * 返回的每个环是节点 id 序列 [v0, v1, ..., vk]，表示 v0→v1→...→vk→v0。
 */
export function findElementaryCycles(nodeIds: string[], edges: GraphEdge[]): string[][] {
  const cycles: string[][] = [];
  const remaining = [...nodeIds];

  while (remaining.length > 0) {
    const subEdges = edges.filter((e) => remaining.includes(e.from) && remaining.includes(e.to));
    const sccs = nontrivialSCCs(remaining, subEdges);
    if (sccs.length === 0) break;
    // 取最小起始节点所在的 SCC，保证每个基本环只报告一次
    const order = new Map(remaining.map((id, i) => [id, i]));
    sccs.sort((a, b) => Math.min(...a.map((v) => order.get(v)!)) - Math.min(...b.map((v) => order.get(v)!)));
    const scc = sccs[0];
    const start = scc.reduce((m, v) => (order.get(v)! < order.get(m)! ? v : m));

    const adj = buildAdj(scc, subEdges);
    const blocked = new Set<string>();
    const blockedBy = new Map<string, Set<string>>(scc.map((id) => [id, new Set()]));
    const stack: string[] = [];

    const unblock = (v: string) => {
      if (!blocked.delete(v)) return;
      for (const w of blockedBy.get(v) ?? []) unblock(w);
      blockedBy.get(v)!.clear();
    };

    const circuit = (v: string): boolean => {
      let found = false;
      stack.push(v);
      blocked.add(v);
      for (const w of adj.get(v) ?? []) {
        if (w === start) {
          cycles.push([...stack]);
          found = true;
        } else if (!blocked.has(w)) {
          if (circuit(w)) found = true;
        }
      }
      if (found) {
        unblock(v);
      } else {
        for (const w of adj.get(v) ?? []) blockedBy.get(w)!.add(v);
      }
      stack.pop();
      return found;
    };

    circuit(start);
    remaining.splice(remaining.indexOf(start), 1);
  }
  return cycles;
}
