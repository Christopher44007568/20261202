import type { ArchiveStore } from "../store.js";
import { KIND_DEPTH, KIND_LABEL } from "../types.js";

export interface DropRequest {
  targetParentId: string | null;
  targetIndex: number;
}

interface Row {
  id: string;
  depth: number;
}

type DropZone = "before" | "into" | "after";

/**
 * 目录树组件：鼠标拖放 + 全键盘操作。
 * 键盘：↑↓ 移动焦点，←→ 折叠/展开，空格 勾选，M 拾起，
 * Enter 在焦点处放下（弹出整批预览），Esc 取消拾起。
 */
export class ArchiveTree extends HTMLElement {
  private store!: ArchiveStore;
  private focusedId: string | null = null;
  /** 正在搬运的节点（拾起状态） */
  carrying: string[] = [];
  private dragIds: string[] = [];
  private dropMark: { id: string; zone: DropZone } | null = null;

  setCarrying(ids: string[]): void {
    this.carrying = ids;
    if (this.store) this.render();
  }

  init(store: ArchiveStore): void {
    this.store = store;
    this.store.subscribe(() => this.render());
    this.addEventListener("keydown", (e) => this.onKeydown(e));
    this.render();
  }

  private rows(): Row[] {
    const out: Row[] = [];
    const walk = (parentId: string | null, depth: number): void => {
      for (const id of this.store.childrenOf(parentId)) {
        out.push({ id, depth });
        if (this.store.isExpanded(id)) walk(id, depth + 1);
      }
    };
    walk(null, 0);
    return out;
  }

  private emit(name: string, detail: unknown): void {
    this.dispatchEvent(new CustomEvent(name, { detail, bubbles: true }));
  }

  // ---------- 渲染 ----------

  private render(): void {
    const rows = this.rows();
    if (!this.focusedId && rows[0]) this.focusedId = rows[0].id;
    this.textContent = "";
    const tree = document.createElement("div");
    tree.setAttribute("role", "tree");
    tree.setAttribute("aria-label", "档案目录树");
    tree.setAttribute("aria-multiselectable", "true");
    const issues = this.store.validate();
    const issueByNode = new Map<string, "error" | "warning">();
    for (const issue of issues)
      for (const id of issue.nodeIds)
        if (issue.level === "error" || !issueByNode.has(id))
          issueByNode.set(id, issue.level);

    for (const row of rows) {
      const node = this.store.node(row.id);
      if (!node) continue;
      const kids = this.store.childrenOf(row.id);
      const el = document.createElement("div");
      el.className = "row";
      el.setAttribute("role", "treeitem");
      el.dataset.id = row.id;
      el.style.setProperty("--depth", String(row.depth));
      el.tabIndex = row.id === this.focusedId ? 0 : -1;
      el.draggable = true;
      el.setAttribute("aria-level", String(row.depth + 1));
      el.setAttribute("aria-selected", String(this.store.selection.has(row.id)));
      if (node.kind !== "item")
        el.setAttribute("aria-expanded", String(this.store.isExpanded(row.id)));
      if (this.carrying.includes(row.id)) el.classList.add("carrying");
      if (this.dropMark?.id === row.id) el.classList.add(`drop-${this.dropMark.zone}`);

      const toggle = document.createElement("button");
      toggle.className = "toggle";
      toggle.tabIndex = -1;
      toggle.textContent = node.kind === "item" ? "·" : this.store.isExpanded(row.id) ? "▾" : "▸";
      toggle.setAttribute("aria-label", "展开/折叠");
      if (node.kind !== "item" && kids.length > 0) {
        toggle.addEventListener("click", () =>
          this.store.setExpanded(row.id, !this.store.isExpanded(row.id)),
        );
      } else toggle.disabled = node.kind === "item";

      const check = document.createElement("input");
      check.type = "checkbox";
      check.tabIndex = -1;
      check.checked = this.store.selection.has(row.id);
      check.setAttribute("aria-label", `选择 ${node.title}`);
      check.addEventListener("click", () => this.toggleSelect(row.id));

      const badge = document.createElement("span");
      badge.className = `badge kind-${node.kind}`;
      badge.textContent = KIND_LABEL[node.kind];

      const label = document.createElement("span");
      label.className = "label";
      label.textContent = `${node.code} ${node.title}`;

      el.append(toggle, check, badge, label);
      const mark = issueByNode.get(row.id);
      if (mark) {
        const dot = document.createElement("span");
        dot.className = `dot ${mark}`;
        dot.title = mark === "error" ? "存在错误" : "存在警告";
        el.append(dot);
      }

      el.addEventListener("click", (e) => {
        if (e.target === check || e.target === toggle) return;
        this.focusRow(row.id);
        if (e.ctrlKey || e.metaKey) this.toggleSelect(row.id);
      });
      el.addEventListener("focus", () => {
        this.focusedId = row.id;
        this.syncTabIndex();
      });
      this.wireDnD(el, row.id);
      tree.append(el);
    }
    this.append(tree);
  }

  private syncTabIndex(): void {
    for (const el of this.querySelectorAll<HTMLElement>(".row"))
      el.tabIndex = el.dataset.id === this.focusedId ? 0 : -1;
  }

  private focusRow(id: string): void {
    this.focusedId = id;
    this.syncTabIndex();
    this.querySelector<HTMLElement>(`.row[data-id="${CSS.escape(id)}"]`)?.focus();
  }

  private toggleSelect(id: string): void {
    if (this.store.selection.has(id)) this.store.selection.delete(id);
    else this.store.selection.add(id);
    this.emit("selection-change", [...this.store.selection]);
    this.render();
  }

  // ---------- 键盘 ----------

  private onKeydown(e: KeyboardEvent): void {
    const rows = this.rows();
    const idx = rows.findIndex((r) => r.id === this.focusedId);
    if (idx < 0) return;
    const row = rows[idx];
    if (!row) return;
    const id = row.id;
    const handled = () => e.preventDefault();

    switch (e.key) {
      case "ArrowDown":
        if (rows[idx + 1]) (handled(), this.focusRow(rows[idx + 1]!.id));
        break;
      case "ArrowUp":
        if (rows[idx - 1]) (handled(), this.focusRow(rows[idx - 1]!.id));
        break;
      case "Home":
        if (rows[0]) (handled(), this.focusRow(rows[0].id));
        break;
      case "End": {
        const last = rows[rows.length - 1];
        if (last) (handled(), this.focusRow(last.id));
        break;
      }
      case "ArrowRight": {
        handled();
        if (!this.store.isExpanded(id) && this.store.childrenOf(id).length > 0)
          this.store.setExpanded(id, true);
        else if (rows[idx + 1]?.depth === row.depth + 1) this.focusRow(rows[idx + 1]!.id);
        break;
      }
      case "ArrowLeft": {
        handled();
        if (this.store.isExpanded(id)) this.store.setExpanded(id, false);
        else {
          const parent = this.store.parentOf(id);
          if (parent) this.focusRow(parent);
        }
        break;
      }
      case " ":
        handled();
        this.toggleSelect(id);
        break;
      case "m":
      case "M": {
        handled();
        const ids =
          this.store.selection.size > 0
            ? this.treeOrder([...this.store.selection])
            : [id];
        this.emit("pickup", ids);
        break;
      }
      case "Enter": {
        if (this.carrying.length === 0) break;
        handled();
        const target = this.dropTargetFor(id);
        if (target) this.emit("drop-request", target);
        break;
      }
      case "Escape":
        if (this.carrying.length > 0) (handled(), this.emit("cancel-pickup", null));
        break;
    }
  }

  /** 依据焦点行计算落点：可作为父级则放入其中，否则放到它之后 */
  private dropTargetFor(rowId: string): DropRequest | null {
    const rowNode = this.store.node(rowId);
    const first = this.carrying[0] ? this.store.node(this.carrying[0]) : undefined;
    if (!rowNode || !first) return null;
    if (KIND_DEPTH[rowNode.kind] === KIND_DEPTH[first.kind] - 1)
      return { targetParentId: rowId, targetIndex: -1 };
    if (rowNode.kind === first.kind) {
      const parent = this.store.parentOf(rowId);
      const siblings = this.store.childrenOf(parent);
      return { targetParentId: parent, targetIndex: siblings.indexOf(rowId) + 1 };
    }
    return null;
  }

  treeOrder(ids: string[]): string[] {
    const order = new Map(this.rows().map((r, i) => [r.id, i]));
    return [...ids].sort((a, b) => (order.get(a) ?? 0) - (order.get(b) ?? 0));
  }

  /** 展开祖先并把焦点移动到指定节点（供问题面板跳转） */
  reveal(id: string): void {
    requestAnimationFrame(() => this.focusRow(id));
  }

  // ---------- 鼠标拖放 ----------

  private wireDnD(el: HTMLElement, id: string): void {
    el.addEventListener("dragstart", (e) => {
      const ids = this.store.selection.has(id)
        ? this.treeOrder([...this.store.selection])
        : [id];
      this.dragIds = ids;
      e.dataTransfer?.setData("text/plain", ids.join(","));
      if (e.dataTransfer) e.dataTransfer.effectAllowed = "move";
      this.emit("pickup", ids);
    });
    el.addEventListener("dragover", (e) => {
      if (this.dragIds.length === 0) return;
      const zone = this.zoneOf(el, e);
      const target = this.targetForZone(id, zone);
      if (!target || !this.canDropAll(target)) {
        this.dropMark = null;
        this.paintDropMark();
        return;
      }
      e.preventDefault();
      if (e.dataTransfer) e.dataTransfer.dropEffect = "move";
      this.dropMark = { id, zone };
      this.paintDropMark();
    });
    el.addEventListener("drop", (e) => {
      e.preventDefault();
      const zone = this.zoneOf(el, e);
      const target = this.targetForZone(id, zone);
      this.clearDrag();
      if (target) this.emit("drop-request", target);
    });
    el.addEventListener("dragleave", () => {
      if (this.dropMark?.id === id) {
        this.dropMark = null;
        this.paintDropMark();
      }
    });
    el.addEventListener("dragend", () => this.clearDrag());
  }

  private zoneOf(el: HTMLElement, e: DragEvent): DropZone {
    const rect = el.getBoundingClientRect();
    const ratio = (e.clientY - rect.top) / Math.max(rect.height, 1);
    const node = this.store.node(el.dataset.id ?? "");
    if (node && node.kind !== "item" && ratio > 0.3 && ratio < 0.7) return "into";
    return ratio <= 0.5 ? "before" : "after";
  }

  private targetForZone(rowId: string, zone: DropZone): DropRequest | null {
    if (zone === "into") return { targetParentId: rowId, targetIndex: -1 };
    const parent = this.store.parentOf(rowId);
    const siblings = this.store.childrenOf(parent);
    const at = siblings.indexOf(rowId);
    return { targetParentId: parent, targetIndex: zone === "before" ? at : at + 1 };
  }

  private canDropAll(target: DropRequest): boolean {
    return this.dragIds.every((dragId, i) =>
      this.store.checkMove({
        nodeId: dragId,
        targetParentId: target.targetParentId,
        targetIndex: target.targetIndex < 0 ? -1 : target.targetIndex + i,
      }).ok,
    );
  }

  private paintDropMark(): void {
    for (const el of this.querySelectorAll<HTMLElement>(".row")) {
      el.classList.remove("drop-before", "drop-into", "drop-after");
      if (this.dropMark && el.dataset.id === this.dropMark.id)
        el.classList.add(`drop-${this.dropMark.zone}`);
    }
  }

  private clearDrag(): void {
    this.dragIds = [];
    this.dropMark = null;
    this.paintDropMark();
  }
}

customElements.define("archive-tree", ArchiveTree);
