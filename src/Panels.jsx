import { PEOPLE, ROLES, SCOPES } from './model.js';
import { STATUS_META } from './DelegateGraph.jsx';

export function Legend() {
  const items = [
    ['valid', '有效委托'],
    ['expired', '过期但可见'],
    ['overPrivilege', '越权委托'],
    ['upstreamBroken', '上游失效'],
    ['cycle', '循环委托'],
    ['revoked', '已撤销']
  ];
  return (
    <div className="legend">
      {items.map(([key, label]) => (
        <span className="legend-item" key={key}>
          <span className="legend-line" style={{ background: STATUS_META[key].color }} />
          {label}
        </span>
      ))}
    </div>
  );
}

function edgeTitle(edge) {
  return `${PEOPLE[edge.from].name} → ${PEOPLE[edge.to].name}`;
}

function IssueGroup({ title, edges, onPick, activeId, emptyText }) {
  return (
    <section className="panel-section">
      <h4>{title}（{edges.length}）</h4>
      {edges.length === 0 && <p className="muted">{emptyText}</p>}
      {edges.map((edge) => (
        <button
          key={edge.id}
          type="button"
          className={`issue-row ${activeId === edge.id ? 'issue-row-active' : ''}`}
          onClick={() => onPick(edge.id)}
        >
          <span className="issue-title">{edgeTitle(edge)}</span>
          <span className="issue-meta">
            {ROLES[edge.role].name} · {SCOPES[edge.scope].name}
          </span>
          <span className="issue-note">{edge.note}</span>
        </button>
      ))}
    </section>
  );
}

export function IssuePanel({ result, delegations, onPick, activeId }) {
  const byId = Object.fromEntries(delegations.map((item) => [item.id, item]));
  const get = (ids) => ids.map((id) => byId[id]).filter(Boolean);
  const { issues } = result;
  return (
    <div className="panel">
      <h3>系统检测</h3>
      <IssueGroup
        title="越权委托"
        edges={issues.overPrivilege}
        onPick={onPick}
        activeId={activeId}
        emptyText="未发现超出持有权限的委托"
      />
      <IssueGroup
        title="上游断链"
        edges={issues.upstreamBroken}
        onPick={onPick}
        activeId={activeId}
        emptyText="所有委托人均持有有效授权"
      />
      <IssueGroup
        title="循环委托"
        edges={get(issues.cycle)}
        onPick={onPick}
        activeId={activeId}
        emptyText="未检测到委托环"
      />
      <IssueGroup
        title="已过期但仍可见"
        edges={issues.expired}
        onPick={onPick}
        activeId={activeId}
        emptyText="无过期路径残留"
      />
    </div>
  );
}

export function ChainPanel({ result, onPick, activeId }) {
  const { chains } = result;
  const grouped = {};
  for (const chain of chains) {
    (grouped[chain.personId] ||= []).push(chain);
  }
  return (
    <div className="panel">
      <h3>有效委托路径（{chains.length} 条）</h3>
      <p className="muted">同一人员承担多个角色时，按每条委托分别列出路径。</p>
      {Object.entries(grouped).map(([personId, list]) => (
        <section className="panel-section" key={personId}>
          <h4>{PEOPLE[personId].name}</h4>
          {list.map((chain, index) => (
            <button
              type="button"
              key={`${chain.edgeIds.join('-')}-${index}`}
              className={`chain-row ${activeId === chain.edgeIds[chain.edgeIds.length - 1] ? 'issue-row-active' : ''}`}
              onClick={() => onPick(chain.edgeIds[chain.edgeIds.length - 1])}
            >
              <span className="issue-meta">
                {ROLES[chain.role].name} · {SCOPES[chain.scope].name}
              </span>
              <span className="chain-path">
                {chain.path.map((edge, edgeIndex) => (
                  <span key={edge.id} className="chain-step">
                    {edgeIndex === 0 ? PEOPLE[edge.from].name.split(' · ')[0] : null}
                    {' → '}{PEOPLE[edge.to].name.split(' · ')[0]}
                  </span>
                ))}
              </span>
            </button>
          ))}
        </section>
      ))}
    </div>
  );
}

export function DetailPanel({
  selectedEdge,
  selectedPerson,
  delegations,
  result,
  onToggleRevoke
}) {
  const edge = delegations.find((item) => item.id === selectedEdge);
  if (edge) {
    const state = result.edgeState[edge.id];
    const meta = STATUS_META[state.status];
    return (
      <div className="panel detail-panel">
        <h3>委托详情</h3>
        <dl className="detail-list">
          <dt>委托方向</dt>
          <dd>{edgeTitle(edge)}</dd>
          <dt>委托权限</dt>
          <dd>{ROLES[edge.role].name} · {SCOPES[edge.scope].name}</dd>
          <dt>有效期</dt>
          <dd>{edge.startDate} 至 {edge.endDate}</dd>
          <dt>当前状态</dt>
          <dd style={{ color: meta.color, fontWeight: 700 }}>{meta.label}</dd>
        </dl>
        <p className="issue-note">{edge.note}</p>
        <ul className="reason-list">
          {state.reasons.map((reason) => <li key={reason}>{reason}</li>)}
        </ul>
        <button
          type="button"
          className={edge.revoked ? 'btn btn-restore' : 'btn btn-revoke'}
          onClick={() => onToggleRevoke(edge.id)}
        >
          {edge.revoked ? '恢复该委托' : '撤销该委托'}
        </button>
        {!edge.revoked && (
          <p className="muted small">撤销中间委托后，依赖它的下游权限会即时失效。</p>
        )}
      </div>
    );
  }

  if (selectedPerson) {
    const grants = result.held[selectedPerson] || [];
    return (
      <div className="panel detail-panel">
        <h3>{PEOPLE[selectedPerson].name}</h3>
        <h4>当前有效权限（{grants.length}）</h4>
        {grants.length === 0 && <p className="muted">当前无任何有效权限。</p>}
        {grants.map((key) => {
          const [role, scope] = key.split('@');
          return (
            <div className="grant-chip" key={key}>
              <span style={{ color: ROLES[role].color }}>{ROLES[role].name}</span>
              <span className="muted">@</span>
              <span style={{ color: SCOPES[scope].color }}>{SCOPES[scope].name}</span>
            </div>
          );
        })}
      </div>
    );
  }

  return (
    <div className="panel detail-panel">
      <h3>详情</h3>
      <p className="muted">点击人员查看其有效权限，点击委托边查看状态与撤销操作。</p>
    </div>
  );
}
