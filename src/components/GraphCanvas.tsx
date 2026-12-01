import { useRef } from 'react';
import type { Graph, GraphNode } from '../graph/types';

export const NODE_W = 150;
export const NODE_H = 64;

interface Props {
  graph: Graph;
  cycleNodes: Set<string>;
  cycleEdgeIds: Set<string>;
  selectedNodeId: string | null;
  selectedEdgeId: string | null;
  pendingSourceId: string | null;
  onNodeClick: (id: string) => void;
  onEdgeClick: (id: string) => void;
  onCanvasClick: () => void;
  onNodeDrag: (id: string, x: number, y: number) => void;
}

function edgeEndpoints(from: GraphNode, to: GraphNode) {
  const x1 = from.x + NODE_W / 2;
  const y1 = from.y + NODE_H / 2;
  const x2 = to.x + NODE_W / 2;
  const y2 = to.y + NODE_H / 2;
  const dx = x2 - x1;
  const dy = y2 - y1;
  const len = Math.hypot(dx, dy) || 1;
  // 箭头终点收缩到目标节点边界外一点
  const shrink = Math.min(
    Math.abs((NODE_W / 2 + 4) / (dx / len || 1e-6)),
    Math.abs((NODE_H / 2 + 4) / (dy / len || 1e-6)),
  );
  return { x1, y1, x2: x2 - (dx / len) * shrink, y2: y2 - (dy / len) * shrink };
}

export default function GraphCanvas(props: Props) {
  const svgRef = useRef<SVGSVGElement>(null);
  const dragRef = useRef<{ id: string; dx: number; dy: number } | null>(null);
  const nodeById = new Map(props.graph.nodes.map((n) => [n.id, n]));

  const toSvgCoords = (e: React.PointerEvent) => {
    const svg = svgRef.current!;
    const rect = svg.getBoundingClientRect();
    return {
      x: ((e.clientX - rect.left) / rect.width) * 960,
      y: ((e.clientY - rect.top) / rect.height) * 600,
    };
  };

  return (
    <svg
      ref={svgRef}
      viewBox="0 0 960 600"
      onClick={props.onCanvasClick}
      onPointerMove={(e) => {
        const drag = dragRef.current;
        if (!drag) return;
        const p = toSvgCoords(e);
        props.onNodeDrag(drag.id, Math.max(0, Math.min(960 - NODE_W, p.x - drag.dx)), Math.max(0, Math.min(600 - NODE_H, p.y - drag.dy)));
      }}
      onPointerUp={() => (dragRef.current = null)}
      onPointerLeave={() => (dragRef.current = null)}
    >
      <defs>
        <marker id="arrow" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="7" markerHeight="7" orient="auto-start-reverse">
          <path d="M 0 0 L 10 5 L 0 10 z" fill="#8ba0bd" />
        </marker>
        <marker id="arrow-cycle" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="7" markerHeight="7" orient="auto-start-reverse">
          <path d="M 0 0 L 10 5 L 0 10 z" fill="#dc2626" />
        </marker>
      </defs>

      {props.graph.edges.map((edge) => {
        const from = nodeById.get(edge.from);
        const to = nodeById.get(edge.to);
        if (!from || !to) return null;
        const { x1, y1, x2, y2 } = edgeEndpoints(from, to);
        const inCycle = props.cycleEdgeIds.has(edge.id);
        const cls = `edge-line${edge.id === props.selectedEdgeId ? ' selected' : ''}${inCycle ? ' in-cycle' : ''}`;
        return (
          <g key={edge.id}>
            <line className="edge-hit" x1={x1} y1={y1} x2={x2} y2={y2} onClick={(e) => { e.stopPropagation(); props.onEdgeClick(edge.id); }} />
            <line className={cls} x1={x1} y1={y1} x2={x2} y2={y2} markerEnd={inCycle ? 'url(#arrow-cycle)' : 'url(#arrow)'} pointerEvents="none" />
          </g>
        );
      })}

      {props.graph.nodes.map((node) => {
        const cls = `node-rect${node.id === props.selectedNodeId ? ' selected' : ''}${props.cycleNodes.has(node.id) ? ' in-cycle' : ''}`;
        return (
          <g
            key={node.id}
            transform={`translate(${node.x}, ${node.y})`}
            onPointerDown={(e) => {
              const p = toSvgCoords(e);
              dragRef.current = { id: node.id, dx: p.x - node.x, dy: p.y - node.y };
            }}
            onClick={(e) => {
              e.stopPropagation();
              props.onNodeClick(node.id);
            }}
          >
            <rect className={cls} width={NODE_W} height={NODE_H} />
            {props.pendingSourceId === node.id && <circle cx={NODE_W - 10} cy={10} r={5} fill="#2563eb" />}
            <text x={10} y={20} fontSize={13} fontWeight={600} pointerEvents="none">
              {node.label || node.id}
            </text>
            <text x={10} y={38} fontSize={11} fill="#5b6b82" pointerEvents="none">
              负责人：{node.owner || '—'}
            </text>
            <text x={10} y={54} fontSize={10} fill="#7c8aa0" pointerEvents="none">
              L{node.layer}｜{node.completionCondition ? `完成条件：${node.completionCondition}` : '未设完成条件'}
            </text>
          </g>
        );
      })}
    </svg>
  );
}
