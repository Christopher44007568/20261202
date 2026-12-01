export const VIEWBOX = { width: 1180, height: 760 };
export const NODE_SIZE = { width: 168, height: 84 };

export function truncateText(value, maxLength = 18) {
  if (!value) return "";
  return value.length > maxLength ? `${value.slice(0, maxLength - 1)}…` : value;
}

export function getBoundaryPoint(node, toward, gap = 5) {
  const dx = toward.x - node.x;
  const dy = toward.y - node.y;
  const halfWidth = NODE_SIZE.width / 2 + gap;
  const halfHeight = NODE_SIZE.height / 2 + gap;
  if (dx === 0 && dy === 0) return { x: node.x, y: node.y };
  const factor = Math.min(
    dx === 0 ? Infinity : halfWidth / Math.abs(dx),
    dy === 0 ? Infinity : halfHeight / Math.abs(dy),
  );
  return { x: node.x + dx * factor, y: node.y + dy * factor };
}

export function getEdgeGeometry(edge, nodesById) {
  const from = nodesById.get(edge.from);
  const to = nodesById.get(edge.to);
  if (!from || !to) return null;

  const start = getBoundaryPoint(from, to, 7);
  const end = getBoundaryPoint(to, from, 10);
  const dx = end.x - start.x;
  const dy = end.y - start.y;
  const length = Math.max(1, Math.hypot(dx, dy));
  const normal = { x: -dy / length, y: dx / length };
  const bendByType = { contains: -15, prerequisite: 22, related: 30 };
  const bend = bendByType[edge.type] ?? 0;
  const control = {
    x: (start.x + end.x) / 2 + normal.x * bend,
    y: (start.y + end.y) / 2 + normal.y * bend,
  };
  const label = {
    x: start.x * 0.25 + control.x * 0.5 + end.x * 0.25,
    y: start.y * 0.25 + control.y * 0.5 + end.y * 0.25,
  };

  return {
    path: `M ${start.x} ${start.y} Q ${control.x} ${control.y} ${end.x} ${end.y}`,
    label,
    bend,
  };
}

export function getSourceLabel(source) {
  return source?.name ?? "未知来源";
}
