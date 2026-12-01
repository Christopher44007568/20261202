import { useEffect, useMemo, useState } from 'react';
import {
  addActivity,
  clearEdgeReview,
  deleteEvidence,
  dependentCausalEdgeIds,
  relationError,
  switchEvidenceVersion,
  validateWorkspace,
} from './causality';
import { CausalGraph } from './components/CausalGraph';
import {
  AddNodeDialog,
  ConfirmDialog,
  ConnectDialog,
  type NewNodePayload,
} from './components/Dialogs';
import { Icon, type IconName } from './components/Icon';
import { Inspector } from './components/Inspector';
import { Timeline } from './components/Timeline';
import { createSeedWorkspace } from './seed';
import type {
  ChainEdge,
  ChainNode,
  EvidenceNode,
  EvidenceVersion,
  RelationKind,
  Selection,
  Workspace,
} from './types';
import {
  activeVersion,
  clamp,
  EVIDENCE_STATE_LABELS,
  formatDateTime,
  formatTime,
  nodeTime,
  RELATION_LABELS,
  truncate,
  uid,
} from './utils';

const STORAGE_KEY = 'causal-trace-workbench.v1';

type ConfirmState =
  | { type: 'node'; id: string }
  | { type: 'edge'; id: string }
  | { type: 'reset' };

interface ToastState {
  message: string;
  tone: 'neutral' | 'success' | 'warning';
}

const NODE_ICON: Record<ChainNode['kind'], IconName> = {
  event: 'circle',
  evidence: 'database',
  hypothesis: 'spark',
};

function loadWorkspace(): Workspace {
  try {
    const saved = localStorage.getItem(STORAGE_KEY);
    if (!saved) return createSeedWorkspace();
    const parsed = JSON.parse(saved) as Workspace;
    if (parsed.schemaVersion !== 1 || !Array.isArray(parsed.nodes)) {
      return createSeedWorkspace();
    }
    return parsed;
  } catch {
    return createSeedWorkspace();
  }
}

function nextNodePosition(nodes: ChainNode[], kind: ChainNode['kind']) {
  const x = kind === 'evidence' ? 34 : kind === 'event' ? 305 : 650;
  const candidates = [32, 150, 268, 386, 500];
  if (!nodes.some((node) => Math.abs(node.x - x) < 80)) {
    return { x, y: candidates[0] };
  }
  let best = candidates[0];
  let bestDistance = -1;
  for (const y of candidates) {
    const distance = Math.min(
      ...nodes
        .filter((node) => Math.abs(node.x - x) < 130)
        .map((node) => Math.abs(node.y - y)),
      999,
    );
    if (distance > bestDistance) {
      bestDistance = distance;
      best = y;
    }
  }
  return { x, y: best };
}

function App() {
  const [workspace, setWorkspace] = useState<Workspace>(loadWorkspace);
  const [selection, setSelection] = useState<Selection>({
    type: 'node',
    id: 'event-export',
  });
  const [addOpen, setAddOpen] = useState(false);
  const [connectMode, setConnectMode] = useState(false);
  const [connectSourceId, setConnectSourceId] = useState<string | null>(null);
  const [connectTargetId, setConnectTargetId] = useState<string | null>(null);
  const [confirmState, setConfirmState] = useState<ConfirmState | null>(null);
  const [zoom, setZoom] = useState(1);
  const [saveState, setSaveState] = useState<'saving' | 'saved'>('saved');
  const [lastSavedAt, setLastSavedAt] = useState<string | null>(null);
  const [toast, setToast] = useState<ToastState | null>(null);

  const analysis = useMemo(() => validateWorkspace(workspace), [workspace]);
  const sourceNode = workspace.nodes.find((node) => node.id === connectSourceId);
  const targetNode = workspace.nodes.find((node) => node.id === connectTargetId);
  const evidenceCount = workspace.nodes.filter(
    (node) => node.kind === 'evidence',
  ).length;
  const eventCount = workspace.nodes.filter(
    (node) => node.kind === 'event',
  ).length;
  const hypothesisCount = workspace.nodes.filter(
    (node) => node.kind === 'hypothesis',
  ).length;
  const ruleCounts = {
    temporal: analysis.issues.filter(
      (issue) => issue.code === 'temporal-inversion',
    ).length,
    unsupported: analysis.issues.filter(
      (issue) => issue.code === 'unsupported-chain',
    ).length,
    hypothesis: analysis.issues.filter(
      (issue) => issue.code === 'hypothesis-as-fact',
    ).length,
  };

  useEffect(() => {
    setSaveState('saving');
    const timer = window.setTimeout(() => {
      try {
        localStorage.setItem(STORAGE_KEY, JSON.stringify(workspace));
        setSaveState('saved');
        setLastSavedAt(new Date().toISOString());
      } catch {
        setSaveState('saving');
      }
    }, 260);
    return () => window.clearTimeout(timer);
  }, [workspace]);

  useEffect(() => {
    if (!toast) return;
    const timer = window.setTimeout(() => setToast(null), 3200);
    return () => window.clearTimeout(timer);
  }, [toast]);

  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        if (connectTargetId) {
          setConnectTargetId(null);
        } else if (connectMode) {
          setConnectMode(false);
          setConnectSourceId(null);
        }
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [connectMode, connectTargetId]);

  const notify = (message: string, tone: ToastState['tone'] = 'neutral') => {
    setToast({ message, tone });
  };

  const updateWorkspace = (next: Workspace) => setWorkspace(next);

  const handleNodeClick = (node: ChainNode) => {
    if (!connectMode) {
      setSelection({ type: 'node', id: node.id });
      return;
    }
    if (!connectSourceId) {
      setConnectSourceId(node.id);
      notify(`已选择起点「${node.title}」，请点击目标节点`, 'neutral');
      return;
    }
    if (connectSourceId === node.id) {
      setConnectSourceId(null);
      notify('已取消起点，请重新选择', 'neutral');
      return;
    }
    setConnectTargetId(node.id);
  };

  const startConnect = () => {
    setConnectMode((current) => {
      const next = !current;
      if (!next) setConnectSourceId(null);
      return next;
    });
    setConnectTargetId(null);
    setSelection(null);
  };

  const confirmConnection = (relation: RelationKind) => {
    if (!sourceNode || !targetNode) return;
    const error = relationError(sourceNode, targetNode, relation);
    if (error) {
      notify(error, 'warning');
      return;
    }
    const duplicate = workspace.edges.some(
      (edge) =>
        edge.sourceId === sourceNode.id &&
        edge.targetId === targetNode.id &&
        edge.kind === relation,
    );
    if (duplicate) {
      notify('这两个节点之间已存在相同关系', 'warning');
      return;
    }
    const edge: ChainEdge = {
      id: uid('edge'),
      kind: relation,
      sourceId: sourceNode.id,
      targetId: targetNode.id,
      reviewFlags: [],
    };
    let next: Workspace = {
      ...workspace,
      edges: [...workspace.edges, edge],
    };
    if (
      sourceNode.kind === 'evidence' &&
      relation === 'supports' &&
      activeVersion(sourceNode).state !== 'verified'
    ) {
      next = switchEvidenceVersion(
        next,
        sourceNode.id,
        sourceNode.activeVersionId,
      );
    }
    updateWorkspace(
      addActivity(next, {
        title: '新建因果关系',
        detail: `${sourceNode.title} ${RELATION_LABELS[relation]} ${targetNode.title}。`,
        tone: relation === 'excludes' ? 'warning' : 'neutral',
      }),
    );
    setSelection({ type: 'edge', id: edge.id });
    setConnectMode(false);
    setConnectSourceId(null);
    setConnectTargetId(null);
    notify('关系已建立，并完成因果规则检查', 'success');
  };

  const handleAddNode = (payload: NewNodePayload) => {
    const position = nextNodePosition(workspace.nodes, payload.kind);
    const id = uid(payload.kind);
    let node: ChainNode;
    if (payload.kind === 'evidence') {
      const versionId = uid('version');
      const version: EvidenceVersion = {
        id: versionId,
        label: payload.evidenceLabel,
        capturedAt: payload.occurredAt,
        source: payload.evidenceSource,
        state: payload.evidenceState,
        note:
          payload.evidenceState === 'verified'
            ? '新建证据版本已核验。'
            : '新建证据版本尚未完成核验。',
      };
      node = {
        id,
        kind: 'evidence',
        title: payload.title,
        description: payload.description,
        x: position.x,
        y: position.y,
        versions: [version],
        activeVersionId: versionId,
        keyEvidence: false,
      };
    } else if (payload.kind === 'hypothesis') {
      node = {
        id,
        kind: 'hypothesis',
        title: payload.title,
        description: payload.description,
        x: position.x,
        y: position.y,
        occurredAt: payload.occurredAt,
        state: 'pending',
      };
    } else {
      node = {
        id,
        kind: 'event',
        title: payload.title,
        description: payload.description,
        x: position.x,
        y: position.y,
        occurredAt: payload.occurredAt,
        certainty: 'reported',
      };
    }
    updateWorkspace(
      addActivity(
        { ...workspace, nodes: [...workspace.nodes, node] },
        {
          title: '添加链路节点',
          detail: `新增${payload.kind === 'event' ? '事件' : payload.kind === 'evidence' ? '证据' : '待确认假设'}「${payload.title}」。`,
          tone: 'neutral',
        },
      ),
    );
    setAddOpen(false);
    setSelection({ type: 'node', id });
    notify('节点已添加到本地工作区', 'success');
  };

  const handleReplaceNode = (replaced: ChainNode) => {
    updateWorkspace({
      ...workspace,
      nodes: workspace.nodes.map((node) =>
        node.id === replaced.id ? replaced : node,
      ),
    });
  };

  const handleSwitchVersion = (evidenceId: string, versionId: string) => {
    const evidence = workspace.nodes.find(
      (node): node is EvidenceNode =>
        node.id === evidenceId && node.kind === 'evidence',
    );
    const version = evidence?.versions.find((item) => item.id === versionId);
    if (!evidence || !version) return;
    const affected = dependentCausalEdgeIds(workspace, evidenceId).length;
    updateWorkspace(switchEvidenceVersion(workspace, evidenceId, versionId));
    notify(
      `证据已切换至 ${version.label}${affected ? `，${affected} 条结论已同步` : ''}`,
      version.state === 'verified' ? 'success' : 'warning',
    );
  };

  const handleClearReview = (edgeId: string) => {
    updateWorkspace(clearEdgeReview(workspace, edgeId));
    notify('复核标记已清除，结论状态已重新计算', 'success');
  };

  const handleConfirm = () => {
    if (!confirmState) return;
    if (confirmState.type === 'reset') {
      const seed = createSeedWorkspace();
      setWorkspace(seed);
      setSelection({ type: 'node', id: 'event-export' });
      setConfirmState(null);
      setConnectMode(false);
      setConnectSourceId(null);
      notify('工作区已恢复为示例案例', 'neutral');
      return;
    }
    if (confirmState.type === 'edge') {
      const edge = workspace.edges.find((item) => item.id === confirmState.id);
      updateWorkspace(
        addActivity(
          {
            ...workspace,
            edges: workspace.edges.filter((item) => item.id !== confirmState.id),
          },
          {
            title: '删除因果关系',
            detail: edge
              ? `${workspace.nodes.find((node) => node.id === edge.sourceId)?.title ?? '?'} → ${workspace.nodes.find((node) => node.id === edge.targetId)?.title ?? '?'} 的连线已删除。`
              : '因果关系已删除。',
            tone: 'warning',
          },
        ),
      );
      setSelection(null);
      setConfirmState(null);
      notify('关系已删除', 'neutral');
      return;
    }
    const node = workspace.nodes.find((item) => item.id === confirmState.id);
    if (node?.kind === 'evidence') {
      const result = deleteEvidence(workspace, node.id);
      setWorkspace(result.workspace);
      setSelection(null);
      setConfirmState(null);
      notify(
        result.affectedCount > 0
          ? `证据已删除，${result.affectedCount} 条因果结论进入待复核`
          : '证据已删除',
        'warning',
      );
      return;
    }
    if (node) {
      updateWorkspace(
        addActivity(
          {
            ...workspace,
            nodes: workspace.nodes.filter((item) => item.id !== node.id),
            edges: workspace.edges.filter(
              (edge) =>
                edge.sourceId !== node.id && edge.targetId !== node.id,
            ),
          },
          {
            title: '删除节点',
            detail: `节点「${node.title}」及其关联连线已删除。`,
            tone: 'warning',
          },
        ),
      );
      setSelection(null);
      setConfirmState(null);
      notify('节点已删除', 'neutral');
    }
  };

  const exportWorkspace = () => {
    const body = JSON.stringify(
      { exportedAt: new Date().toISOString(), workspace },
      null,
      2,
    );
    const url = URL.createObjectURL(
      new Blob([body], { type: 'application/json' }),
    );
    const link = document.createElement('a');
    link.href = url;
    link.download = `因果链-${workspace.caseId}.json`;
    link.click();
    URL.revokeObjectURL(url);
    notify('本地工作区已导出为 JSON', 'success');
  };

  const confirmContent = (() => {
    if (!confirmState) return null;
    if (confirmState.type === 'reset') {
      return {
        title: '恢复示例工作区？',
        detail: '当前节点、证据版本、复核标记和操作记录都会被替换。',
        impact: '此操作仅影响当前浏览器的本地数据。',
        confirmLabel: '恢复示例',
      };
    }
    if (confirmState.type === 'edge') {
      return {
        title: '删除这条关系？',
        detail: '连线删除后，链路完整度和因果结论会立即重新计算。',
        impact: '该关系无法从界面恢复；可重新建立连线。',
        confirmLabel: '删除关系',
      };
    }
    const node = workspace.nodes.find((item) => item.id === confirmState.id);
    if (node?.kind === 'evidence') {
      const affected = dependentCausalEdgeIds(workspace, node.id).length;
      return {
        title: `删除关键证据「${node.title}」？`,
        detail:
          '证据删除后，所有直接或间接依赖它的因果结论将保留并标记为待复核。',
        impact:
          affected > 0
            ? `${affected} 条因果结论会进入待复核；时间轴将同步移除该证据版本。`
            : '当前没有因果结论依赖此证据，时间轴会同步更新。',
        confirmLabel: '删除并重算',
      };
    }
    return {
      title: `删除节点「${node?.title ?? ''}」？`,
      detail: '与该节点相连的所有关系也会一并删除。',
      impact: '系统将重新计算链路完整度和校验结果。',
      confirmLabel: '删除节点',
    };
  })();

  return (
    <div className="app-shell">
      <header className="topbar">
        <div className="brand">
          <span className="brand-mark" aria-hidden="true">
            <svg viewBox="0 0 32 32">
              <path
                d="M12 9.5 9.8 11.7a4.7 4.7 0 0 0 6.6 6.6l2-2"
                fill="none"
                stroke="currentColor"
                strokeWidth="2"
                strokeLinecap="round"
              />
              <path
                d="m20 22.5 2.2-2.2a4.7 4.7 0 0 0-6.6-6.6l-2 2"
                fill="none"
                stroke="currentColor"
                strokeWidth="2"
                strokeLinecap="round"
              />
              <circle cx="23.5" cy="8.5" r="2.2" fill="#e5ad4c" />
            </svg>
          </span>
          <div className="brand-copy">
            <strong>CAUSAL TRACE</strong>
            <span>因果链工作台</span>
          </div>
        </div>
        <div className="topbar-rule" />
        <div className="breadcrumb">
          <span>调查工作区</span>
          <Icon name="chevron" size={13} className="breadcrumb-chevron" />
          <strong>{workspace.caseId}</strong>
        </div>
        <div className="topbar-right">
          <div className="local-pill">
            <span className="live-dot" />
            仅存储在此浏览器
          </div>
          <button className="topbar-button" onClick={exportWorkspace}>
            <Icon name="download" size={15} />
            导出
          </button>
          <button
            className="topbar-icon-button"
            onClick={() => setConfirmState({ type: 'reset' })}
            title="恢复示例"
          >
            <Icon name="refresh" size={16} />
          </button>
          <span className="local-avatar">本地</span>
        </div>
      </header>

      <div className="workspace">
        <aside className="sidebar">
          <div className="sidebar-scroll">
            <div className="project-card">
              <div className="project-topline">
                <span>当前调查</span>
                <span className="case-id">{workspace.caseId}</span>
              </div>
              <h2>{workspace.title}</h2>
              <p>{workspace.summary}</p>
              <div className="completion-row">
                <span>链路完整度</span>
                <strong>{analysis.completeness}%</strong>
              </div>
              <div className="progress-track">
                <span style={{ width: `${analysis.completeness}%` }} />
              </div>
              <div className="project-stats">
                <div>
                  <strong>{eventCount}</strong>
                  <span>事件</span>
                </div>
                <div>
                  <strong>{evidenceCount}</strong>
                  <span>证据</span>
                </div>
                <div>
                  <strong>{hypothesisCount}</strong>
                  <span>假设</span>
                </div>
                <div className={analysis.pendingReviewCount > 0 ? 'warn' : ''}>
                  <strong>{analysis.pendingReviewCount}</strong>
                  <span>待复核</span>
                </div>
              </div>
            </div>

            <section className="sidebar-section node-index">
              <div className="sidebar-section-head">
                <span>节点索引</span>
                <small>{workspace.nodes.length}</small>
              </div>
              <div className="node-index-list">
                {[...workspace.nodes]
                  .sort(
                    (a, b) =>
                      new Date(nodeTime(a) ?? 0).getTime() -
                      new Date(nodeTime(b) ?? 0).getTime(),
                  )
                  .map((node) => {
                    const selected =
                      selection?.type === 'node' && selection.id === node.id;
                    const warn =
                      (node.kind === 'hypothesis' && node.state === 'asserted') ||
                      (node.kind === 'evidence' &&
                        activeVersion(node).state !== 'verified');
                    return (
                      <button
                        key={node.id}
                        className={`node-index-row ${node.kind}${
                          selected ? ' active' : ''
                        }`}
                        onClick={() => setSelection({ type: 'node', id: node.id })}
                      >
                        <span className={`index-icon ${node.kind}`}>
                          <Icon name={NODE_ICON[node.kind]} size={13} />
                        </span>
                        <span className="index-copy">
                          <strong>{truncate(node.title, 13)}</strong>
                          <small>
                            {formatTime(nodeTime(node) ?? new Date().toISOString())}
                            {' · '}
                            {node.kind === 'event'
                              ? '事件'
                              : node.kind === 'evidence'
                                ? EVIDENCE_STATE_LABELS[activeVersion(node).state]
                                : node.state === 'asserted'
                                  ? '已事实化'
                                  : '待确认'}
                          </small>
                        </span>
                        <span className={`index-status ${warn ? 'warn' : ''}`} />
                      </button>
                    );
                  })}
              </div>
            </section>

            <section className="sidebar-section rule-monitor">
              <div className="sidebar-section-head">
                <span>规则监控</span>
                <small>实时</small>
              </div>
              <div className="monitor-row">
                <span className="monitor-dot time" />
                <span>时间倒置</span>
                <strong className={ruleCounts.temporal ? 'active' : ''}>
                  {ruleCounts.temporal}
                </strong>
              </div>
              <div className="monitor-row">
                <span className="monitor-dot evidence" />
                <span>无证据链</span>
                <strong className={ruleCounts.unsupported ? 'active' : ''}>
                  {ruleCounts.unsupported}
                </strong>
              </div>
              <div className="monitor-row">
                <span className="monitor-dot hypothesis" />
                <span>假设事实化</span>
                <strong className={ruleCounts.hypothesis ? 'active' : ''}>
                  {ruleCounts.hypothesis}
                </strong>
              </div>
            </section>

            <section className="sidebar-section legend-section">
              <div className="sidebar-section-head">
                <span>图例</span>
              </div>
              <div className="legend-grid">
                <span>
                  <i className="legend-node event" /> 事件
                </span>
                <span>
                  <i className="legend-node evidence" /> 证据
                </span>
                <span>
                  <i className="legend-node hypothesis" /> 待确认假设
                </span>
                <span>
                  <i className="legend-line causes" /> 导致
                </span>
                <span>
                  <i className="legend-line supports" /> 佐证
                </span>
                <span>
                  <i className="legend-line excludes" /> 排除
                </span>
              </div>
            </section>
          </div>

          <div className="local-footer">
            <div className="local-footer-main">
              <span className="local-shield">
                <Icon name="shield" size={16} />
              </span>
              <div>
                <strong>
                  {saveState === 'saving' ? '正在保存…' : '已保存到本地'}
                </strong>
                <small>
                  {lastSavedAt
                    ? `最近 ${formatTime(lastSavedAt, {
                        hour: '2-digit',
                        minute: '2-digit',
                        second: '2-digit',
                      })}`
                    : '浏览器本地存储'}
                </small>
              </div>
            </div>
            <span className="save-pulse" />
          </div>
        </aside>

        <main className="main-panel">
          <div className="main-heading">
            <div className="main-heading-copy">
              <div className="heading-breadcrumb">
                <span>因果链</span>
                <Icon name="chevron" size={13} />
                <strong>{workspace.caseId}</strong>
              </div>
              <h1>{workspace.title}</h1>
              <p>{workspace.summary}</p>
            </div>
            <div className="main-actions">
              <div className="health-pills">
                <div className="health-pill">
                  <span>完整度</span>
                  <strong>{analysis.completeness}%</strong>
                </div>
                <div
                  className={`health-pill ${analysis.issues.length > 0 ? 'alert' : 'ok'}`}
                >
                  <span>校验</span>
                  <strong>{analysis.issues.length} 项</strong>
                </div>
              </div>
              <button
                className={`secondary-button${connectMode ? ' active' : ''}`}
                onClick={startConnect}
              >
                <Icon name="link" size={15} />
                {connectMode ? '退出连线' : '建立连线'}
              </button>
              <button className="primary-button" onClick={() => setAddOpen(true)}>
                <Icon name="plus" size={15} />
                添加节点
              </button>
            </div>
          </div>

          <section className="graph-card">
            <div className="card-heading graph-heading">
              <div className="heading-title">
                <span className="heading-icon graph">
                  <Icon name="target" size={16} />
                </span>
                <div>
                  <h2>因果图谱</h2>
                  <p>
                    {workspace.nodes.length} 个节点 · {workspace.edges.length} 条关系
                  </p>
                </div>
              </div>
              <div className="graph-head-right">
                <span className="checking-pill">
                  <span className="live-dot" />
                  自动校验中
                </span>
                <div className="relation-legend">
                  <span className="causes">
                    <i /> 导致
                  </span>
                  <span className="supports">
                    <i /> 佐证
                  </span>
                  <span className="excludes">
                    <i /> 排除
                  </span>
                </div>
                <div className="zoom-controls">
                  <button
                    onClick={() => setZoom((value) => clamp(value - 0.1, 0.8, 1.3))}
                    aria-label="缩小"
                  >
                    <Icon name="zoom-out" size={14} />
                  </button>
                  <span>{Math.round(zoom * 100)}%</span>
                  <button
                    onClick={() => setZoom((value) => clamp(value + 0.1, 0.8, 1.3))}
                    aria-label="放大"
                  >
                    <Icon name="zoom-in" size={14} />
                  </button>
                </div>
              </div>
            </div>
            <div className="graph-wrap">
              {connectMode && (
                <div className={`connect-hint${connectSourceId ? ' has-source' : ''}`}>
                  <span className="connect-step">{connectSourceId ? '2' : '1'}</span>
                  <span>
                    {connectSourceId
                      ? `起点：${sourceNode?.title}，请选择目标节点`
                      : '连线模式：请先选择起点节点'}
                  </span>
                  <button onClick={startConnect}>取消</button>
                </div>
              )}
              <CausalGraph
                nodes={workspace.nodes}
                edges={workspace.edges}
                analysis={analysis}
                selection={selection}
                connectMode={connectMode}
                connectSourceId={connectSourceId}
                zoom={zoom}
                onSelect={setSelection}
                onNodeClick={handleNodeClick}
                onEdgeClick={(edge) =>
                  setSelection({ type: 'edge', id: edge.id })
                }
                onNodeMove={(nodeId, x, y) => {
                  setWorkspace((current) => ({
                    ...current,
                    nodes: current.nodes.map((node) =>
                      node.id === nodeId ? { ...node, x, y } : node,
                    ),
                  }));
                }}
              />
            </div>
          </section>

          <Timeline
            nodes={workspace.nodes}
            selection={selection}
            onSelect={setSelection}
          />
        </main>

        <Inspector
          workspace={workspace}
          analysis={analysis}
          selection={selection}
          onSelect={setSelection}
          onReplaceNode={handleReplaceNode}
          onSwitchVersion={handleSwitchVersion}
          onClearReview={handleClearReview}
          onRequestDeleteNode={(id) => setConfirmState({ type: 'node', id })}
          onRequestDeleteEdge={(id) => setConfirmState({ type: 'edge', id })}
          onClose={() => setSelection(null)}
        />
      </div>

      {addOpen && (
        <AddNodeDialog
          onClose={() => setAddOpen(false)}
          onSubmit={handleAddNode}
        />
      )}
      {sourceNode && targetNode && (
        <ConnectDialog
          source={sourceNode}
          target={targetNode}
          onClose={() => setConnectTargetId(null)}
          onConfirm={confirmConnection}
        />
      )}
      {confirmContent && confirmState && (
        <ConfirmDialog
          title={confirmContent.title}
          detail={confirmContent.detail}
          impact={confirmContent.impact}
          confirmLabel={confirmContent.confirmLabel}
          onClose={() => setConfirmState(null)}
          onConfirm={handleConfirm}
        />
      )}
      {toast && (
        <div className={`toast ${toast.tone}`}>
          <span className="toast-icon">
            <Icon
              name={
                toast.tone === 'success'
                  ? 'check'
                  : toast.tone === 'warning'
                    ? 'alert'
                    : 'info'
              }
              size={15}
            />
          </span>
          {toast.message}
        </div>
      )}
    </div>
  );
}

export default App;
