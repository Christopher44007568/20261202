import { PEOPLE, ROLES, SCOPES } from './model.js';

export const STATUS_META = {
  valid: { label: '有效', color: '#16a34a', dash: null },
  expired: { label: '已过期', color: '#9ca3af', dash: '7 5' },
  overPrivilege: { label: '越权', color: '#dc2626', dash: null },
  upstreamBroken: { label: '上游失效', color: '#ea580c', dash: '2 4' },
  cycle: { label: '循环', color: '#d97706', dash: '6 3' },
  revoked: { label: '已撤销', color: '#6b7280', dash: '2 6' }
};

const NODE_RX = 78;
const NODE_RY = 30;

function edgeGeometry(from, to, direction) {
  const source = PEOPLE[from];
  const target = PEOPLE[to];
  const dx = target.x - source.x;
  const dy = target.y - source.y;
  const length = Math.hypot(dx, dy);
  const ux = dx / length;
  const uy = dy / length;
  // 从节点椭圆边缘起止，避免箭头被节点遮挡
  const startX = source.x + ux * NODE_RX;
  const startY = source.y + uy * NODE_RY;
  const endX = target.x - ux * (NODE_RX + 8);
  const endY = target.y - uy * (NODE_RY + 8);
  const bend = direction === 0 ? 18 : direction === 1 ? 46 : -46;
  const mx = (startX + endX) / 2 - uy * bend;
  const my = (startY + endY) / 2 + ux * bend;
  // 标签取控制点与起点之间的位置，避免压住下游节点
  const labelX = 0.62 * startX + 0.38 * mx;
  const labelY = 0.62 * startY + 0.38 * my;
  return {
    path: `M ${startX} ${startY} Q ${mx} ${my} ${endX} ${endY}`,
    labelX,
    labelY
  };
}

function PersonNode({ person, heldKeys, selectedId, onSelect }) {
  const roles = [...new Set((heldKeys[person.id] || []).map((key) => key.split('@')[0]))];
  const scopes = [...new Set((heldKeys[person.id] || []).map((key) => key.split('@')[1]))];
  const selected = selectedId === person.id;
  return (
    <g
      className={`node ${selected ? 'node-selected' : ''}`}
      transform={`translate(${person.x}, ${person.y})`}
      onClick={() => onSelect(person.id)}
    >
      <ellipse rx={NODE_RX} ry={NODE_RY} className="node-body" />
      <text className="node-name" y={-6}>{person.name}</text>
      <text className="node-sub" y={13}>
        {roles.length ? roles.map((role) => ROLES[role].name).join(' / ') : '无有效权限'}
      </text>
      {scopes.length > 0 && (
        <text className="node-sub" y={25}>
          {scopes.map((scope) => SCOPES[scope].name).join('、')}
        </text>
      )}
    </g>
  );
}

function EdgeLabel({ delegation, geometry, status, selectedEdge, onSelectEdge }) {
  const meta = STATUS_META[status];
  const selected = selectedEdge === delegation.id;
  return (
    <g
      className={`edge-label ${selected ? 'edge-label-selected' : ''}`}
      transform={`translate(${geometry.labelX}, ${geometry.labelY})`}
      onClick={(event) => {
        event.stopPropagation();
        onSelectEdge(delegation.id);
      }}
    >
      <rect
        x={-56}
        y={-22}
        width={112}
        height={44}
        rx={8}
        className="edge-label-bg"
        style={{ stroke: meta.color }}
      />
      <text className="edge-tag" style={{ fill: meta.color }} y={-7}>
        {ROLES[delegation.role].name}
      </text>
      <text className="edge-tag edge-scope" y={5}>
        {SCOPES[delegation.scope].name}
      </text>
      <text className="edge-state" style={{ fill: meta.color }} y={17}>
        {meta.label}
      </text>
    </g>
  );
}

export default function DelegateGraph({
  delegations,
  edgeState,
  held,
  selectedPerson,
  selectedEdge,
  onSelectPerson,
  onSelectEdge
}) {
  const pairCount = {};
  const pairSeen = {};
  for (const item of delegations) {
    const key = [item.from, item.to].sort().join('|');
    pairCount[key] = (pairCount[key] || 0) + 1;
  }

  return (
    <svg
      className="graph-svg"
      viewBox="0 0 1240 560"
      role="img"
      aria-label="权限委托关系图"
      onClick={() => onSelectPerson(null)}
    >
      <defs>
        {Object.entries(STATUS_META).map(([key, meta]) => (
          <marker
            key={key}
            id={`arrow-${key}`}
            viewBox="0 0 10 10"
            refX="8"
            refY="5"
            markerWidth="7"
            markerHeight="7"
            orient="auto-start-reverse"
          >
            <path d="M 0 0 L 10 5 L 0 10 z" fill={meta.color} />
          </marker>
        ))}
      </defs>

      {delegations.map((delegation) => {
        const key = [delegation.from, delegation.to].sort().join('|');
        const parallel = pairCount[key] > 1;
        const seen = pairSeen[key] || 0;
        pairSeen[key] = seen + 1;
        const geometry = edgeGeometry(
          delegation.from,
          delegation.to,
          parallel ? seen + 1 : 0
        );
        const status = edgeState[delegation.id].status;
        const meta = STATUS_META[status];
        return (
          <g key={delegation.id} className="edge">
            <path
              d={geometry.path}
              fill="none"
              stroke={meta.color}
              strokeWidth={selectedEdge === delegation.id ? 3.4 : 2}
              strokeDasharray={meta.dash || undefined}
              markerEnd={`url(#arrow-${status})`}
              className="edge-path"
              onClick={(event) => {
                event.stopPropagation();
                onSelectEdge(delegation.id);
              }}
            />
            <EdgeLabel
              delegation={delegation}
              geometry={geometry}
              status={status}
              selectedEdge={selectedEdge}
              onSelectEdge={onSelectEdge}
            />
          </g>
        );
      })}

      {Object.values(PEOPLE).map((person) => (
        <PersonNode
          key={person.id}
          person={person}
          heldKeys={held}
          selectedId={selectedPerson}
          onSelect={(id) => {
            onSelectPerson(id);
          }}
        />
      ))}
    </svg>
  );
}
