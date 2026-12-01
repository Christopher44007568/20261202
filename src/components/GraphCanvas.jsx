import { useRef, useState } from "react";
import { RELATION_TYPES } from "../data";
import { VIEWBOX } from "../graphGeometry";
import GraphEdge from "./GraphEdge";
import GraphNode from "./GraphNode";
import Icon from "./Icons";

const clampZoom = (value) => Math.min(2.1, Math.max(0.62, value));

function GraphCanvas({
  graph,
  selectedNode,
  onSelectNode,
  onOpenMerge,
  onClearFilters,
  sourceCount,
  totalSourceCount,
}) {
  const svgRef = useRef(null);
  const dragRef = useRef(null);
  const [viewport, setViewport] = useState({ x: 0, y: 0, k: 1 });
  const [isPanning, setIsPanning] = useState(false);
  const selectedId = selectedNode?.id ?? null;
  const nodesById = new Map(graph.nodes.map((node) => [node.id, node]));
  const orderedNodes = [...graph.nodes].sort((a, b) => {
    if (a.id === selectedId) return 1;
    if (b.id === selectedId) return -1;
    return 0;
  });

  const toSvgPoint = (event) => {
    const svg = svgRef.current;
    if (!svg) return { x: 0, y: 0 };
    const point = svg.createSVGPoint();
    point.x = event.clientX;
    point.y = event.clientY;
    return point.matrixTransform(svg.getScreenCTM().inverse());
  };

  const handlePointerDown = (event) => {
    if (event.button !== 0 || event.target.closest?.(".graph-node")) return;
    const start = toSvgPoint(event);
    dragRef.current = {
      pointerId: event.pointerId,
      start,
      origin: viewport,
    };
    event.currentTarget.setPointerCapture?.(event.pointerId);
    setIsPanning(true);
  };

  const handlePointerMove = (event) => {
    const drag = dragRef.current;
    if (!drag || drag.pointerId !== event.pointerId) return;
    const current = toSvgPoint(event);
    setViewport({
      ...drag.origin,
      x: drag.origin.x + current.x - drag.start.x,
      y: drag.origin.y + current.y - drag.start.y,
    });
  };

  const endPan = () => {
    dragRef.current = null;
    setIsPanning(false);
  };

  const zoomAt = (factor, anchor) => {
    setViewport((current) => {
      const nextZoom = clampZoom(current.k * factor);
      const worldX = (anchor.x - current.x) / current.k;
      const worldY = (anchor.y - current.y) / current.k;
      return {
        k: nextZoom,
        x: anchor.x - worldX * nextZoom,
        y: anchor.y - worldY * nextZoom,
      };
    });
  };

  const handleWheel = (event) => {
    event.preventDefault();
    zoomAt(event.deltaY > 0 ? 0.91 : 1.1, toSvgPoint(event));
  };

  const zoomFromCenter = (factor) =>
    zoomAt(factor, { x: VIEWBOX.width / 2, y: VIEWBOX.height / 2 });

  return (
    <section className="graph-panel" aria-label="概念关系图">
      <header className="graph-header">
        <div className="graph-heading">
          <span className="eyebrow">知识网络</span>
          <div className="graph-title-line">
            <h1>概念关系图</h1>
            <span className="view-pill">
              {graph.nodes.length} 节点 · {graph.edges.length} 条关系
            </span>
          </div>
        </div>
        <div className="graph-actions">
          <span className="filter-indicator">
            来源 {sourceCount}/{totalSourceCount}
          </span>
          <button
            className="primary-button"
            disabled={!selectedNode}
            onClick={onOpenMerge}
            title={selectedNode ? "将当前概念与其他同义概念合并" : "请先在图中选择一个概念"}
            type="button"
          >
            <Icon name="merge" size={17} />
            合并同义概念
          </button>
        </div>
      </header>

      <div className={`graph-canvas${isPanning ? " is-panning" : ""}`}>
        <svg
          aria-label="可缩放的概念关系图"
          className="graph-svg"
          onPointerCancel={endPan}
          onPointerDown={handlePointerDown}
          onPointerMove={handlePointerMove}
          onPointerUp={endPan}
          onWheel={handleWheel}
          ref={svgRef}
          role="img"
          viewBox={`0 0 ${VIEWBOX.width} ${VIEWBOX.height}`}
        >
          <defs>
            <pattern
              height="24"
              id="dot-grid"
              patternUnits="userSpaceOnUse"
              width="24"
            >
              <circle cx="1.4" cy="1.4" fill="#d8ded9" r="1.15" />
            </pattern>
            <radialGradient cx="50%" cy="39%" id="canvas-glow" r="70%">
              <stop offset="0%" stopColor="#ffffff" />
              <stop offset="72%" stopColor="#fbfcf9" />
              <stop offset="100%" stopColor="#f4f6f1" />
            </radialGradient>
            <filter
              height="160%"
              id="node-shadow"
              width="160%"
              x="-30%"
              y="-25%"
            >
              <feDropShadow
                dx="0"
                dy="5"
                floodColor="#1d352c"
                floodOpacity="0.09"
                stdDeviation="7"
              />
            </filter>
            {Object.entries(RELATION_TYPES).map(([type, config]) => (
              <marker
                id={`arrow-${type}`}
                key={type}
                markerHeight="9"
                markerWidth="9"
                markerUnits="userSpaceOnUse"
                orient="auto"
                refX="8"
                refY="4.5"
                viewBox="0 0 9 9"
              >
                <path d="M0 0.6 8.4 4.5 0 8.4Z" fill={config.color} />
              </marker>
            ))}
          </defs>

          <rect
            fill="url(#canvas-glow)"
            height={VIEWBOX.height}
            width={VIEWBOX.width}
          />
          <rect fill="url(#dot-grid)" height={VIEWBOX.height} width={VIEWBOX.width} />
          <g
            className="graph-world"
            transform={`translate(${viewport.x} ${viewport.y}) scale(${viewport.k})`}
          >
            {graph.edges.map((edge) => (
              <GraphEdge
                edge={edge}
                key={edge.id}
                nodesById={nodesById}
                selectedId={selectedId}
              />
            ))}
            {orderedNodes.map((node) => (
              <GraphNode
                key={node.id}
                node={node}
                onSelect={onSelectNode}
                selected={node.id === selectedId}
              />
            ))}
          </g>
        </svg>

        {graph.nodes.length === 0 && (
          <div className="graph-empty">
            <div className="graph-empty-icon">
              <Icon name="search" size={24} />
            </div>
            <h3>当前筛选下没有概念</h3>
            <p>调整来源或清空搜索词，即可重新显示关系图。</p>
            <button className="secondary-button" onClick={onClearFilters} type="button">
              清除筛选
            </button>
          </div>
        )}

        <div className="zoom-controls">
          <button
            aria-label="放大"
            onClick={() => zoomFromCenter(1.15)}
            title="放大"
            type="button"
          >
            <Icon name="plus" size={17} />
          </button>
          <span>{Math.round(viewport.k * 100)}%</span>
          <button
            aria-label="缩小"
            onClick={() => zoomFromCenter(0.87)}
            title="缩小"
            type="button"
          >
            <Icon name="minus" size={17} />
          </button>
          <button
            aria-label="重置视图"
            onClick={() => setViewport({ x: 0, y: 0, k: 1 })}
            title="重置视图"
            type="button"
          >
            <Icon name="fit" size={16} />
          </button>
        </div>

        <div className="graph-legend">
          <span className="legend-title">关系</span>
          {Object.entries(RELATION_TYPES).map(([type, config]) => (
            <span className="legend-item" key={type}>
              <i style={{ "--legend-color": config.color }} />
              {config.label}
            </span>
          ))}
          <span className="legend-hint">拖动空白处平移 · 滚轮缩放</span>
        </div>
      </div>
    </section>
  );
}

export default GraphCanvas;
