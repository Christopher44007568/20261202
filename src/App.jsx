import { useMemo, useState } from 'react';
import { INITIAL_DELEGATIONS } from './model.js';
import { analyze } from './engine.js';
import DelegateGraph from './DelegateGraph.jsx';
import { IssuePanel, ChainPanel, DetailPanel, Legend } from './Panels.jsx';

const DEFAULT_DATE = '2026-12-02';

export default function App() {
  const [delegations, setDelegations] = useState(INITIAL_DELEGATIONS);
  const [currentDate, setCurrentDate] = useState(DEFAULT_DATE);
  const [selectedEdge, setSelectedEdge] = useState(null);
  const [selectedPerson, setSelectedPerson] = useState(null);

  const result = useMemo(
    () => analyze(delegations, currentDate),
    [delegations, currentDate]
  );

  const issueCount =
    result.issues.overPrivilege.length +
    result.issues.upstreamBroken.length +
    result.issues.cycle.length +
    result.issues.expired.length;

  const toggleRevoke = (edgeId) => {
    setDelegations((current) =>
      current.map((edge) =>
        edge.id === edgeId ? { ...edge, revoked: !edge.revoked } : edge
      )
    );
  };

  const resetAll = () => {
    setDelegations(INITIAL_DELEGATIONS);
    setCurrentDate(DEFAULT_DATE);
    setSelectedEdge(null);
    setSelectedPerson(null);
  };

  return (
    <div className="app-shell">
      <header className="topbar">
        <div>
          <h1>权限委托关系图</h1>
          <p className="subtitle">
            人员 × 角色 × 资源范围 × 委托有效期，实时检测越权、循环与过期路径
          </p>
        </div>
        <div className="topbar-controls">
          <label className="date-control">
            模拟当前日期
            <input
              type="date"
              value={currentDate}
              onChange={(event) => setCurrentDate(event.target.value)}
            />
          </label>
          <button type="button" className="btn btn-reset" onClick={resetAll}>
            重置数据
          </button>
        </div>
      </header>

      <div className="summary-bar">
        <span className="summary-pill">委托总数 {delegations.length}</span>
        <span className="summary-pill pill-danger">检测告警 {issueCount}</span>
        <span className="summary-pill pill-ok">
          有效路径 {result.chains.length}
        </span>
        <Legend />
      </div>

      <main className="layout">
        <section className="graph-area">
          <DelegateGraph
            delegations={delegations}
            edgeState={result.edgeState}
            held={result.held}
            selectedPerson={selectedPerson}
            selectedEdge={selectedEdge}
            onSelectPerson={(id) => {
              setSelectedPerson(id);
              setSelectedEdge(null);
            }}
            onSelectEdge={(id) => {
              setSelectedEdge(id);
              setSelectedPerson(null);
            }}
          />
        </section>

        <aside className="sidebar">
          <DetailPanel
            selectedEdge={selectedEdge}
            selectedPerson={selectedPerson}
            delegations={delegations}
            result={result}
            onToggleRevoke={toggleRevoke}
          />
          <IssuePanel
            result={result}
            delegations={delegations}
            onPick={(id) => {
              setSelectedEdge(id);
              setSelectedPerson(null);
            }}
            activeId={selectedEdge}
          />
        </aside>
      </main>

      <section className="chain-area">
        <ChainPanel
          result={result}
          onPick={(id) => {
            setSelectedEdge(id);
            setSelectedPerson(null);
          }}
          activeId={selectedEdge}
        />
      </section>
    </div>
  );
}
