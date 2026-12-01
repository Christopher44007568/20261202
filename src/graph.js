/**
 运输路径容量图 —— 纯函数图算法模块。
 *
 * 数据模型：
 *  Station    场站节点 { id, name, pos:{x,y} }
 *  Constraint 限制条件   { id, name, desc }
 *  Edge       有向边    { id, from, to, capacity, distance, constraintId, closed }
 */

/**
 * 判断一条边在当前条件下是否可用。
 * 被关闭的边、携带被排除限制条件的边均视为不可用。
 *
 * @param {Edge} edge
 * @param {ReadonlySet<string>} closedIds 已关闭边 id 集合（edge.closed 也会一并判断）
 * @param {ReadonlySet<string>} excludedConstraintIds 被排除的限制条件 id 集合
 * @returns {boolean}
 */
export function isEdgeAvailable(edge, closedIds, excludedConstraintIds) {
  if (edge.closed || closedIds.has(edge.id)) return false;
  if (edge.constraintId && excludedConstraintIds.has(edge.constraintId)) {
    return false;
  }
  return true;
}

/**
 * 依据可用边构建邻接表。
 *
 * @param {Edge[]} edges
 * @param {ReadonlySet<string>} closedIds
 * @param {ReadonlySet<string>} excludedConstraintIds
 * @returns {Map<string, Array<{ edge: Edge, to: string }>>}
 */
export function buildAdjacency(edges, closedIds, excludedConstraintIds) {
  /** @type {Map<string, Array<{ edge: Edge, to: string }>>} */
  const adjacency = new Map();
  for (const edge of edges) {
    if (!isEdgeAvailable(edge, closedIds, excludedConstraintIds)) continue;
    if (!adjacency.has(edge.from)) adjacency.set(edge.from, []);
    adjacency.get(edge.from).push({ edge, to: edge.to });
  }
  return adjacency;
}

/**
 * 取两个场站之间一条不可用但在“全量网络”中存在的边，用于解释不可达原因。
 *
 * @param {Edge[]} edges
 * @param {ReadonlySet<string>} closedIds
 * @param {ReadonlySet<string>} excludedConstraintIds
 * @returns {Edge[]}
 */
export function blockedEdges(edges, closedIds, excludedConstraintIds) {
  return edges.filter((edge) => !isEdgeAvailable(edge, closedIds, excludedConstraintIds));
}

/**
 * 枚举 source -> target 的全部简单路径（无环路径），按里程升序。
 * 每条路径包含里程合计、容量瓶颈（最小边容量）与瓶颈边。
 * 简单路径保证环上的边不会被重复计入。
 *
 * @param {Station[]} stations
 * @param {Edge[]} edges
 * @param {string} sourceId
 * @param {string} targetId
 * @param {ReadonlySet<string>} closedIds
 * @param {ReadonlySet<string>} excludedConstraintIds
 * @param {{ maxPaths?: number }} [options]
 * @returns {{ edgeIds: string[], distance: number, bottleneck: number, bottleneckEdgeId: string|null }[]}
 */
export function enumeratePaths(
  stations,
  edges,
  sourceId,
  targetId,
  closedIds,
  excludedConstraintIds,
  options = {},
) {
  const maxPaths = options.maxPaths ?? 12;
  if (!sourceId || !targetId || sourceId === targetId) return [];
  const known = new Set(stations.map((station) => station.id));
  if (!known.has(sourceId) || !known.has(targetId)) return [];

  const adjacency = buildAdjacency(edges, closedIds, excludedConstraintIds);
  /** @type {{ edgeIds: string[], distance: number, bottleneck: number, bottleneckEdgeId: string|null }[]} */
  const results = [];
  const visited = new Set([sourceId]);

  /**
   * @param {string} nodeId
   * @param {string[]} edgeIds
   * @param {number} distance
   * @param {number} bottleneck
   * @param {string|null} bottleneckEdgeId
   */
  function dfs(nodeId, edgeIds, distance, bottleneck, bottleneckEdgeId) {
    if (results.length >= maxPaths) return;
    if (nodeId === targetId) {
      results.push({ edgeIds: [...edgeIds], distance, bottleneck, bottleneckEdgeId });
      return;
    }
    for (const { edge, to } of adjacency.get(nodeId) ?? []) {
      if (visited.has(to)) continue; // 简单路径：禁止成环
      visited.add(to);
      edgeIds.push(edge.id);
      const nextBottleneck = Math.min(bottleneck, edge.capacity);
      const nextBottleneckEdge =
        edge.capacity <= bottleneck ? edge.id : bottleneckEdgeId;
      dfs(to, edgeIds, distance + edge.distance, nextBottleneck, nextBottleneckEdge);
      edgeIds.pop();
      visited.delete(to);
    }
  }

  dfs(sourceId, [], 0, Number.POSITIVE_INFINITY, null);
  results.sort((a, b) => a.distance - b.distance);
  return results;
}

/**
 * 在残留网络上用 BFS 寻找增广路径。
 *
 * @param {Map<string, number[]>} residualAdj 节点 -> 残留弧索引
 * @param {{ from: string, to: string, residual: number, edgeId: string|null }[]} arcs
 * @param {string} sourceId
 * @param {string} targetId
 * @returns {Map<number, number>|null} 到达弧前驱映射（弧索引 -> 前驱弧索引）
 */
function findAugmentingPath(residualAdj, arcs, sourceId, targetId) {
  /** @type {Map<number, number>} 节点 -> 进入该节点的弧索引 */
  const predecessor = new Map();
  const seen = new Set([sourceId]);
  const queue = [sourceId];

  while (queue.length > 0) {
    const nodeId = queue.shift();
    if (nodeId === targetId) return predecessor;
    for (const arcIndex of residualAdj.get(nodeId) ?? []) {
      const arc = arcs[arcIndex];
      if (arc.residual <= 0 || seen.has(arc.to)) continue;
      seen.add(arc.to);
      predecessor.set(arc.to, arcIndex);
      queue.push(arc.to);
    }
  }
  return seen.has(targetId) ? predecessor : null;
}

/**
 * 计算 source -> target 的最大流与最小割（Edmonds-Karp）。
 *
 * 最大流把每条边只建模一次、按残留容量分配流量，因此环路上的边不会被
 * 重复计入容量合计；最小割给出整体容量瓶颈。
 *
 * @param {Station[]} stations
 * @param {Edge[]} edges
 * @param {string} sourceId
 * @param {string} targetId
 * @param {ReadonlySet<string>} closedIds
 * @param {ReadonlySet<string>} excludedConstraintIds
 * @returns {{
 *   reachable: boolean,
 *   maxFlow: number,
 *   cutEdgeIds: string[],
 *   cutCapacity: number,
 *   flowByEdge: Record<string, number>,
 * }}
 */
export function maxFlowMinCut(
  stations,
  edges,
  sourceId,
  targetId,
  closedIds,
  excludedConstraintIds,
) {
  const empty = {
    reachable: false,
    maxFlow: 0,
    cutEdgeIds: [],
    cutCapacity: 0,
    flowByEdge: {},
  };
  if (!sourceId || !targetId || sourceId === targetId) return empty;
  const known = new Set(stations.map((station) => station.id));
  if (!known.has(sourceId) || !known.has(targetId)) return empty;

  /** @type {{ from: string, to: string, residual: number, edgeId: string|null }[]} */
  const arcs = [];
  /** @type {Map<string, number[]>} */
  const residualAdj = new Map();
  const addArc = (from, to, residual, edgeId) => {
    const index = arcs.length;
    arcs.push({ from, to, residual, edgeId });
    if (!residualAdj.has(from)) residualAdj.set(from, []);
    residualAdj.get(from).push(index);
  };

  for (const edge of edges) {
    if (!isEdgeAvailable(edge, closedIds, excludedConstraintIds)) continue;
    // 正向弧记录边 id，反向回退弧为算法内部弧（edgeId=null）。
    addArc(edge.from, edge.to, edge.capacity, edge.id);
    addArc(edge.to, edge.from, 0, null);
  }

  let maxFlow = 0;
  let predecessor = findAugmentingPath(residualAdj, arcs, sourceId, targetId);
  if (predecessor === null) return empty;

  while (predecessor !== null) {
    let bottleneck = Number.POSITIVE_INFINITY;
    let nodeId = targetId;
    while (nodeId !== sourceId) {
      const arcIndex = predecessor.get(nodeId);
      bottleneck = Math.min(bottleneck, arcs[arcIndex].residual);
      nodeId = arcs[arcIndex].from;
    }
    nodeId = targetId;
    while (nodeId !== sourceId) {
      const arcIndex = predecessor.get(nodeId);
      const arc = arcs[arcIndex];
      arc.residual -= bottleneck;
      arcs[arcIndex ^ 1].residual += bottleneck;
      nodeId = arc.from;
    }
    maxFlow += bottleneck;
    predecessor = findAugmentingPath(residualAdj, arcs, sourceId, targetId);
  }

  // 最终残留网络中从源点可达的节点集合 S，跨 S -> V\\S 的原始边即最小割。
  const reachableSet = new Set([sourceId]);
  const queue = [sourceId];
  while (queue.length > 0) {
    const nodeId = queue.shift();
    for (const arcIndex of residualAdj.get(nodeId) ?? []) {
      const arc = arcs[arcIndex];
      if (arc.residual > 0 && !reachableSet.has(arc.to)) {
        reachableSet.add(arc.to);
        queue.push(arc.to);
      }
    }
  }

  const cutEdgeIds = [];
  let cutCapacity = 0;
  for (const edge of edges) {
    if (!isEdgeAvailable(edge, closedIds, excludedConstraintIds)) continue;
    if (reachableSet.has(edge.from) && !reachableSet.has(edge.to)) {
      cutEdgeIds.push(edge.id);
      cutCapacity += edge.capacity;
    }
  }

  /** @type {Record<string, number>} */
  const flowByEdge = {};
  for (let index = 0; index < arcs.length; index += 2) {
    const arc = arcs[index];
    if (arc.edgeId !== null) {
      flowByEdge[arc.edgeId] = edges.find((edge) => edge.id === arc.edgeId).capacity - arc.residual;
    }
  }

  return { reachable: true, maxFlow, cutEdgeIds, cutCapacity, flowByEdge };
}

/**
 * 统计一组边的容量合计（按边 id 去重，环路上的同一条边只算一次）。
 *
 * @param {Edge[]} edges
 * @param {Iterable<string>} edgeIds
 * @returns {number}
 */
export function sumCapacity(edges, edgeIds) {
  const unique = new Set(edgeIds);
  let total = 0;
  for (const edge of edges) {
    if (unique.has(edge.id)) total += edge.capacity;
  }
  return total;
}
