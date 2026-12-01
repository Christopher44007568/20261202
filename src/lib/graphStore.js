import { derived, get, writable } from 'svelte/store';
import { createInitialData } from './dataset.js';

// 底层本地数据：只有“合并重复文献 / 移除孤立节点 / 重置”会修改它。
export const baseData = writable(createInitialData());

// 隐藏类筛选：只影响派生视图，绝不删除底层数据。
export const filters = writable({
  topicIds: null, // null = 全部主题可见；否则为 Set<topicId>
  direction: 'both', // 'both' | 'out' | 'in'（相对于选中节点）
  hideOrphans: false,
  hideUnsourced: false,
});

// 交互状态按节点 id 记录，与可见性解耦：恢复筛选后展开/选择仍然有效。
export const ui = writable({
  selectedId: null,
  expanded: new Set(),
  mergeSelection: new Set(),
});

function remapIdSet(set, mapping) {
  const next = new Set();
  for (const id of set) next.add(mapping.get(id) ?? id);
  return next;
}

export const view = derived([baseData, filters, ui], ([$data, $f, $ui]) => {
  const topicVisible = (p) => !$f.topicIds || $f.topicIds.has(p.topicId);
  let papers = $data.papers.filter(topicVisible);
  const visibleIds = new Set(papers.map((p) => p.id));

  let edges = $data.edges.filter((e) => visibleIds.has(e.from) && visibleIds.has(e.to));
  if ($f.hideUnsourced) edges = edges.filter((e) => e.sourced);

  const selectedId = $ui.selectedId;
  if (selectedId && visibleIds.has(selectedId) && $f.direction !== 'both') {
    edges = edges.filter((e) =>
      $f.direction === 'out' ? e.from === selectedId : e.to === selectedId,
    );
  }

  if ($f.hideOrphans) {
    const connected = new Set();
    for (const e of edges) {
      connected.add(e.from);
      connected.add(e.to);
    }
    papers = papers.filter((p) => connected.has(p.id));
  }

  return { topics: $data.topics, papers, edges };
});

export const actions = {
  toggleTopic(topicId) {
    filters.update((f) => {
      const all = get(baseData).topics.map((t) => t.id);
      const current = f.topicIds ? new Set(f.topicIds) : new Set(all);
      if (current.has(topicId)) current.delete(topicId);
      else current.add(topicId);
      return { ...f, topicIds: current.size === all.length ? null : current };
    });
  },
  setDirection(direction) {
    filters.update((f) => ({ ...f, direction }));
  },
  toggleHideOrphans() {
    filters.update((f) => ({ ...f, hideOrphans: !f.hideOrphans }));
  },
  toggleHideUnsourced() {
    filters.update((f) => ({ ...f, hideUnsourced: !f.hideUnsourced }));
  },
  select(id) {
    ui.update((s) => ({ ...s, selectedId: s.selectedId === id ? null : id }));
  },
  toggleExpand(id) {
    ui.update((s) => {
      const expanded = new Set(s.expanded);
      if (expanded.has(id)) expanded.delete(id);
      else expanded.add(id);
      return { ...s, expanded };
    });
  },
  toggleMergeSelect(id) {
    ui.update((s) => {
      const mergeSelection = new Set(s.mergeSelection);
      if (mergeSelection.has(id)) mergeSelection.delete(id);
      else mergeSelection.add(id);
      return { ...s, mergeSelection };
    });
  },
  clearMergeSelection() {
    ui.update((s) => ({ ...s, mergeSelection: new Set() }));
  },
};

// 合并重复文献：把 mergeSelection 中的文献并入 keepId，重写边并去重。
actions.mergeDuplicates = function mergeDuplicates(keepId) {
  const { mergeSelection } = get(ui);
  const absorbed = [...mergeSelection].filter((id) => id !== keepId);
  if (!absorbed.length) return;

  baseData.update((data) => {
    const mapping = new Map(absorbed.map((id) => [id, keepId]));
    const papers = data.papers
      .filter((p) => !absorbed.includes(p.id))
      .map((p) =>
        p.id === keepId
          ? {
              ...p,
              source: p.source ?? absorbed.map((id) => data.papers.find((q) => q.id === id)?.source).find(Boolean) ?? null,
              mergedFrom: [...(p.mergedFrom ?? []), ...absorbed],
            }
          : p,
      );

    const seen = new Set();
    const edges = [];
    for (const e of data.edges) {
      const from = mapping.get(e.from) ?? e.from;
      const to = mapping.get(e.to) ?? e.to;
      if (from === to) continue; // 合并产生的自环直接丢弃
      const key = `${from}->${to}`;
      if (seen.has(key)) {
        // 重复边：若任一副本有来源，则保留为已溯源
        const existing = edges.find((x) => `${x.from}->${x.to}` === key);
        existing.sourced = existing.sourced || e.sourced;
        continue;
      }
      seen.add(key);
      edges.push({ ...e, from, to });
    }
    return { ...data, papers, edges };
  });

  ui.update((s) => {
    const mapping = new Map(absorbed.map((id) => [id, keepId]));
    return {
      selectedId: s.selectedId && absorbed.includes(s.selectedId) ? keepId : s.selectedId,
      expanded: remapIdSet(s.expanded, mapping),
      mergeSelection: new Set(),
    };
  });
};

// 移除孤立节点：这是清理操作，会真正修改本地数据（可用 resetData 恢复）。
actions.removeOrphans = function removeOrphans() {
  let removed = [];
  baseData.update((data) => {
    const connected = new Set();
    for (const e of data.edges) {
      connected.add(e.from);
      connected.add(e.to);
    }
    removed = data.papers.filter((p) => !connected.has(p.id)).map((p) => p.id);
    if (!removed.length) return data;
    return { ...data, papers: data.papers.filter((p) => connected.has(p.id)) };
  });
  if (removed.length) {
    ui.update((s) => ({
      selectedId: removed.includes(s.selectedId) ? null : s.selectedId,
      expanded: new Set([...s.expanded].filter((id) => !removed.includes(id))),
      mergeSelection: new Set([...s.mergeSelection].filter((id) => !removed.includes(id))),
    }));
  }
  return removed.length;
};

actions.resetData = function resetData() {
  baseData.set(createInitialData());
  filters.set({ topicIds: null, direction: 'both', hideOrphans: false, hideUnsourced: false });
  ui.set({ selectedId: null, expanded: new Set(), mergeSelection: new Set() });
};
