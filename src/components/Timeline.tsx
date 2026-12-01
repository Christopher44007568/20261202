import type { ChainNode, Selection } from '../types';
import {
  activeVersion,
  formatDate,
  formatTime,
  truncate,
} from '../utils';
import { Icon } from './Icon';

interface TimelineEntry {
  node: ChainNode;
  at: string;
}

interface TimelineProps {
  nodes: ChainNode[];
  selection: Selection;
  onSelect: (selection: Selection) => void;
}

function timelineTime(node: ChainNode) {
  if (node.kind === 'evidence') return activeVersion(node).capturedAt;
  return node.occurredAt;
}

export function Timeline({ nodes, selection, onSelect }: TimelineProps) {
  const entries: TimelineEntry[] = nodes
    .map((node) => ({ node, at: timelineTime(node) }))
    .filter((entry): entry is TimelineEntry => Boolean(entry.at))
    .sort(
      (a, b) => new Date(a.at).getTime() - new Date(b.at).getTime(),
    );

  const startX = 42;
  const endX = 958;
  const gap = entries.length > 1 ? (endX - startX) / (entries.length - 1) : 0;
  const dateLabel =
    entries.length > 0
      ? formatDate(entries[0].at).replace('/', ' 月 ') + ' 日'
      : '';

  return (
    <section className="timeline-card">
      <div className="card-heading timeline-heading">
        <div className="heading-title">
          <span className="heading-icon">
            <Icon name="history" size={16} />
          </span>
          <div>
            <h2>时间轴</h2>
            <p>时间顺序随当前证据版本实时更新</p>
          </div>
        </div>
        <div className="timeline-meta">
          <span className="live-dot" />
          <span>{dateLabel} · {entries.length} 个时间点</span>
        </div>
      </div>
      <div className="timeline-scroll">
        <svg
          className="timeline-svg"
          viewBox="0 0 1000 132"
          role="img"
          aria-label="事件与证据时间轴"
        >
          <line
            x1="18"
            y1="66"
            x2="982"
            y2="66"
            stroke="#dce4ea"
            strokeWidth="1.4"
          />
          <rect x="18" y="64.8" width="964" height="2.4" fill="#eef2f5" />
          {entries.map((entry, index) => {
            const { node, at } = entry;
            const x = startX + gap * index;
            const selected =
              selection?.type === 'node' && selection.id === node.id;
            const color =
              node.kind === 'event'
                ? '#315d8b'
                : node.kind === 'evidence'
                  ? '#0f7b70'
                  : '#a66508';
            const soft =
              node.kind === 'event'
                ? '#edf4fb'
                : node.kind === 'evidence'
                  ? '#eaf7f4'
                  : '#fff7e8';
            const typeLabel =
              node.kind === 'event' ? '事件' : node.kind === 'evidence' ? '证据' : '假设';

            return (
              <g
                key={node.id}
                className="timeline-entry"
                onClick={() => onSelect({ type: 'node', id: node.id })}
                role="button"
                tabIndex={0}
                onKeyDown={(event) => {
                  if (event.key === 'Enter' || event.key === ' ') {
                    onSelect({ type: 'node', id: node.id });
                  }
                }}
              >
                {selected && (
                  <rect
                    x={x - 39}
                    y="16"
                    width="78"
                    height="102"
                    rx="9"
                    fill={soft}
                    stroke={color}
                    strokeOpacity=".24"
                  />
                )}
                <line
                  x1={x}
                  y1="57"
                  x2={x}
                  y2="75"
                  stroke={color}
                  strokeWidth="1"
                  strokeOpacity=".45"
                />
                <text
                  x={x}
                  y="29"
                  textAnchor="middle"
                  fontSize="9.5"
                  fontWeight="700"
                  fill={color}
                >
                  {formatTime(at)}
                </text>
                <text
                  x={x}
                  y="42"
                  textAnchor="middle"
                  fontSize="7.8"
                  fill="#8a97a4"
                >
                  {typeLabel}
                </text>
                {node.kind === 'hypothesis' ? (
                  <path
                    d={`M ${x} 58 L ${x + 8} 73 L ${x - 8} 73 Z`}
                    fill={selected ? color : '#fff'}
                    stroke={color}
                    strokeWidth="2"
                  />
                ) : node.kind === 'evidence' ? (
                  <rect
                    x={x - 6}
                    y="60"
                    width="12"
                    height="12"
                    rx="2.5"
                    transform={`rotate(45 ${x} 66)`}
                    fill={selected ? color : '#fff'}
                    stroke={color}
                    strokeWidth="2"
                  />
                ) : (
                  <circle
                    cx={x}
                    cy="66"
                    r="6"
                    fill={selected ? color : '#fff'}
                    stroke={color}
                    strokeWidth="2"
                  />
                )}
                <text
                  x={x}
                  y="92"
                  textAnchor="middle"
                  fontSize="9.2"
                  fontWeight={selected ? 700 : 600}
                  fill={selected ? '#1b2a3a' : '#4e5e6e'}
                >
                  {truncate(node.title, 8)}
                </text>
                {node.kind === 'evidence' && (
                  <text
                    x={x}
                    y="106"
                    textAnchor="middle"
                    fontSize="7.6"
                    fill="#8a97a4"
                  >
                    {activeVersion(node).label.split('·')[0].trim()}
                  </text>
                )}
              </g>
            );
          })}
        </svg>
      </div>
    </section>
  );
}
