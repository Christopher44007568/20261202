// 疏散路径规划：最近合法出口搜索
//
// 状态约定：
//   ok                 可达且路径上每条边容量都 >= 起始房间人数
//   capacity_insufficient 存在可达出口，但最近出口路径上有边容量不足
//   unreachable        沿当前单向限制无法到达任何出口
//   invalid            起始节点不存在 / 本身不是可疏散节点

import { buildAdjacency } from './model.js';

function distance(a, b) {
  return Math.hypot(a.x - b.x, a.y - b.y);
}

// Dijkstra（边权为节点间几何距离），返回到所有节点的前驱与距离
function dijkstra(graph, sourceId) {
  const adjacency = buildAdjacency(graph);
  const nodeById = new Map(graph.nodes.map((node) => [node.id, node]));
  const dist = new Map();
  const prev = new Map();
  const visited = new Set();
  const queue = new Set(graph.nodes.map((node) => node.id));

  for (const id of queue) dist.set(id, id === sourceId ? 0 : Infinity);
  if (!nodeById.has(sourceId)) return { dist, prev };

  while (queue.size) {
    let current = null;
    let best = Infinity;
    for (const id of queue) {
      const value = dist.get(id);
      if (value < best) {
        best = value;
        current = id;
      }
    }
    if (current === null || best === Infinity) break;
    queue.delete(current);
    visited.add(current);

    for (const link of adjacency.get(current) || []) {
      if (visited.has(link.nodeId)) continue;
      const alt =
        dist.get(current) + distance(nodeById.get(current), nodeById.get(link.nodeId));
      if (alt < dist.get(link.nodeId)) {
        dist.set(link.nodeId, alt);
        prev.set(link.nodeId, { nodeId: current, edgeId: link.edgeId });
      }
    }
  }
  return { dist, prev };
}

function reconstruct(prev, targetId) {
  const nodeIds = [targetId];
  const edgeIds = [];
  let cursor = targetId;
  while (prev.has(cursor)) {
    const step = prev.get(cursor);
    edgeIds.push(step.edgeId);
    nodeIds.push(step.nodeId);
    cursor = step.nodeId;
  }
  nodeIds.reverse();
  edgeIds.reverse();
  return { nodeIds, edgeIds };
}

// 搜索 sourceId 到最近出口的疏散路径
// requiredCapacity 缺省取起始节点 occupants
export function planEvacuation(graph, sourceId, requiredCapacity) {
  const source = graph.nodes.find((node) => node.id === sourceId);
  if (!source) {
    return { status: 'invalid', sourceId, reason: '起始节点不存在' };
  }
  if (source.type === 'exit') {
    return {
      status: 'ok',
      sourceId,
      exitId: source.id,
      nodeIds: [source.id],
      edgeIds: [],
      requiredCapacity: 0,
      bottleneckEdgeIds: [],
      totalLength: 0,
    };
  }

  const need =
    requiredCapacity === undefined ? source.occupants || 0 : requiredCapacity;
  const { dist, prev } = dijkstra(graph, sourceId);

  let exitId = null;
  let bestDistance = Infinity;
  for (const node of graph.nodes) {
    if (node.type !== 'exit') continue;
    const value = dist.get(node.id);
    if (value !== undefined && value < bestDistance) {
      bestDistance = value;
      exitId = node.id;
    }
  }

  if (exitId === null) {
    return {
      status: 'unreachable',
      sourceId,
      requiredCapacity: need,
      reason: '受单向限制，当前节点无法到达任何出口',
    };
  }

  const { nodeIds, edgeIds } = reconstruct(prev, exitId);
  const edgeById = new Map(graph.edges.map((edge) => [edge.id, edge]));
  const bottleneckEdgeIds = edgeIds.filter((edgeId) => {
    const edge = edgeById.get(edgeId);
    return !edge || edge.capacity < need;
  });

  if (bottleneckEdgeIds.length) {
    return {
      status: 'capacity_insufficient',
      sourceId,
      exitId,
      nodeIds,
      edgeIds,
      requiredCapacity: need,
      bottleneckEdgeIds,
      totalLength: bestDistance,
      reason: `最近出口可达，但有 ${bottleneckEdgeIds.length} 条路径容量小于 ${need} 人`,
    };
  }

  return {
    status: 'ok',
    sourceId,
    exitId,
    nodeIds,
    edgeIds,
    requiredCapacity: need,
    bottleneckEdgeIds: [],
    totalLength: bestDistance,
  };
}

export const STATUS_LABELS = {
  ok: '合法路径',
  capacity_insufficient: '容量不足',
  unreachable: '不可达',
  invalid: '无效查询',
};
