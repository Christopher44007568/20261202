import { SAMPLE_NODES, SAMPLE_STATE } from "./data.js";
import { ArchiveStore } from "./store.js";
import type { MoveOp } from "./types.js";
import { ArchiveTree } from "./components/archive-tree.js";
import type { DropRequest } from "./components/archive-tree.js";
import { MovePreview } from "./components/move-preview.js";
import { IssuePanel, RefList } from "./components/panels.js";

const store = new ArchiveStore(SAMPLE_NODES, SAMPLE_STATE);

const tree = document.querySelector<ArchiveTree>("archive-tree")!;
const preview = document.querySelector<MovePreview>("move-preview")!;
const issues = document.querySelector<IssuePanel>("issue-panel")!;
const refs = document.querySelector<RefList>("ref-list")!;
const carryBar = document.querySelector<HTMLElement>("#carry-bar")!;
const carryText = document.querySelector<HTMLElement>("#carry-text")!;
const undoBtn = document.querySelector<HTMLButtonElement>("#undo-btn")!;
const selCount = document.querySelector<HTMLElement>("#sel-count")!;

tree.init(store);
preview.init(store);
issues.init(store);
refs.init(store);

let carrying: string[] = [];

function setCarrying(ids: string[]): void {
  carrying = ids;
  tree.setCarrying(ids);
  carryBar.hidden = ids.length === 0;
  carryText.textContent =
    ids.length > 0
      ? `搬运中 ${ids.length} 项：移动到目标后按 Enter 或拖放，将弹出整批预览`
      : "";
}

function buildOps(ids: string[], target: DropRequest): MoveOp[] {
  return ids.map((nodeId, i) => ({
    nodeId,
    targetParentId: target.targetParentId,
    targetIndex: target.targetIndex < 0 ? -1 : target.targetIndex + i,
  }));
}

tree.addEventListener("pickup", (e) => {
  setCarrying((e as CustomEvent<string[]>).detail);
});

tree.addEventListener("cancel-pickup", () => setCarrying([]));

tree.addEventListener("drop-request", (e) => {
  if (carrying.length === 0) return;
  const target = (e as CustomEvent<DropRequest>).detail;
  const ops = buildOps(tree.treeOrder(carrying), target);
  preview.open(ops, () => {
    const result = store.applyBatch(ops);
    if (!result.ok) {
      // 原子失败：状态未被修改，仅提示
      alert(`整批移动已取消：\n${result.failures.map((f) => f.reason).join("\n")}`);
    }
  });
  setCarrying([]);
});

tree.addEventListener("selection-change", () => {
  selCount.textContent = `已选 ${store.selection.size} 项`;
});

document.addEventListener("reveal-node", (e) => {
  const id = (e as CustomEvent<string>).detail;
  let cur = store.parentOf(id);
  while (cur) {
    store.setExpanded(cur, true);
    cur = store.parentOf(cur);
  }
  tree.reveal(id);
});

function refreshChrome(): void {
  undoBtn.disabled = !store.canUndo();
}
store.subscribe(refreshChrome);
refreshChrome();

undoBtn.addEventListener("click", () => store.undo());
document.querySelector("#carry-cancel")!.addEventListener("click", () => setCarrying([]));

document.addEventListener("keydown", (e) => {
  if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "z") {
    e.preventDefault();
    store.undo();
  }
});
