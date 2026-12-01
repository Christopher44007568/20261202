import { RELATION_TYPES } from "../data";
import { getEdgeGeometry } from "../graphGeometry";

function GraphEdge({ edge, nodesById, selectedId }) {
  const geometry = getEdgeGeometry(edge, nodesById);
  if (!geometry) return null;
  const relationType = RELATION_TYPES[edge.type];
  const count = edge.relationIds.length;
  const active = selectedId && (edge.from === selectedId || edge.to === selectedId);
  const dimmed = selectedId && !active;
  const label = count > 1 ? `${relationType.label} ×${count}` : relationType.label;
  const labelWidth = count > 1 ? 60 : 44;

  return (
    <g
      className={`graph-edge${active ? " is-active" : ""}${dimmed ? " is-dimmed" : ""}`}
      style={{ "--edge-color": relationType.color }}
    >
      <path
        className="edge-path"
        d={geometry.path}
        markerEnd={`url(#arrow-${edge.type})`}
      />
      <g
        className="edge-label"
        transform={`translate(${geometry.label.x} ${geometry.label.y})`}
      >
        <rect height="20" rx="10" width={labelWidth} x={-labelWidth / 2} y="-10" />
        <text textAnchor="middle" y="3.8">
          {label}
        </text>
      </g>
    </g>
  );
}

export default GraphEdge;
