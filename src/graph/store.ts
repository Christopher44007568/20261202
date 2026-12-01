import type { EdgeOp, Graph, GraphEdge, HistoryEntry, ValidationIssue } from './types';
import { findElementaryCycles, nodesInAnyCycle } from './cycles';

export type CommitResult = { ok: true; entry: HistoryEntry } | { ok: false; issues: ValidationIssue[] };

function cloneGraph(g: Graph): Graph {
  return { nodes: g.nodes.map((n) => ({ ...n })), edges: g.edges.map((e) => ({ ...e })) };
}

function applyOp(graph: Graph, op: EdgeOp): void {
  switch (op.kind) {
    case 'add':
      graph.edges.push({ ...op.edge });
      break;
    case 'remove':
      graph.edges = graph.edges.filter((e) => e.id !== op.edgeId);
      break;
    case 'move': {
      const edge = graph.edges.find((e) => e.id === op.edgeId);
      if (edge) {
        edge.from = op.from;
        edge.to = op.to;
      }
      break;
    }
  }
}

/** 校验整图：自环、重复边、层级规则、环检测。 */
export function validateGraph(graph: Graph): ValidationIssue[] {
  const issues: ValidationIssue[] = [];
  const layerOf = new Map(graph.nodes.map((n) => [n.id, n.layer]));
  const seen = new Set<string>();

  for (const e of graph.edges) {
    if (e.from === e.to) {
      issues.push({ code: 'self-loop', message: `连线 ${e.id} 是自环（${e.from} → 自身）`, edgeId: e.id });
    }
    const key = `${e.from}->${e.to}`;
    if (seen.has(key)) {
      issues.push({ code: 'duplicate', message: `重复连线：${e.from} → ${e.to}`, edgeId: e.id });
    }
    seen.add(key);
    const lf = layerOf.get(e.from);
    const lt = layerOf.get(e.to);
    if (lf === undefined || lt === undefined) {
      issues.push({ code: 'missing-node', message: `连线 ${e.id} 引用了不存在的节点`, edgeId: e.id });
    } else if (lf >= lt) {
      issues.push({
        code: 'layer',
        message: `层级违规：${e.from}（L${lf}）→ ${e.to}（L${lt}），前置依赖必须位于更早层级`,
        edgeId: e.id,
      });
    }
  }

  const nodeIds = graph.nodes.map((n) => n.id);
  const cycles = findElementaryCycles(nodeIds, graph.edges);
  if (cycles.length > 0) {
    const participants = [...nodesInAnyCycle(nodeIds, graph.edges)];
    issues.push({
      code: 'cycle',
      message: `检测到 ${cycles.length} 个环：${cycles.map((c) => c.join(' → ') + ' → ' + c[0]).join('；')}`,
      cycleNodes: participants,
    });
  }
  return issues;
}

export class GraphStore {
  private graph: Graph;
  private history: HistoryEntry[] = [];
  private nextHistoryId = 1;
  private listeners = new Set<() => void>();

  constructor(initial: Graph) {
    this.graph = cloneGraph(initial);
  }

  getGraph(): Graph {
    return this.graph;
  }

  getHistory(): readonly HistoryEntry[] {
    return this.history;
  }

  subscribe(fn: () => void): () => void {
    this.listeners.add(fn);
    return () => this.listeners.delete(fn);
  }

  private emit() {
    for (const fn of this.listeners) fn();
  }

  /**
   * 以单个事务提交一批连线操作：先在草稿上应用并校验，
   * 任一校验失败则整体拒绝（图与历史均不变）；成功则作为一条历史记录写入。
   */
  commit(ops: EdgeOp[], label?: string): CommitResult {
    if (ops.length === 0) return { ok: false, issues: [{ code: 'missing-node', message: '空事务' }] };
    const draft = cloneGraph(this.graph);
    const inverse: EdgeOp[] = [];

    for (const op of ops) {
      switch (op.kind) {
        case 'add':
          inverse.push({ kind: 'remove', edgeId: op.edge.id });
          break;
        case 'remove': {
          const orig = draft.edges.find((e) => e.id === op.edgeId);
          if (!orig) return { ok: false, issues: [{ code: 'missing-node', message: `连线 ${op.edgeId} 不存在`, edgeId: op.edgeId }] };
          inverse.push({ kind: 'add', edge: { ...orig } });
          break;
        }
        case 'move': {
          const orig = draft.edges.find((e) => e.id === op.edgeId);
          if (!orig) return { ok: false, issues: [{ code: 'missing-node', message: `连线 ${op.edgeId} 不存在`, edgeId: op.edgeId }] };
          inverse.push({ kind: 'move', edgeId: op.edgeId, from: orig.from, to: orig.to });
          break;
        }
      }
      applyOp(draft, op);
    }

    const issues = validateGraph(draft);
    if (issues.length > 0) return { ok: false, issues };

    this.graph = draft;
    const entry: HistoryEntry = {
      id: this.nextHistoryId++,
      label: label ?? describeOps(ops),
      ops,
      inverse: inverse.reverse(),
    };
    this.history = [...this.history, entry];
    this.emit();
    return { ok: true, entry };
  }

  /** 撤销最近一次事务，恢复图结构；历史长度随之减一。 */
  undo(): HistoryEntry | null {
    const entry = this.history[this.history.length - 1];
    if (!entry) return null;
    this.history = this.history.slice(0, -1);
    const draft = cloneGraph(this.graph);
    for (const op of entry.inverse) applyOp(draft, op);
    this.graph = draft;
    this.emit();
    return entry;
  }

  /** 直接载入图（演示/初始化用，绕过校验并清空历史）。 */
  loadGraph(graph: Graph) {
    this.graph = cloneGraph(graph);
    this.history = [];
    this.emit();
  }

  /** 节点增删改（布局与标注，不参与连线事务校验）。 */
  mutateNodes(mutate: (nodes: Graph['nodes']) => void, cleanupEdges = false) {
    const draft = cloneGraph(this.graph);
    mutate(draft.nodes);
    if (cleanupEdges) {
      const ids = new Set(draft.nodes.map((n) => n.id));
      draft.edges = draft.edges.filter((e) => ids.has(e.from) && ids.has(e.to));
    }
    this.graph = draft;
    this.emit();
  }
}

function describeOps(ops: EdgeOp[]): string {
  const parts = ops.map((op) => {
    switch (op.kind) {
      case 'add':
        return `新增 ${op.edge.from}→${op.edge.to}`;
      case 'remove':
        return `删除 ${op.edgeId}`;
      case 'move':
        return `移动 ${op.edgeId} 为 ${op.from}→${op.to}`;
    }
  });
  return ops.length > 1 ? `批量连线（${ops.length} 项）：${parts.join('，')}` : parts[0];
}

export function edgeExists(edges: GraphEdge[], from: string, to: string): boolean {
  return edges.some((e) => e.from === from && e.to === to);
}
