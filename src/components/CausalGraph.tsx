import { useRef, useState } from 'react';
import type {
  CausalAnalysis,
} from '../causality';
import type {
  ChainEdge,
  ChainNode,
  ConclusionState,
  Selection,
} from '../types';
import {
  activeVersion,
  clamp,
  formatTime,
  RELATION_LABELS,
  truncate,
} from '../utils';

const NODE_SIZE = {
  event: { width: 202, height: 96 },
  evidence: { width: 190, height: 92 },
  hypothesis: { width: 204, height: 96 },
} as const;

const EDGE_LABELS: Record<ConclusionState, string> = {
  stable: '已证实',
  'pending-review': '待复核',
  unsupported: '证据不足',
  'temporal-conflict': '时间冲突',
  assumption: '依赖假设',
};

const TYPE_COLORS = {
  event: { main: '#315d8b', soft: '#edf4fb', border: '#c9d8e7' },
  evidence: { main: '#0f7b70', soft: '#eaf7f4', border: '#b9ddd7' },
  hypothesis: { main: '#a66508', soft: '#fff7e8', border: '#ead4a8' },
} as const;

interface CausalGraphProps {
  nodes: ChainNode[];
  edges: ChainEdge[];
  analysis: CausalAnalysis;
  selection: Selection;
  connectMode: boolean;
  connectSourceId: string | null;
  zoom: number;
  onSelect: (selection: Selection) => void;
  onNodeClick: (node: ChainNode) => void;
  onEdgeClick: (edge: ChainEdge) => void;
  onNodeMove: (nodeId: string, x: number, y: number) => void;
}

interface DragState {
  nodeId: string;
  dx: number;
  dy: number;
  x: number;
  y: number;
}

function nodeSize(node: ChainNode) {
  return NODE_SIZE[node.kind];
}

function nodeTimeLabel(node: ChainNode): string {
  if (node.kind === 'evidence') {
    const version = activeVersion(node);
    return `${formatTime(version.capturedAt)} · ${version.label.split('·')[0].trim()}`;
  }
  return `${formatTime(node.occurredAt)} CST`;
}

function subLabel(node: ChainNode): string {
  if (node.kind === 'event') {
    return node.certainty === 'reported' ? '事件 · 转述' : '事件 · 已观察';
  }
  if (node.kind === 'evidence') {
    return node.keyEvidence ? '证据 · 关键' : '证据 · 辅助';
  }
  return node.state === 'asserted' ? '假设 · 按事实使用' : '假设 · 待确认';
}

function port(source: ChainNode, target: ChainNode) {
  const sourceSize = nodeSize(source);
  const targetSize = nodeSize(target);
  const sx = source.x + sourceSize.width / 2;
  const sy = source.y + sourceSize.height / 2;
  const tx = target.x + targetSize.width / 2;
  const ty = target.y + targetSize.height / 2;
  const dx = tx - sx;
  const dy = ty - sy;
  const txRatio =
    Math.abs(dx) > 0
      ? (sourceSize.width / 2 + 8) / Math.abs(dx)
      : Number.POSITIVE_INFINITY;
  const tyRatio =
    Math.abs(dy) > 0
      ? (sourceSize.height / 2 + 8) / Math.abs(dy)
      : Number.POSITIVE_INFINITY;
  const sourceRatio = Math.min(txRatio, tyRatio, 0.47);
  const targetTxRatio =
    Math.abs(dx) > 0
      ? (targetSize.width / 2 + 8) / Math.abs(dx)
      : Number.POSITIVE_INFINITY;
  const targetTyRatio =
    Math.abs(dy) > 0
      ? (targetSize.height / 2 + 8) / Math.abs(dy)
      : Number.POSITIVE_INFINITY;
  const targetRatio = Math.min(targetTxRatio, targetTyRatio, 0.47);
  return {
    x1: sx + dx * sourceRatio,
    y1: sy + dy * sourceRatio,
    x2: tx - dx * targetRatio,
    y2: ty - dy * targetRatio,
  };
}

function edgeGeometry(edge: ChainEdge, nodes: ChainNode[]) {
  const source = nodes.find((node) => node.id === edge.sourceId);
  const target = nodes.find((node) => node.id === edge.targetId);
  if (!source || !target) return null;
  const points = port(source, target);
  const dx = points.x2 - points.x1;
  const bend = edge.kind === 'supports' ? 0.32 : 0.46;
  const c1x = points.x1 + dx * bend;
  const c1y = points.y1;
  const c2x = points.x2 - dx * bend;
  const c2y = points.y2;
  const path = `M ${points.x1} ${points.y1} C ${c1x} ${c1y}, ${c2x} ${c2y}, ${points.x2} ${points.y2}`;
  const labelX =
    0.125 * points.x1 +
    0.375 * c1x +
    0.375 * c2x +
    0.125 * points.x2;
  const labelY =
    0.125 * points.y1 +
    0.375 * c1y +
    0.375 * c2y +
    0.125 * points.y2;
  return { path, labelX, labelY };
}

function edgeTone(edge: ChainEdge, analysis: CausalAnalysis) {
  if (edge.kind === 'supports') {
    return { color: '#1b8f80', dash: '5 5', marker: 'arrow-support' };
  }
  if (edge.kind === 'excludes') {
    return { color: '#c44f51', dash: '3 5', marker: 'arrow-exclude' };
  }
  const state = analysis.edgeStates.get(edge.id);
  if (state === 'pending-review' || state === 'assumption') {
    return { color: '#bd7a13', dash: '6 4', marker: 'arrow-pending' };
  }
  if (state === 'temporal-conflict') {
    return { color: '#c44f51', dash: '2 4', marker: 'arrow-exclude' };
  }
  if (state === 'unsupported') {
    return { color: '#8d96a3', dash: '6 4', marker: 'arrow-muted' };
  }
  return { color: '#60748b', dash: undefined, marker: 'arrow-cause' };
}

export function CausalGraph({
  nodes,
  edges,
  analysis,
  selection,
  connectMode,
  connectSourceId,
  zoom,
  onSelect,
  onNodeClick,
  onEdgeClick,
  onNodeMove,
}: CausalGraphProps) {
  const svgRef = useRef<SVGSVGElement>(null);
  const movedRef = useRef(false);
  const [drag, setDrag] = useState<DragState | null>(null);

  const toCanvas = (clientX: number, clientY: number) => {
    const svg = svgRef.current;
    if (!svg) return { x: 0, y: 0 };
    const point = svg.createSVGPoint();
    point.x = clientX;
    point.y = clientY;
    const matrix = svg.getScreenCTM();
    return matrix ? point.matrixTransform(matrix.inverse()) : { x: 0, y: 0 };
  };

  const startDrag = (event: React.PointerEvent, node: ChainNode) => {
    if (connectMode) return;
    const point = toCanvas(event.clientX, event.clientY);
    movedRef.current = false;
    event.currentTarget.setPointerCapture(event.pointerId);
    setDrag({
      nodeId: node.id,
      dx: point.x - node.x,
      dy: point.y - node.y,
      x: node.x,
      y: node.y,
    });
  };

  const moveDrag = (event: React.PointerEvent) => {
    if (!drag) return;
    const point = toCanvas(event.clientX, event.clientY);
    const x = clamp(point.x - drag.dx, 12, 1030 - NODE_SIZE.event.width - 12);
    const y = clamp(point.y - drag.dy, 12, 552);
    if (Math.abs(x - drag.x) > 2 || Math.abs(y - drag.y) > 2) {
      movedRef.current = true;
    }
    setDrag({ ...drag, x, y });
  };

  const endDrag = () => {
    if (!drag) return;
    if (movedRef.current) onNodeMove(drag.nodeId, drag.x, drag.y);
    setDrag(null);
    window.setTimeout(() => {
      movedRef.current = false;
    }, 0);
  };

  const handleNodeClick = (node: ChainNode) => {
    if (movedRef.current) return;
    onNodeClick(node);
  };

  return (
    <div className="graph-stage">
      <svg
        ref={svgRef}
        className={`causal-canvas${connectMode ? ' is-connecting' : ''}`}
        viewBox={`${(1060 - 1060 / zoom) / 2} ${(600 - 600 / zoom) / 2} ${1060 / zoom} ${600 / zoom}`}
        role="img"
        aria-label="事件因果链图谱"
        onPointerMove={moveDrag}
        onPointerUp={endDrag}
        onPointerCancel={endDrag}
        onClick={(event) => {
          if (event.target === event.currentTarget && !connectMode) {
            onSelect(null);
          }
        }}
      >
        <defs>
          <pattern
            id="dot-grid"
            width="18"
            height="18"
            patternUnits="userSpaceOnUse"
          >
            <circle cx="1.4" cy="1.4" r="1.05" fill="#cbd4dd" opacity=".72" />
          </pattern>
          <filter
            id="node-shadow"
            x="-20%"
            y="-20%"
            width="140%"
            height="150%"
          >
            <feDropShadow
              dx="0"
              dy="4"
              stdDeviation="5"
              floodColor="#1d3347"
              floodOpacity=".09"
            />
          </filter>
          <marker
            id="arrow-cause"
            markerWidth="8"
            markerHeight="8"
            refX="7"
            refY="4"
            orient="auto"
          >
            <path d="M0 0 8 4 0 8Z" fill="#60748b" />
          </marker>
          <marker
            id="arrow-support"
            markerWidth="8"
            markerHeight="8"
            refX="7"
            refY="4"
            orient="auto"
          >
            <path d="M0 0 8 4 0 8Z" fill="#1b8f80" />
          </marker>
          <marker
            id="arrow-exclude"
            markerWidth="8"
            markerHeight="8"
            refX="7"
            refY="4"
            orient="auto"
          >
            <path d="M0 0 8 4 0 8Z" fill="#c44f51" />
          </marker>
          <marker
            id="arrow-pending"
            markerWidth="8"
            markerHeight="8"
            refX="7"
            refY="4"
            orient="auto"
          >
            <path d="M0 0 8 4 0 8Z" fill="#bd7a13" />
          </marker>
          <marker
            id="arrow-muted"
            markerWidth="8"
            markerHeight="8"
            refX="7"
            refY="4"
            orient="auto"
          >
            <path d="M0 0 8 4 0 8Z" fill="#8d96a3" />
          </marker>
        </defs>
        <rect width="1060" height="600" fill="#f8fafb" />
        <rect width="1060" height="600" fill="url(#dot-grid)" />

        <g className="graph-edges">
          {edges.map((edge) => {
            const geometry = edgeGeometry(edge, nodes);
            if (!geometry) return null;
            const tone = edgeTone(edge, analysis);
            const selected =
              selection?.type === 'edge' && selection.id === edge.id;
            const state = analysis.edgeStates.get(edge.id);
            const label =
              edge.kind === 'causes' && state
                ? `${RELATION_LABELS[edge.kind]} · ${EDGE_LABELS[state]}`
                : RELATION_LABELS[edge.kind];
            const source = nodes.find((node) => node.id === edge.sourceId);
            const target = nodes.find((node) => node.id === edge.targetId);
            if (!source || !target) return null;

            return (
              <g
                key={edge.id}
                className={`graph-edge ${edge.kind}${selected ? ' selected' : ''}`}
              >
                <path
                  className="edge-hit"
                  d={geometry.path}
                  onClick={(event) => {
                    event.stopPropagation();
                    onEdgeClick(edge);
                  }}
                />
                <path
                  d={geometry.path}
                  fill="none"
                  stroke={tone.color}
                  strokeWidth={selected ? 2.5 : edge.kind === 'causes' ? 1.8 : 1.6}
                  strokeDasharray={tone.dash}
                  markerEnd={`url(#${tone.marker})`}
                  opacity={selected ? 1 : 0.86}
                />
                <g
                  className="edge-label"
                  transform={`translate(${geometry.labelX}, ${geometry.labelY})`}
                  onClick={(event) => {
                    event.stopPropagation();
                    onEdgeClick(edge);
                  }}
                >
                  <rect
                    x={-label.length * 4.3 - 8}
                    y="-10"
                    width={label.length * 8.6 + 16}
                    height="20"
                    rx="10"
                    fill="#fff"
                    stroke={tone.color}
                    strokeOpacity=".25"
                  />
                  <circle cx={-label.length * 4.3 - 1} cy="0" r="2.4" fill={tone.color} />
                  <text
                    y="3.2"
                    textAnchor="middle"
                    fontSize="9.5"
                    fontWeight="600"
                    fill={tone.color}
                  >
                    {label}
                  </text>
                </g>
              </g>
            );
          })}
        </g>

        <g className="graph-nodes">
          {nodes.map((node) => {
            const size = nodeSize(node);
            const displayed = drag?.nodeId === node.id ? { ...node, x: drag.x, y: drag.y } : node;
            const palette = TYPE_COLORS[node.kind];
            const selected =
              selection?.type === 'node' && selection.id === node.id;
            const isSource = connectSourceId === node.id;
            const asserted =
              node.kind === 'hypothesis' && node.state === 'asserted';
            const draftEvidence =
              node.kind === 'evidence' &&
              activeVersion(node).state !== 'verified';
            const time = nodeTimeLabel(node);

            return (
              <g
                key={node.id}
                className={`graph-node ${node.kind}${selected ? ' selected' : ''}${
                  isSource ? ' connect-source' : ''
                }${connectMode ? ' connectable' : ''}`}
                transform={`translate(${displayed.x}, ${displayed.y})`}
                role="button"
                tabIndex={0}
                aria-label={`${subLabel(node)}：${node.title}`}
                onPointerDown={(event) => startDrag(event, node)}
                onClick={() => handleNodeClick(node)}
                onKeyDown={(event) => {
                  if (event.key === 'Enter' || event.key === ' ') {
                    event.preventDefault();
                    onNodeClick(node);
                  }
                }}
              >
                {selected && (
                  <rect
                    x="-5"
                    y="-5"
                    width={size.width + 10}
                    height={size.height + 10}
                    rx="14"
                    fill="none"
                    stroke={palette.main}
                    strokeOpacity=".22"
                    strokeWidth="5"
                  />
                )}
                {isSource && (
                  <rect
                    x="-6"
                    y="-6"
                    width={size.width + 12}
                    height={size.height + 12}
                    rx="15"
                    fill="none"
                    stroke="#2b6de0"
                    strokeWidth="2.5"
                    strokeDasharray="5 4"
                  />
                )}
                <rect
                  width={size.width}
                  height={size.height}
                  rx="10"
                  fill="#fff"
                  stroke={selected ? palette.main : palette.border}
                  strokeWidth={selected ? 2 : 1.2}
                  filter="url(#node-shadow)"
                />
                <path
                  d={`M 0 10 Q 0 0 10 0 H ${size.width - 10} Q ${size.width} 0 ${size.width} 10 V 34 H 0 Z`}
                  fill={palette.soft}
                />
                <line
                  x1="0"
                  y1="34"
                  x2={size.width}
                  y2="34"
                  stroke={palette.border}
                  strokeWidth="1"
                />
                <rect x="12" y="11" width="16" height="16" rx="5" fill={palette.main} />
                <text
                  x="20"
                  y="22.5"
                  textAnchor="middle"
                  fontSize="8.5"
                  fontWeight="800"
                  fill="#fff"
                >
                  {node.kind === 'event' ? 'E' : node.kind === 'evidence' ? '证' : 'H'}
                </text>
                <text
                  x="34"
                  y="22"
                  fontSize="9.5"
                  fontWeight="600"
                  letterSpacing=".25"
                  fill={palette.main}
                >
                  {subLabel(node)}
                </text>
                {asserted && (
                  <g transform={`translate(${size.width - 63}, 9)`}>
                    <rect width="53" height="18" rx="9" fill="#fceaea" />
                    <text
                      x="26.5"
                      y="12.5"
                      textAnchor="middle"
                      fontSize="8.5"
                      fontWeight="700"
                      fill="#b33d40"
                    >
                      事实化
                    </text>
                  </g>
                )}
                {draftEvidence && !asserted && (
                  <g transform={`translate(${size.width - 49}, 9)`}>
                    <rect width="39" height="18" rx="9" fill="#fff0d7" />
                    <text
                      x="19.5"
                      y="12.5"
                      textAnchor="middle"
                      fontSize="8.5"
                      fontWeight="700"
                      fill="#a76a0a"
                    >
                      草稿
                    </text>
                  </g>
                )}
                <text
                  x="12"
                  y="55"
                  fontSize="13.5"
                  fontWeight="700"
                  fill="#1b2a3a"
                >
                  {truncate(node.title, node.kind === 'evidence' ? 16 : 18)}
                </text>
                <text x="12" y="70" fontSize="9.4" fill="#6f7d8c">
                  {truncate(node.description, 27)}
                </text>
                <line
                  x1="12"
                  y1={size.height - 21}
                  x2={size.width - 12}
                  y2={size.height - 21}
                  stroke="#e7ecf1"
                  strokeWidth="1"
                />
                <circle
                  cx="15"
                  cy={size.height - 10}
                  r="2.6"
                  fill={draftEvidence ? '#c38217' : palette.main}
                />
                <text
                  x="22"
                  y={size.height - 7}
                  fontSize="8.8"
                  fontWeight="600"
                  fill={draftEvidence ? '#a76a0a' : '#5d6b7a'}
                >
                  {time}
                </text>
                {node.kind === 'evidence' && (
                  <text
                    x={size.width - 12}
                    y={size.height - 7}
                    textAnchor="end"
                    fontSize="8.5"
                    fill="#8b96a2"
                  >
                    {node.versions.length} 个版本
                  </text>
                )}
              </g>
            );
          })}
        </g>
      </svg>
      <div className="graph-zoom-indicator">{Math.round(zoom * 100)}%</div>
    </div>
  );
}
