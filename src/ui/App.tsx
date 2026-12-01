import { useMemo } from 'react';
import { useWorkspace } from './useWorkspace';
import { DeviceTabs } from './DeviceTabs';
import { EvidenceForm } from './EvidenceForm';
import { EvidenceList } from './EvidenceList';
import { PackagePanel } from './PackagePanel';
import { MergePanel } from './MergePanel';

export function App() {
  const workspace = useWorkspace();
  const { state, blobs } = workspace;

  const activeEvidence = useMemo(() => {
    if (!state?.activeTabId) return [];
    return state.evidence
      .filter((item) => item.deviceTabId === state.activeTabId)
      .sort((a, b) => b.createdAt.localeCompare(a.createdAt));
  }, [state]);

  const evidenceCountByTab = useMemo(() => {
    const counts = new Map<string, number>();
    for (const item of state?.evidence ?? []) {
      counts.set(item.deviceTabId, (counts.get(item.deviceTabId) ?? 0) + 1);
    }
    return counts;
  }, [state]);

  if (!state) {
    return (
      <main className="app-shell">
        <p className="hint">正在从本地 IndexedDB 装载工作区…</p>
      </main>
    );
  }

  const blobIds = new Set(blobs.keys());

  return (
    <main className="app-shell">
      <header className="app-header">
        <h1>离线合规证据采集包</h1>
        <p className="subtitle">
          纯本地运行 · React + TypeScript · 内容哈希寻址 · 无对外网络请求
        </p>
      </header>

      <DeviceTabs
        tabs={state.deviceTabs}
        activeTabId={state.activeTabId}
        evidenceCountByTab={evidenceCountByTab}
        onSelect={workspace.setActiveTab}
        onAdd={() => workspace.addTab()}
        onRename={workspace.renameTab}
        onRemove={workspace.removeTab}
      />

      <div className="layout">
        <div className="column">
          <EvidenceForm
            files={state.files}
            onUpload={workspace.importFile}
            onSubmit={(input) =>
              workspace.createEvidence({ ...input, deviceTabId: state.activeTabId! })
            }
          />
          <EvidenceList
            evidence={activeEvidence}
            tabs={state.deviceTabs}
            files={state.files}
            availableBlobIds={blobIds}
            onEdit={workspace.editEvidence}
            onDelete={workspace.deleteEvidence}
          />
        </div>
        <div className="column">
          <PackagePanel state={state} blobs={blobs} />
          <MergePanel state={state} blobs={blobs} onMerged={workspace.replaceState} />
        </div>
      </div>
    </main>
  );
}
