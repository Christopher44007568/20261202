import { derived, get, writable } from 'svelte/store';
import type {
  Conflict,
  Decision,
  Doc,
  FilterKey,
  PersistedState,
  ReviewItem,
  ReviewStatus,
  UndoEntry,
} from './types';
import { generateSeed } from './seed';
import { reanchorItems, orphanItemsOfDoc } from './anchors';
import { TAB_ID, loadState, onExternalState, saveState } from './persistence';

export const docs = writable<Doc[]>([]);
export const items = writable<ReviewItem[]>([]);
export const filter = writable<FilterKey>('pending');
export const cursorId = writable<string | null>(null);
export const detailId = writable<string | null>(null);
export const conflicts = writable<Conflict[]>([]);
export const undoStack = writable<UndoEntry[]>([]);
export const notice = writable<string | null>(null);

let positions: Partial<Record<FilterKey, string>> = {};

function snapshot(): PersistedState {
  return { docs: get(docs), items: get(items), positions };
}

function persist(): void {
  saveState(snapshot());
}

export function setNotice(msg: string): void {
  notice.set(msg);
}

export function initStore(): void {
  const saved = loadState();
  if (saved) {
    docs.set(saved.docs);
    items.set(saved.items);
    positions = saved.positions ?? {};
  } else {
    const seed = generateSeed();
    docs.set(seed.docs);
    items.set(seed.items);
    persist();
  }
  onExternalState(applyExternal);
}

export const filteredItems = derived([items, filter], ([$items, $filter]) => {
  if ($filter === 'all') return $items.filter((i) => !i.orphaned);
  if ($filter === 'orphaned') return $items.filter((i) => i.orphaned);
  return $items.filter((i) => !i.orphaned && statusOf(i) === $filter);
});

export function statusOf(item: ReviewItem): ReviewStatus {
  return item.decision ? item.decision.status : 'pending';
}

export const counts = derived(items, ($items) => {
  const c: Record<FilterKey, number> = { all: 0, pending: 0, approved: 0, returned: 0, orphaned: 0 };
  for (const i of $items) {
    if (i.orphaned) {
      c.orphaned++;
    } else {
      c.all++;
      c[statusOf(i)]++;
    }
  }
  return c;
});

/** 切换筛选：记住当前筛选下的位置，恢复目标筛选的上次位置。 */
export function setFilter(next: FilterKey): void {
  const prev = get(filter);
  if (prev === next) return;
  const cur = get(cursorId);
  if (cur) positions[prev] = cur;
  filter.set(next);
  detailId.set(null);
  const list = get(filteredItems);
  const remembered = positions[next];
  const restored = remembered && list.some((i) => i.id === remembered) ? remembered : (list[0]?.id ?? null);
  cursorId.set(restored);
  persist();
}

export function setCursor(id: string | null): void {
  cursorId.set(id);
  if (id) positions[get(filter)] = id;
}

/** 双击打开详情；关闭后光标停留在该项，位置可恢复。 */
export function openDetail(id: string): void {
  setCursor(id);
  detailId.set(id);
  persist();
}

export function closeDetail(): void {
  detailId.set(null);
}

function makeDecision(status: 'approved' | 'returned', prev: Decision | null): Decision {
  return { status, tabId: TAB_ID, at: Date.now(), version: (prev?.version ?? 0) + 1 };
}

export function decide(id: string, status: 'approved' | 'returned'): void {
  items.update((list) =>
    list.map((i) => (i.id === id ? { ...i, decision: makeDecision(status, i.decision) } : i)),
  );
  persist();
}

export function addAnnotation(id: string, text: string): void {
  const trimmed = text.trim();
  if (!trimmed) return;
  items.update((list) =>
    list.map((i) =>
      i.id === id
        ? {
            ...i,
            annotations: [
              ...i.annotations,
              { id: `ann-${Date.now().toString(36)}`, author: TAB_ID, text: trimmed, at: Date.now() },
            ],
          }
        : i,
    ),
  );
  persist();
}

/** 批量处理当前筛选下的待处理项，整批压入一条撤销记录，可一次撤销。 */
export function batchDecide(status: 'approved' | 'returned'): number {
  const targets = get(filteredItems).filter((i) => !i.decision);
  if (targets.length === 0) return 0;
  const prev: Record<string, Decision | null> = {};
  const ids = new Set(targets.map((t) => t.id));
  items.update((list) =>
    list.map((i) => {
      if (!ids.has(i.id)) return i;
      prev[i.id] = i.decision;
      return { ...i, decision: makeDecision(status, i.decision) };
    }),
  );
  undoStack.update((s) => [
    ...s,
    { label: `批量${status === 'approved' ? '通过' : '退回'} ${targets.length} 项`, at: Date.now(), prev },
  ]);
  persist();
  return targets.length;
}

export function undo(): UndoEntry | null {
  const stack = get(undoStack);
  const entry = stack[stack.length - 1];
  if (!entry) return null;
  undoStack.set(stack.slice(0, -1));
  items.update((list) =>
    list.map((i) => (i.id in entry.prev ? { ...i, decision: entry.prev[i.id] } : i)),
  );
  persist();
  return entry;
}

/** 文档内容变更：重新定位锚点，报告漂移/孤立数量。 */
export function editDoc(docId: string, content: string): { drifted: number; orphaned: number } {
  let doc = get(docs).find((d) => d.id === docId);
  if (!doc) return { drifted: 0, orphaned: 0 };
  doc = { ...doc, content, version: doc.version + 1 };
  docs.update((list) => list.map((d) => (d.id === docId ? doc! : d)));
  const result = reanchorItems(get(items), doc);
  items.set(result.items);
  persist();
  return { drifted: result.driftedCount, orphaned: result.orphanedCount };
}

/** 删除源文档：相关审校项进入孤立清单，已处理决定保留。 */
export function deleteDoc(docId: string): number {
  docs.update((list) => list.map((d) => (d.id === docId ? { ...d, deleted: true } : d)));
  const before = get(items);
  const affected = before.filter((i) => i.anchor.docId === docId && !i.orphaned).length;
  items.set(orphanItemsOfDoc(before, docId));
  persist();
  return affected;
}

/**
 * 合并其他标签页写入的状态。
 * 同一审校项两边都做出了不同决定 -> 记录冲突，本地保留自己的决定，等待用户裁决。
 * 批注按 id 求并集；文档取版本号较大者。
 */
function applyExternal(remote: PersistedState): void {
  const localItems = get(items);
  const remoteById = new Map(remote.items.map((i) => [i.id, i]));
  const newConflicts: Conflict[] = [];
  const merged = localItems.map((local) => {
    const r = remoteById.get(local.id);
    if (!r) return local;
    let decision = local.decision;
    const rd = r.decision;
    if (rd && rd.tabId !== TAB_ID) {
      if (!local.decision) {
        decision = rd;
      } else if (
        local.decision.tabId === TAB_ID &&
        (local.decision.status !== rd.status || local.decision.at !== rd.at)
      ) {
        newConflicts.push({ itemId: local.id, local: local.decision, remote: rd });
      }
    }
    const annIds = new Set(local.annotations.map((a) => a.id));
    const annotations = [...local.annotations, ...r.annotations.filter((a) => !annIds.has(a.id))];
    return {
      ...local,
      decision,
      annotations,
      orphaned: local.orphaned || r.orphaned,
      orphanReason: local.orphanReason ?? r.orphanReason,
      anchor: r.anchor.drifted && !local.anchor.drifted ? r.anchor : local.anchor,
    };
  });
  items.set(merged);
  const localDocs = get(docs);
  const remoteDocsById = new Map(remote.docs.map((d) => [d.id, d]));
  docs.set(
    localDocs.map((d) => {
      const rd = remoteDocsById.get(d.id);
      return rd && rd.version > d.version ? rd : d;
    }),
  );
  if (newConflicts.length > 0) {
    conflicts.update((existing) => {
      const known = new Set(existing.map((c) => c.itemId));
      return [...existing, ...newConflicts.filter((c) => !known.has(c.itemId))];
    });
  }
}

/** 冲突裁决：保留本地 -> 提升版本号重新广播；接受远端 -> 覆盖本地决定。 */
export function resolveConflict(itemId: string, choice: 'mine' | 'theirs'): void {
  const conflict = get(conflicts).find((c) => c.itemId === itemId);
  if (!conflict) return;
  if (choice === 'mine') {
    items.update((list) =>
      list.map((i) =>
        i.id === itemId && i.decision ? { ...i, decision: { ...i.decision, version: i.decision.version + 1 } } : i,
      ),
    );
  } else {
    items.update((list) => list.map((i) => (i.id === itemId ? { ...i, decision: conflict.remote } : i)));
  }
  conflicts.update((list) => list.filter((c) => c.itemId !== itemId));
  persist();
}

/** 键盘顺序处理：在当前筛选列表内移动光标。 */
export function moveCursor(delta: number): void {
  const list = get(filteredItems);
  if (list.length === 0) return;
  const cur = get(cursorId);
  const idx = cur ? list.findIndex((i) => i.id === cur) : -1;
  const next = Math.min(list.length - 1, Math.max(0, idx + delta));
  setCursor(list[next].id);
}

export function decideCursor(status: 'approved' | 'returned'): void {
  const cur = get(cursorId);
  if (cur) decide(cur, status);
}
