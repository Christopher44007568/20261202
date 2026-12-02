import type { ArchiveStore } from "../store.js";
import type { MoveOp } from "../types.js";
import { KIND_LABEL } from "../types.js";

/** 整批移动预览对话框：逐条列出移动项与校验结果，有错误时禁止确认。 */
export class MovePreview extends HTMLElement {
  private store!: ArchiveStore;
  private ops: MoveOp[] = [];
  private onConfirm: (() => void) | null = null;

  init(store: ArchiveStore): void {
    this.store = store;
  }

  open(ops: MoveOp[], onConfirm: () => void): void {
    this.ops = ops;
    this.onConfirm = onConfirm;
    this.render();
  }

  close(): void {
    this.ops = [];
    this.onConfirm = null;
    this.render();
  }

  private describe(op: MoveOp): string {
    const node = this.store.node(op.nodeId);
    const target = op.targetParentId
      ? this.store.codePathOf(op.targetParentId) ?? "?"
      : "顶层";
    return `${KIND_LABEL[node?.kind ?? "item"]} ${node?.code ?? op.nodeId}「${node?.title ?? ""}」 → ${target}`;
  }

  private render(): void {
    this.textContent = "";
    if (this.ops.length === 0) return;
    const results = this.store.preview(this.ops);
    const hasError = results.some((r) => !r.ok);

    const backdrop = document.createElement("div");
    backdrop.className = "backdrop";
    const dialog = document.createElement("div");
    dialog.className = "dialog";
    dialog.setAttribute("role", "dialog");
    dialog.setAttribute("aria-modal", "true");
    dialog.setAttribute("aria-label", "整批移动预览");

    const title = document.createElement("h2");
    title.textContent = `整批移动预览（${this.ops.length} 项）`;
    const list = document.createElement("ul");
    list.className = "preview-list";
    for (const r of results) {
      const li = document.createElement("li");
      li.className = r.ok ? "ok" : "fail";
      li.textContent = r.ok ? `✓ ${this.describe(r.op)}` : `✗ ${this.describe(r.op)}：${r.reason}`;
      list.append(li);
    }

    const hint = document.createElement("p");
    hint.className = "hint";
    hint.textContent = hasError
      ? "存在无法执行的移动，整批不会提交，请调整后重试。"
      : "确认后将整批提交；任一失败则全部回滚。";

    const footer = document.createElement("div");
    footer.className = "dialog-footer";
    const cancel = document.createElement("button");
    cancel.textContent = "取消";
    cancel.addEventListener("click", () => this.close());
    const confirm = document.createElement("button");
    confirm.textContent = "确认移动";
    confirm.className = "primary";
    confirm.disabled = hasError;
    confirm.addEventListener("click", () => {
      this.onConfirm?.();
      this.close();
    });
    footer.append(cancel, confirm);

    dialog.append(title, list, hint, footer);
    backdrop.append(dialog);
    backdrop.addEventListener("click", (e) => {
      if (e.target === backdrop) this.close();
    });
    this.append(backdrop);
    confirm.focus();
  }
}

customElements.define("move-preview", MovePreview);
