/**
 * SVG 画布几何工具：节点半径、双向边弯曲、箭头端点与标签定位。
 */

export const NODE_RADIUS = 26;

/**
 * 判断某条边是否存在反向边（同一对场站双向通行）。
 * @param {Array} edges
 * @param {{ from: string, to: string }} edge
 * @returns {boolean}
 */
export function hasReverseEdge(edges, edge) {
  return edges.some((item) => item.from === edge.to && item.to === edge.from);
}

/**
 * 计算一条边的绘制参数。双向边各向一侧弯曲，避免重叠；
 * 单方向边沿直线绘制。
 *
 * @param {{x:number,y:number}} from
 * @param {{x:number,y:number}} to
 * @param {boolean} curved
 * @param {number} curveSign 双向边中两条边分别取 +1 / -1
 * @returns {{ path: string, labelX: number, labelY: number, endX: number, endY: number }}
 */
export function edgeGeometry(from, to, curved, curveSign = 1) {
  const dx = to.x - from.x;
  const dy = to.y - from.y;
  const length = Math.hypot(dx, dy) || 1;
  const unitX = dx / length;
  const unitY = dy / length;

  // 箭头终点收缩到节点圆周边界。
  const endX = to.x - unitX * NODE_RADIUS;
  const endY = to.y - unitY * NODE_RADIUS;
  const startX = from.x + unitX * NODE_RADIUS;
  const startY = from.y + unitY * NODE_RADIUS;

  if (!curved) {
    return {
      path: `M ${startX} ${startY} L ${endX} ${endY}`,
      labelX: (startX + endX) / 2,
      labelY: (startY + endY) / 2,
      endX,
      endY,
    };
  }

  // 垂直方向控制点，曲率固定 36px。
  const offset = 36 * curveSign;
  const perpX = -unitY;
  const perpY = unitX;
  const controlX = (startX + endX) / 2 + perpX * offset;
  const controlY = (startY + endY) / 2 + perpY * offset;

  // 二次贝塞尔曲线，标签放在 t=0.5 处（控制点与中点的中点）。
  const midX = (startX + endX) / 2;
  const midY = (startY + endY) / 2;
  return {
    path: `M ${startX} ${startY} Q ${controlX} ${controlY} ${endX} ${endY}`,
    labelX: 0.5 * midX + 0.5 * controlX,
    labelY: 0.5 * midY + 0.5 * controlY,
    endX,
    endY,
  };
}
