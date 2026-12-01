import { useState } from 'react';
import { store, useAppState, useToasts } from '../state/useStore';
import { AllocationBoard } from './AllocationBoard';
import { PendingPanel } from './PendingPanel';
import { ConflictPanel } from './ConflictPanel';
import { BalancePanel } from './BalancePanel';
import { HandoffPanel } from './HandoffPanel';
import { DataPanel } from './DataPanel';

type TabId = 'allocation' | 'pending' | 'conflicts' | 'balance' | 'handoff' | 'data';

const TABS: { id: TabId; label: string }[] = [
  { id: 'allocation', label: '分层分配台' },
  { id: 'pending', label: '待决队列' },
  { id: 'conflicts', label: '冲突记录' },
  { id: 'balance', label: '负载均衡' },
  { id: 'handoff', label: '交接包' },
  { id: 'data', label: '基础数据' },
];

export function App(): JSX.Element {
  const [tab, setTab] = useState<TabId>('allocation');
  const state = useAppState();
  const toasts = useToasts();
  const pendingCount = state.samples.filter((sample) => sample.status === 'pending').length;
  const unresolvedConflicts = state.conflicts.filter((conflict) => !conflict.resolved).length;

  return (
    <div className="app-shell">
      <header className="app-header">
        <div>
          <h1>离线抽样分配协调台</h1>
          <p className="subtitle">
            纯浏览器运行 · 数据仅存于 localStorage · 会话
            <code title={store.sessionId}>{store.sessionId.slice(-8)}</code>
          </p>
        </div>
        <div className="header-stats">
          <span className="stat-pill">样本 {state.samples.length}</span>
          <span className="stat-pill">调查员 {state.investigators.length}</span>
          <span className={`stat-pill ${pendingCount ? 'stat-warn' : ''}`}>
            待决 {pendingCount}
          </span>
          <span className={`stat-pill ${unresolvedConflicts ? 'stat-danger' : ''}`}>
            未决冲突 {unresolvedConflicts}
          </span>
        </div>
      </header>

      <nav className="tab-bar" role="tablist">
        {TABS.map((item) => (
          <button
            key={item.id}
            role="tab"
            className={`tab-button ${tab === item.id ? 'active' : ''}`}
            onClick={() => setTab(item.id)}
          >
            {item.label}
            {item.id === 'pending' && pendingCount > 0 && (
              <em className="badge">{pendingCount}</em>
            )}
            {item.id === 'conflicts' && unresolvedConflicts > 0 && (
              <em className="badge badge-danger">{unresolvedConflicts}</em>
            )}
          </button>
        ))}
      </nav>

      <main className="tab-content">
        {tab === 'allocation' && <AllocationBoard />}
        {tab === 'pending' && <PendingPanel />}
        {tab === 'conflicts' && <ConflictPanel />}
        {tab === 'balance' && <BalancePanel />}
        {tab === 'handoff' && <HandoffPanel />}
        {tab === 'data' && <DataPanel />}
      </main>

      <div className="toast-stack" aria-live="polite">
        {toasts.map((toast) => (
          <button
            key={toast.id}
            className={`toast toast-${toast.kind}`}
            onClick={() => store.dismissToast(toast.id)}
          >
            {toast.text}
          </button>
        ))}
      </div>
    </div>
  );
}
