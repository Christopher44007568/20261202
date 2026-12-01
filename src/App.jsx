import { useEffect, useMemo, useState } from "react";
import { CATEGORIES, CONCEPTS, RELATIONS, SOURCES } from "./data";
import {
  dissolveGroup,
  getDisplayId,
  mergeConcepts,
  projectGraph,
  splitMember,
} from "./model";
import {
  ALL_SOURCE_IDS,
  downloadSnapshot,
  loadWorkspaceState,
  persistWorkspaceState,
} from "./workspace";
import DetailPanel from "./components/DetailPanel";
import GraphCanvas from "./components/GraphCanvas";
import HistoryDialog from "./components/HistoryDialog";
import Icon from "./components/Icons";
import MergeDialog from "./components/MergeDialog";
import Sidebar from "./components/Sidebar";

const ALL_SOURCE_SET = new Set(ALL_SOURCE_IDS);
const categoryOrder = Object.keys(CATEGORIES);

function App() {
  const [state, setState] = useState(loadWorkspaceState);
  const [mergeOpen, setMergeOpen] = useState(false);
  const [historyOpen, setHistoryOpen] = useState(false);
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const [toast, setToast] = useState(null);

  useEffect(() => {
    persistWorkspaceState(state);
  }, [state]);

  useEffect(() => {
    if (!toast) return undefined;
    const timer = window.setTimeout(() => setToast(null), 3600);
    return () => window.clearTimeout(timer);
  }, [toast]);

  useEffect(() => {
    const handleShortcut = (event) => {
      if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === "k") {
        event.preventDefault();
        document.getElementById("concept-search")?.focus();
      }
    };
    document.addEventListener("keydown", handleShortcut);
    return () => document.removeEventListener("keydown", handleShortcut);
  }, []);

  const selectedSources = useMemo(
    () => new Set(state.selectedSources),
    [state.selectedSources],
  );
  const graph = useMemo(
    () =>
      projectGraph(
        CONCEPTS,
        RELATIONS,
        state.groups,
        selectedSources,
        state.search,
      ),
    [selectedSources, state.groups, state.search],
  );
  const allGraph = useMemo(
    () => projectGraph(CONCEPTS, RELATIONS, state.groups, ALL_SOURCE_SET, ""),
    [state.groups],
  );
  const selectedNode = graph.displayById.get(state.selectedId) ?? null;
  const sortedNodes = useMemo(
    () =>
      [...graph.nodes].sort((left, right) => {
        const categoryDelta =
          categoryOrder.indexOf(left.concept.category) -
          categoryOrder.indexOf(right.concept.category);
        return categoryDelta || left.title.localeCompare(right.title, "zh-CN");
      }),
    [graph.nodes],
  );
  const mergeCandidates = useMemo(() => {
    const selectedMemberIds = new Set(selectedNode?.memberIds ?? []);
    return allGraph.nodes.filter(
      (node) => !node.memberIds.some((id) => selectedMemberIds.has(id)),
    );
  }, [allGraph.nodes, selectedNode]);

  const showToast = (message) => {
    setToast({ id: Date.now(), message });
  };

  const selectNode = (id) => {
    setState((current) => ({ ...current, selectedId: id }));
    setSidebarOpen(false);
  };

  const toggleSource = (sourceId) => {
    setState((current) => {
      const next = new Set(current.selectedSources);
      if (next.has(sourceId)) next.delete(sourceId);
      else next.add(sourceId);
      return { ...current, selectedSources: [...next] };
    });
  };

  const clearFilters = () => {
    setState((current) => ({
      ...current,
      selectedSources: [...ALL_SOURCE_IDS],
      search: "",
    }));
  };

  const handleMerge = (candidateMemberIds) => {
    if (!selectedNode) return;
    const targetMemberId = selectedNode.memberIds[0];
    const now = Date.now();
    const next = mergeConcepts(
      state,
      CONCEPTS,
      targetMemberId,
      candidateMemberIds,
      now,
    );
    const mergedGroup = next.groups.find((group) =>
      group.memberIds.includes(targetMemberId),
    );
    const mergedDisplayId = mergedGroup
      ? getDisplayId(next.groups, targetMemberId)
      : targetMemberId;
    setState({ ...next, selectedId: mergedDisplayId });
    setMergeOpen(false);
    showToast(
      mergedGroup
        ? `已合并 ${mergedGroup.memberIds.length} 个概念，关系与来源全部保留`
        : "概念合并完成",
    );
  };

  const handleSplitMember = (memberId) => {
    if (!selectedNode?.groupId) return;
    const member = CONCEPTS.find((concept) => concept.id === memberId);
    const next = splitMember(
      state,
      CONCEPTS,
      selectedNode.groupId,
      memberId,
      Date.now(),
    );
    setState({ ...next, selectedId: memberId });
    showToast(`已拆出「${member?.name ?? "概念"}」，原始来源与关系已恢复`);
  };

  const handleDissolve = () => {
    if (!selectedNode?.groupId) return;
    const canonicalId = selectedNode.concept.id;
    const next = dissolveGroup(
      state,
      CONCEPTS,
      selectedNode.groupId,
      Date.now(),
    );
    setState({ ...next, selectedId: canonicalId });
    showToast("合并已拆分，所有概念、来源和关系均保留");
  };

  const handleExport = () => {
    const snapshot = downloadSnapshot(state, {
      selectedSources: state.selectedSources,
      search: state.search,
      selectedId: state.selectedId,
      visibleNodeIds: graph.nodes.map((node) => node.id),
    });
    showToast(`已导出 ${snapshot.concepts.length} 个概念与 ${snapshot.logs.length} 条记录`);
  };

  return (
    <div className="app-shell">
      <header className="topbar">
        <div className="brand">
          <span className="brand-mark"><Icon name="logo" size={23} /></span>
          <span className="brand-copy">
            <strong>知络</strong>
            <small>CONCEPT ATLAS</small>
          </span>
          <span className="brand-divider" />
          <p>可溯源的知识概念关系图</p>
        </div>

        <div className="topbar-metrics" aria-label="图谱统计">
          <span><strong>{CONCEPTS.length}</strong> 概念</span>
          <i />
          <span><strong>{RELATIONS.length}</strong> 关系</span>
          <i />
          <span><strong>{state.groups.length}</strong> 合并组</span>
        </div>

        <div className="topbar-actions">
          <span className="save-state">
            <i />
            本地已保存
          </span>
          <button
            className="secondary-button topbar-button mobile-filter-button"
            onClick={() => setSidebarOpen(true)}
            type="button"
          >
            <Icon name="search" size={16} />
            来源筛选
          </button>
          <button
            className="secondary-button topbar-button"
            onClick={() => setHistoryOpen(true)}
            type="button"
          >
            <Icon name="history" size={16} />
            操作记录
            <span className="button-badge">{state.logs.length}</span>
          </button>
          <button
            className="dark-button topbar-button"
            onClick={handleExport}
            type="button"
          >
            <Icon name="export" size={16} />
            导出 JSON
          </button>
        </div>
      </header>

      <main className="workspace">
        {sidebarOpen && (
          <button
            aria-label="关闭筛选面板"
            className="sidebar-scrim"
            onClick={() => setSidebarOpen(false)}
            type="button"
          />
        )}
        <Sidebar
          concepts={CONCEPTS}
          isOpen={sidebarOpen}
          nodes={sortedNodes}
          onClearSources={() => setState((current) => ({ ...current, selectedSources: [] }))}
          onClose={() => setSidebarOpen(false)}
          onSearch={(search) => setState((current) => ({ ...current, search }))}
          onSelectAllSources={() =>
            setState((current) => ({ ...current, selectedSources: [...ALL_SOURCE_IDS] }))
          }
          onSelectNode={selectNode}
          onToggleSource={toggleSource}
          search={state.search}
          selectedId={state.selectedId}
          selectedSources={selectedSources}
          totalConceptCount={CONCEPTS.length}
        />

        <GraphCanvas
          graph={graph}
          onClearFilters={clearFilters}
          onOpenMerge={() => setMergeOpen(true)}
          onSelectNode={selectNode}
          selectedNode={selectedNode}
          sourceCount={state.selectedSources.length}
          totalSourceCount={SOURCES.length}
        />

        <DetailPanel
          concepts={CONCEPTS}
          groups={state.groups}
          logs={state.logs}
          onClose={() => setState((current) => ({ ...current, selectedId: null }))}
          onDissolve={handleDissolve}
          onOpenMerge={() => setMergeOpen(true)}
          onSplitMember={handleSplitMember}
          relations={RELATIONS}
          selectedNode={selectedNode}
          sources={SOURCES}
        />
      </main>

      {mergeOpen && selectedNode && (
        <MergeDialog
          candidates={mergeCandidates}
          onClose={() => setMergeOpen(false)}
          onConfirm={handleMerge}
          targetNode={selectedNode}
        />
      )}
      {historyOpen && (
        <HistoryDialog logs={state.logs} onClose={() => setHistoryOpen(false)} />
      )}
      {toast && (
        <div className="toast" key={toast.id} role="status">
          <span><Icon name="check" size={15} strokeWidth={2.4} /></span>
          {toast.message}
        </div>
      )}
    </div>
  );
}

export default App;
