import type { ArchiveStore } from "../store.js";

/** 实时问题面板：重复编号 / 失效链接 / 空分支 */
export class IssuePanel extends HTMLElement {
  init(store: ArchiveStore): void {
    const render = (): void => {
      const issues = store.validate();
      const errors = issues.filter((i) => i.level === "error").length;
      const warnings = issues.length - errors;
      this.textContent = "";
      const head = document.createElement("h2");
      head.textContent = `实时检测（错误 ${errors} / 警告 ${warnings}）`;
      const list = document.createElement("ul");
      list.className = "issue-list";
      if (issues.length === 0) {
        const li = document.createElement("li");
        li.className = "clean";
        li.textContent = "✓ 未发现问题";
        list.append(li);
      }
      for (const issue of issues) {
        const li = document.createElement("li");
        li.className = issue.level;
        li.textContent = issue.message;
        const first = issue.nodeIds[0];
        if (first) {
          li.tabIndex = 0;
          li.setAttribute("role", "button");
          const jump = (): void => {
            this.dispatchEvent(
              new CustomEvent("reveal-node", { detail: first, bubbles: true }),
            );
          };
          li.addEventListener("click", jump);
          li.addEventListener("keydown", (e) => {
            if (e.key === "Enter") jump();
          });
        }
        list.append(li);
      }
      this.append(head, list);
    };
    store.subscribe(render);
    render();
  }
}

/** 引用清单面板：逐条显示引用解析结果 */
export class RefList extends HTMLElement {
  init(store: ArchiveStore): void {
    const render = (): void => {
      const entries = store.refEntries();
      this.textContent = "";
      const head = document.createElement("h2");
      head.textContent = `引用清单（${entries.length} 条）`;
      const list = document.createElement("ul");
      list.className = "ref-list";
      for (const entry of entries) {
        const from = store.node(entry.fromId);
        const li = document.createElement("li");
        li.className = entry.resolvedId ? "ok" : "broken";
        const status = entry.resolvedId ? "有效" : "失效";
        li.textContent = `[${status}] ${from?.code ?? entry.fromId}「${from?.title ?? ""}」 → ${entry.path}`;
        list.append(li);
      }
      this.append(head, list);
    };
    store.subscribe(render);
    render();
  }
}

customElements.define("issue-panel", IssuePanel);
customElements.define("ref-list", RefList);
