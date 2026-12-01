import { useEffect, useState } from 'react';
import type { CausalAnalysis } from '../causality';
import type {
  ChainEdge,
  ChainNode,
  EvidenceNode,
  Selection,
  ValidationIssue,
  Workspace,
} from '../types';
import {
  activeVersion,
  CONCLUSION_LABELS,
  EVIDENCE_STATE_LABELS,
  formatDateTime,
  formatFullCst,
  RELATION_LABELS,
} from '../utils';
import { Icon, type IconName } from './Icon';

interface InspectorProps {
  workspace: Workspace;
  analysis: CausalAnalysis;
  selection: Selection;
  onSelect: (selection: Selection) => void;
  onReplaceNode: (node: ChainNode) => void;
  onSwitchVersion: (evidenceId: string, versionId: string) => void;
  onClearReview: (edgeId: string) => void;
  onRequestDeleteNode: (nodeId: string) => void;
  onRequestDeleteEdge: (edgeId: string) => void;
  onClose: () => void;
}

const NODE_ICON: Record<ChainNode['kind'], IconName> = {
  event: 'circle',
  evidence: 'database',
  hypothesis: 'spark',
};

const ISSUE_ICON: Record<ValidationIssue['code'], IconName> = {
  'temporal-inversion': 'clock',
  'unsupported-chain': 'link',
  'hypothesis-as-fact': 'spark',
  'evidence-disputed': 'alert',
};

function toInputValue(value: string): string {
  return value.slice(0, 16);
}

function fromInputValue(value: string): string {
  return value.length === 16 ? `${value}:00+08:00` : value;
}

function stateTone(state: string) {
  if (state === 'stable' || state === 'verified') return 'success';
  if (state === 'pending-review' || state === 'assumption') return 'warning';
  if (state === 'disputed' || state === 'temporal-conflict') return 'danger';
  return 'neutral';
}

export function Inspector({
  workspace,
  analysis,
  selection,
  onSelect,
  onReplaceNode,
  onSwitchVersion,
  onClearReview,
  onRequestDeleteNode,
  onRequestDeleteEdge,
  onClose,
}: InspectorProps) {
  const [expandedIssue, setExpandedIssue] = useState<string | null>(
    analysis.issues[0]?.id ?? null,
  );
  const selectedNode =
    selection?.type === 'node'
      ? workspace.nodes.find((node) => node.id === selection.id) ?? null
      : null;
  const selectedEdge =
    selection?.type === 'edge'
      ? workspace.edges.find((edge) => edge.id === selection.id) ?? null
      : null;

  useEffect(() => {
    if (analysis.issues.length > 0) {
      setExpandedIssue((current) =>
        analysis.issues.some((issue) => issue.id === current)
          ? current
          : analysis.issues[0].id,
      );
    }
  }, [analysis.issues]);

  return (
    <aside className="inspector">
      <div className="inspector-head">
        <div>
          <span className="eyebrow">INSPECTOR</span>
          <h2>检查与属性</h2>
        </div>
        <button
          className="icon-button subtle"
          onClick={onClose}
          aria-label="清除选择"
        >
          <Icon name="x" size={17} />
        </button>
      </div>
      <div className="inspector-scroll">
        {selectedNode && (
          <NodeDetails
            node={selectedNode}
            analysis={analysis}
            onReplaceNode={onReplaceNode}
            onSwitchVersion={onSwitchVersion}
            onRequestDeleteNode={onRequestDeleteNode}
            onSelect={onSelect}
          />
        )}
        {selectedEdge && (
          <EdgeDetails
            edge={selectedEdge}
            workspace={workspace}
            analysis={analysis}
            onClearReview={onClearReview}
            onRequestDeleteEdge={onRequestDeleteEdge}
            onSelect={onSelect}
          />
        )}
        {!selectedNode && !selectedEdge && (
          <div className="empty-selection">
            <div className="empty-orbit">
              <Icon name="target" size={27} />
            </div>
            <h3>选择一个节点或连线</h3>
            <p>查看属性、证据版本与因果结论的复核依据。</p>
            <div className="selection-stats">
              <div>
                <strong>{workspace.nodes.length}</strong>
                <span>节点</span>
              </div>
              <div>
                <strong>{workspace.edges.length}</strong>
                <span>关系</span>
              </div>
              <div>
                <strong>{analysis.pendingReviewCount}</strong>
                <span>待复核</span>
              </div>
            </div>
          </div>
        )}

        <section className="checks-section">
          <div className="section-title-row">
            <div>
              <span className="eyebrow">LIVE CHECKS</span>
              <h3>推理检查</h3>
            </div>
            <span
              className={`count-badge ${analysis.issues.length > 0 ? 'danger' : 'success'}`}
            >
              {analysis.issues.length}
            </span>
          </div>
          {analysis.issues.length === 0 ? (
            <div className="check-clear">
              <span>
                <Icon name="shield" size={18} />
              </span>
              <div>
                <strong>所有规则均已通过</strong>
                <p>当前链路不存在时间、证据或事实边界冲突。</p>
              </div>
            </div>
          ) : (
            <div className="issue-list">
              {analysis.issues.map((issue) => {
                const expanded = expandedIssue === issue.id;
                return (
                  <div
                    className={`issue-card ${issue.severity}${
                      expanded ? ' expanded' : ''
                    }`}
                    key={issue.id}
                  >
                    <button
                      className="issue-card-head"
                      onClick={() =>
                        setExpandedIssue(expanded ? null : issue.id)
                      }
                    >
                      <span className="issue-icon">
                        <Icon name={ISSUE_ICON[issue.code]} size={15} />
                      </span>
                      <span>
                        <strong>{issue.title}</strong>
                        <small>
                          {issue.edgeIds.length} 条连线 · {issue.nodeIds.length} 个节点
                        </small>
                      </span>
                      <Icon
                        name="chevron"
                        size={14}
                        className={expanded ? 'chevron open' : 'chevron'}
                      />
                    </button>
                    {expanded && (
                      <div className="issue-card-body">
                        <p>{issue.detail}</p>
                        <button
                          className="text-action"
                          onClick={() => {
                            if (issue.edgeIds[0]) {
                              onSelect({ type: 'edge', id: issue.edgeIds[0] });
                            } else if (issue.nodeIds[0]) {
                              onSelect({ type: 'node', id: issue.nodeIds[0] });
                            }
                          }}
                        >
                          定位到问题节点
                          <Icon name="arrow-right" size={13} />
                        </button>
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          )}
          <div className="rule-strip">
            <span>
              <Icon name="check" size={11} />
              时间顺序
            </span>
            <span>
              <Icon name="check" size={11} />
              证据闭包
            </span>
            <span>
              <Icon name="check" size={11} />
              事实边界
            </span>
          </div>
        </section>
      </div>
    </aside>
  );
}

interface NodeDetailsProps {
  node: ChainNode;
  analysis: CausalAnalysis;
  onReplaceNode: (node: ChainNode) => void;
  onSwitchVersion: (evidenceId: string, versionId: string) => void;
  onRequestDeleteNode: (nodeId: string) => void;
  onSelect: (selection: Selection) => void;
}

function NodeDetails({
  node,
  analysis,
  onReplaceNode,
  onSwitchVersion,
  onRequestDeleteNode,
  onSelect,
}: NodeDetailsProps) {
  const linkedIssues = analysis.issues.filter((issue) =>
    issue.nodeIds.includes(node.id),
  );
  return (
    <section className="detail-section">
      <div className="detail-kicker">
        <span className={`node-type-chip ${node.kind}`}>
          <Icon name={NODE_ICON[node.kind]} size={13} />
          {node.kind === 'event' ? '事件节点' : node.kind === 'evidence' ? '证据节点' : '假设节点'}
        </span>
        <span className="node-id">{node.id.slice(0, 16)}</span>
      </div>
      <input
        className="title-input"
        value={node.title}
        aria-label="节点标题"
        onChange={(event) => onReplaceNode({ ...node, title: event.target.value })}
      />
      <textarea
        className="description-input"
        value={node.description}
        rows={2}
        aria-label="节点描述"
        onChange={(event) =>
          onReplaceNode({ ...node, description: event.target.value })
        }
      />

      {node.kind === 'event' && (
        <>
          <div className="field-grid">
            <label className="field">
              <span>发生时间</span>
              <input
                type="datetime-local"
                value={toInputValue(node.occurredAt)}
                onChange={(event) =>
                  onReplaceNode({
                    ...node,
                    occurredAt: fromInputValue(event.target.value),
                  })
                }
              />
            </label>
            <label className="field">
              <span>观察性质</span>
              <select
                value={node.certainty}
                onChange={(event) =>
                  onReplaceNode({
                    ...node,
                    certainty: event.target.value as typeof node.certainty,
                  })
                }
              >
                <option value="observed">直接观察</option>
                <option value="reported">转述记录</option>
                <option value="inferred">推断事件</option>
              </select>
            </label>
          </div>
          <MetaLine label="时区" value="Asia/Shanghai · UTC+08:00" />
        </>
      )}

      {node.kind === 'hypothesis' && (
        <>
          <div className="field">
            <span>假设时间标记</span>
            <input
              type="datetime-local"
              value={toInputValue(node.occurredAt)}
              onChange={(event) =>
                onReplaceNode({
                  ...node,
                  occurredAt: fromInputValue(event.target.value),
                })
              }
            />
          </div>
          <div className="field">
            <span>认知状态</span>
            <div className="segmented">
              <button
                className={node.state === 'pending' ? 'active' : ''}
                onClick={() => onReplaceNode({ ...node, state: 'pending' })}
              >
                待确认
              </button>
              <button
                className={node.state === 'asserted' ? 'active danger' : ''}
                onClick={() => onReplaceNode({ ...node, state: 'asserted' })}
              >
                按事实使用
              </button>
            </div>
          </div>
          {node.state === 'asserted' && (
            <div className="inline-warning">
              <Icon name="alert" size={15} />
              假设正被当作事实参与因果推断，检查器将持续告警。
            </div>
          )}
        </>
      )}

      {node.kind === 'evidence' && (
        <EvidenceDetails
          node={node}
          onReplaceNode={onReplaceNode}
          onSwitchVersion={onSwitchVersion}
        />
      )}

      {linkedIssues.length > 0 && (
        <div className="linked-issues">
          <span>关联告警</span>
          {linkedIssues.map((issue) => (
            <button
              key={issue.id}
              onClick={() => {
                if (issue.edgeIds[0]) {
                  onSelect({ type: 'edge', id: issue.edgeIds[0] });
                }
              }}
            >
              <Icon name={ISSUE_ICON[issue.code]} size={13} />
              {issue.title}
            </button>
          ))}
        </div>
      )}

      <div className="danger-zone">
        <button
          className="danger-button"
          onClick={() => onRequestDeleteNode(node.id)}
        >
          <Icon name="trash" size={14} />
          删除{node.kind === 'evidence' ? '证据并重算结论' : '节点'}
        </button>
      </div>
    </section>
  );
}

interface EvidenceDetailsProps {
  node: EvidenceNode;
  onReplaceNode: (node: ChainNode) => void;
  onSwitchVersion: (evidenceId: string, versionId: string) => void;
}

function EvidenceDetails({
  node,
  onReplaceNode,
  onSwitchVersion,
}: EvidenceDetailsProps) {
  const current = activeVersion(node);
  return (
    <div className="evidence-details">
      <div className="evidence-meta-row">
        <label className="check-control">
          <input
            type="checkbox"
            checked={node.keyEvidence}
            onChange={(event) =>
              onReplaceNode({ ...node, keyEvidence: event.target.checked })
            }
          />
          <span>标记为关键证据</span>
        </label>
        <span className={`state-pill ${stateTone(current.state)}`}>
          {EVIDENCE_STATE_LABELS[current.state]}
        </span>
      </div>
      <MetaLine label="来源" value={current.source} />
      <MetaLine label="采集时间" value={formatFullCst(current.capturedAt)} />
      <div className="version-heading">
        <span>证据版本</span>
        <small>{node.versions.length} 个快照</small>
      </div>
      <div className="version-list">
        {node.versions.map((version) => {
          const active = version.id === node.activeVersionId;
          return (
            <button
              key={version.id}
              className={`version-row ${active ? 'active' : ''}`}
              onClick={() => {
                if (!active) onSwitchVersion(node.id, version.id);
              }}
            >
              <span className="version-radio">
                {active && <span />}
              </span>
              <span className="version-main">
                <span>
                  <strong>{version.label}</strong>
                  {active && <em>当前</em>}
                </span>
                <small>
                  {formatDateTime(version.capturedAt)} · {version.source}
                </small>
              </span>
              <span className={`state-dot ${stateTone(version.state)}`} />
            </button>
          );
        })}
      </div>
      <div className={`version-note ${stateTone(current.state)}`}>
        <Icon name={current.state === 'verified' ? 'check' : 'info'} size={13} />
        <p>{current.note}</p>
      </div>
    </div>
  );
}

interface EdgeDetailsProps {
  edge: ChainEdge;
  workspace: Workspace;
  analysis: CausalAnalysis;
  onClearReview: (edgeId: string) => void;
  onRequestDeleteEdge: (edgeId: string) => void;
  onSelect: (selection: Selection) => void;
}

function EdgeDetails({
  edge,
  workspace,
  analysis,
  onClearReview,
  onRequestDeleteEdge,
  onSelect,
}: EdgeDetailsProps) {
  const source = workspace.nodes.find((node) => node.id === edge.sourceId);
  const target = workspace.nodes.find((node) => node.id === edge.targetId);
  const state = analysis.edgeStates.get(edge.id) ?? 'unsupported';
  const issueIds = analysis.edgeIssueIds.get(edge.id) ?? [];
  const issues = analysis.issues.filter((issue) => issueIds.includes(issue.id));
  return (
    <section className="detail-section">
      <div className="detail-kicker">
        <span className={`relation-chip ${edge.kind}`}>
          <Icon
            name={edge.kind === 'causes' ? 'arrow-right' : edge.kind === 'supports' ? 'shield' : 'x'}
            size={13}
          />
          {RELATION_LABELS[edge.kind]}关系
        </span>
        <span className={`state-pill ${stateTone(state)}`}>
          {CONCLUSION_LABELS[state]}
        </span>
      </div>
      <div className="edge-endpoints">
        <button onClick={() => onSelect({ type: 'node', id: edge.sourceId })}>
          <small>{source?.kind === 'evidence' ? '证据' : source?.kind === 'hypothesis' ? '假设' : '事件'}</small>
          <strong>{source?.title ?? '未知节点'}</strong>
        </button>
        <span className={`edge-arrow ${edge.kind}`}>
          <Icon name="arrow-right" size={17} />
          <em>{RELATION_LABELS[edge.kind]}</em>
        </span>
        <button onClick={() => onSelect({ type: 'node', id: edge.targetId })}>
          <small>{target?.kind === 'evidence' ? '证据' : target?.kind === 'hypothesis' ? '假设' : '事件'}</small>
          <strong>{target?.title ?? '未知节点'}</strong>
        </button>
      </div>

      {edge.kind === 'causes' && (
        <div className="evidence-trace">
          <span>证据闭包</span>
          {analysis.backedEdgeIds.has(edge.id) ? (
            <p className="trace-good">
              <Icon name="check" size={13} />
              两端节点均有证据佐证
            </p>
          ) : (
            <p className="trace-bad">
              <Icon name="alert" size={13} />
              起点或终点缺少证据佐证
            </p>
          )}
        </div>
      )}

      {edge.reviewFlags.length > 0 && (
        <div className="review-box">
          <div className="review-box-title">
            <Icon name="alert" size={15} />
            <span>{edge.reviewFlags.length} 项复核标记</span>
          </div>
          {edge.reviewFlags.map((flag) => (
            <p key={flag.id}>{flag.detail}</p>
          ))}
          <button
            className="secondary-button full"
            onClick={() => onClearReview(edge.id)}
          >
            <Icon name="check" size={14} />
            标记为已复核
          </button>
        </div>
      )}

      {issues.length > 0 && (
        <div className="linked-issues">
          <span>校验告警</span>
          {issues.map((issue) => (
            <button key={issue.id}>
              <Icon name={ISSUE_ICON[issue.code]} size={13} />
              {issue.title}
            </button>
          ))}
        </div>
      )}
      <div className="danger-zone">
        <button
          className="danger-button"
          onClick={() => onRequestDeleteEdge(edge.id)}
        >
          <Icon name="trash" size={14} />
          删除这条关系
        </button>
      </div>
    </section>
  );
}

function MetaLine({ label, value }: { label: string; value: string }) {
  return (
    <div className="meta-line">
      <span>{label}</span>
      <strong>{value}</strong>
    </div>
  );
}
