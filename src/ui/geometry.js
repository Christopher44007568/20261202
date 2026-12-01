// SVG 几何辅助：计算边端点偏移与单向箭头位置

const NODE_RADIUS = 26;

export function nodeCenter(node) {
  return { x: node.x, y: node.y };
}

// 线段从节点边缘出发，避免箭头/连线被节点图形盖住
export function edgeEndpoints(from, to) {
  const dx = to.x - from.x;
  const dy = to.y - from.y;
  const length = Math.hypot(dx, dy) || 1;
  const ux = dx / length;
  const uy = dy / length;
  return {
    x1: from.x + ux * NODE_RADIUS,
    y1: from.y + uy * NODE_RADIUS,
    x2: to.x - ux * NODE_RADIUS,
    y2: to.y - uy * NODE_RADIUS,
    midX: (from.x + to.x) / 2,
    midY: (from.y + to.y) / 2,
  };
}

// 单向边箭头：位于线段中点并朝目标方向偏移
export function arrowPoints(from, to) {
  const ep = edgeEndpoints(from, to);
  const dx = ep.x2 - ep.x1;
  const dy = ep.y2 - ep.y1;
  const length = Math.hypot(dx, dy) || 1;
  const ux = dx / length;
  const uy = dy / length;
  const baseX = (ep.x1 + ep.x2) / 2 + ux * 8;
  const baseY = (ep.y1 + ep.y2) / 2 + uy * 8;
  const size = 9;
  const px = -uy;
  const py = ux;
  const tipX = baseX + ux * size;
  const tipY = baseY + uy * size;
  return `${tipX},${tipY} ${baseX + px * size * 0.6},${
    baseY + py * size * 0.6
  } ${baseX - px * size * 0.6},${baseY - py * size * 0.6}`;
}

export { NODE_RADIUS };
