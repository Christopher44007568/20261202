import type {
  ArchiveNode,
  HierarchyState,
  Issue,
  MoveCheck,
  MoveOp,
  RefEntry,
} from "./types.js";
import { KIND_DEPTH, KIND_LABEL } from "./types.js";

const ROOT = "root";

function cloneState(state: HierarchyState): HierarchyState {
  const children: HierarchyState["children"] = {};
  for (const [key, list] of Object.entries(state.children)) children[key] = [...list];
  const placement: HierarchyState["placement"] = {};
  for (const [id, p] of Object.entries(state.placement)) placement[id] = { ...p };
  return { placement, children, expanded: [...state.expanded] };
}

export class ArchiveStore {
  readonly nodes: ReadonlyMap<string, ArchiveNode>;
  private state: HierarchyState;
  private undoStack: HierarchyState[] = [];
  private listeners = new Set<() => void>();
  /** 当前勾选（批量移动候选） */
  readonly selection = new Set<string>();

  constructor(nodes: Map<string, ArchiveNode>, initial: HierarchyState) {
    this.nodes = nodes;
    this.state = cloneState(initial);
  }

  subscribe(fn: () => void): () => void {
    this.listeners.add(fn);
    return () => this.listeners.delete(fn);
  }

  private emit(): void {
    for (const fn of this.listeners) fn();
  }

  // ---------- 只读查询 ----------

  get expanded(): ReadonlySet<string> {
    return new Set(this.state.expanded);
  }

  childrenOf(parentId: string | null): string[] {
    return [...(this.state.children[parentId ?? ROOT] ?? [])];
  }

  parentOf(id: string): string | null {
    return this.state.placement[id]?.parentId ?? null;
  }

  node(id: string): ArchiveNode | undefined {
    return this.nodes.get(id);
  }

  isExpanded(id: string): boolean {
    return this.state.expanded.includes(id);
  }

  /** 编号路径，如 "ZJ-001/AJ-101/WJ-1001" */
  codePathOf(id: string): string | null {
    const node = this.nodes.get(id);
    if (!node) return null;
    const parts: string[] = [node.code];
    let cur = this.parentOf(id);
    while (cur) {
      const parent = this.nodes.get(cur);
      if (!parent) return null;
      parts.unshift(parent.code);
      cur = this.parentOf(cur);
    }
    return parts.join("/");
  }

  isAncestor(ancestorId: string, id: string): boolean {
    let cur = this.parentOf(id);
    while (cur) {
      if (cur === ancestorId) return true;
      cur = this.parentOf(cur);
    }
    return false;
  }

  canUndo(): boolean {
    return this.undoStack.length > 0;
  }

  /** 干跑一批移动：在工作副本上逐条校验，不修改真实状态 */
  preview(ops: MoveOp[]): { op: MoveOp; ok: boolean; reason?: string }[] {
    const work = cloneState(this.state);
    const results: { op: MoveOp; ok: boolean; reason?: string }[] = [];
    for (const op of ops) {
      const check = this.checkMove(op, work);
      results.push({ op, ok: check.ok, ...(check.reason ? { reason: check.reason } : {}) });
      if (check.ok) applyToState(work, op);
    }
    return results;
  }

  // ---------- 展开状态 ----------

  setExpanded(id: string, open: boolean): void {
    const set = new Set(this.state.expanded);
    if (open) set.add(id);
    else set.delete(id);
    this.state.expanded = [...set];
    this.emit();
  }

  // ---------- 移动校验 ----------

  checkMove(op: MoveOp, state: HierarchyState = this.state): MoveCheck {
    const node = this.nodes.get(op.nodeId);
    if (!node) return { ok: false, reason: `节点 ${op.nodeId} 不存在` };
    if (op.targetParentId === op.nodeId)
      return { ok: false, reason: "不能移动到自身之下" };
    if (op.targetParentId) {
      const target = this.nodes.get(op.targetParentId);
      if (!target) return { ok: false, reason: "目标父节点不存在" };
      // 祖先移动到后代下会形成环，必须阻止（优先于类型检查报告）
      let cur: string | null = op.targetParentId;
      while (cur) {
        if (cur === op.nodeId)
          return { ok: false, reason: "不能把祖先移动到它的后代之下" };
        cur = state.placement[cur]?.parentId ?? null;
      }
      if (KIND_DEPTH[target.kind] !== KIND_DEPTH[node.kind] - 1)
        return {
          ok: false,
          reason: `${KIND_LABEL[node.kind]}不能放入${KIND_LABEL[target.kind]}之下`,
        };
    } else if (node.kind !== "fonds") {
      return { ok: false, reason: `只有卷宗可以位于顶层` };
    }
    const siblings = (state.children[op.targetParentId ?? ROOT] ?? []).filter(
      (id) => id !== op.nodeId,
    );
    for (const sibId of siblings) {
      const sib = this.nodes.get(sibId);
      if (sib && sib.code === node.code)
        return {
          ok: false,
          reason: `目标位置已存在相同编号 ${node.code}`,
        };
    }
    return { ok: true };
  }

  // ---------- 批量提交（原子） ----------

  /**
   * 先在工作副本上逐条校验并试排，任何一条失败则整体放弃，
   * 不修改真实状态，保证不会留下部分提交。
   */
  applyBatch(ops: MoveOp[]): { ok: boolean; failures: { op: MoveOp; reason: string }[] } {
    const work = cloneState(this.state);
    const failures: { op: MoveOp; reason: string }[] = [];
    for (const op of ops) {
      const check = this.checkMove(op, work);
      if (!check.ok) {
        failures.push({ op, reason: check.reason ?? "未知错误" });
        continue;
      }
      applyToState(work, op);
    }
    if (failures.length > 0) return { ok: false, failures };

    this.undoStack.push(cloneState(this.state));
    this.state = work;
    // 展开所有目标父节点，让移动结果可见
    const expanded = new Set(this.state.expanded);
    for (const op of ops) {
      let cur = op.targetParentId;
      while (cur) {
        expanded.add(cur);
        cur = this.state.placement[cur]?.parentId ?? null;
      }
    }
    this.state.expanded = [...expanded];
    this.selection.clear();
    this.emit();
    return { ok: true, failures: [] };
  }

  undo(): boolean {
    const prev = this.undoStack.pop();
    if (!prev) return false;
    this.state = prev;
    this.selection.clear();
    this.emit();
    return true;
  }

  // ---------- 实时校验 ----------

  validate(): Issue[] {
    const issues: Issue[] = [];
    // 重复编号：同一父节点下编号唯一
    for (const [key, list] of Object.entries(this.state.children)) {
      const seen = new Map<string, string[]>();
      for (const id of list) {
        const node = this.nodes.get(id);
        if (!node) continue;
        const group = seen.get(node.code) ?? [];
        group.push(id);
        seen.set(node.code, group);
      }
      for (const [code, ids] of seen) {
        if (ids.length > 1) {
          const where = key === ROOT ? "顶层" : `「${this.nodes.get(key)?.title ?? key}」下`;
          issues.push({
            level: "error",
            kind: "duplicate-code",
            message: `${where}存在 ${ids.length} 个重复编号 ${code}`,
            nodeIds: ids,
          });
        }
      }
    }
    // 失效链接
    for (const entry of this.refEntries()) {
      if (!entry.resolvedId) {
        const from = this.nodes.get(entry.fromId);
        issues.push({
          level: "error",
          kind: "broken-ref",
          message: `「${from?.title ?? entry.fromId}」引用的 ${entry.path} 已失效`,
          nodeIds: [entry.fromId],
        });
      }
    }
    // 空分支
    for (const node of this.nodes.values()) {
      if (node.kind === "item") continue;
      const kids = this.state.children[node.id] ?? [];
      if (kids.length === 0) {
        issues.push({
          level: "warning",
          kind: "empty-branch",
          message: `${KIND_LABEL[node.kind]}「${node.title}」(${node.code}) 是空分支`,
          nodeIds: [node.id],
        });
      }
    }
    return issues;
  }

  /** 引用清单：逐条解析编号路径 */
  refEntries(): RefEntry[] {
    const entries: RefEntry[] = [];
    for (const node of this.nodes.values()) {
      for (const path of node.refs) {
        entries.push({ fromId: node.id, path, resolvedId: this.resolvePath(path) });
      }
    }
    return entries;
  }

  private resolvePath(path: string): string | null {
    const codes = path.split("/").filter(Boolean);
    let list = this.state.children[ROOT] ?? [];
    let found: string | null = null;
    for (const code of codes) {
      found = list.find((id) => this.nodes.get(id)?.code === code) ?? null;
      if (!found) return null;
      list = this.state.children[found] ?? [];
    }
    return found;
  }
}

function applyToState(state: HierarchyState, op: MoveOp): void {
  const fromKey = state.placement[op.nodeId]?.parentId ?? ROOT;
  const fromList = state.children[fromKey];
  let fromIndex = -1;
  if (fromList) {
    fromIndex = fromList.indexOf(op.nodeId);
    if (fromIndex >= 0) fromList.splice(fromIndex, 1);
  }
  const toKey = op.targetParentId ?? ROOT;
  const toList = (state.children[toKey] ??= []);
  let index = op.targetIndex < 0 ? toList.length : op.targetIndex;
  // 同一父节点内向后移动时，先移除会使目标索引前移一位
  if (fromKey === toKey && fromIndex >= 0 && fromIndex < index) index -= 1;
  if (index > toList.length) index = toList.length;
  toList.splice(index, 0, op.nodeId);
  for (const [key, list] of Object.entries(state.children)) {
    list.forEach((id, i) => {
      const p = state.placement[id];
      if (p) {
        p.parentId = key === ROOT ? null : key;
        p.index = i;
      }
    });
  }
}
