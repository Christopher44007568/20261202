// 溯源路径枚举与节点状态推导。

import {
  MAX_PATHS,
  NODE_STATUS,
  activeMaterialVersion,
  getMaterial,
  getMaterialVersion,
  getNode,
  getBasis,
} from './engine.js';

// 收集登记依据版本已失效的非材料节点 id。
export function computeStaleNodes(doc) {
  const stale = new Set();
  for (const node of doc.nodes) {
    if (node.type === 'material') continue;
    const refs = getBasis(doc, node.id);
    const outdated = refs.some((ref) => {
      const material = getMaterial(doc, ref.materialId);
      if (!material) return true;
      return material.activeVersionId !== ref.versionId;
    });
    if (outdated) stale.add(node.id);
  }
  return stale;
}

export function detectCycles(doc) {
  const cycles = [];
  const state = new Map(); // 0=未访问 1=访问中 2=完成
  const stack = [];

  const visit = (nodeId) => {
    state.set(nodeId, 1);
    stack.push(nodeId);
    for (const edge of doc.edges.filter((item) => item.source === nodeId)) {
      const next = edge.target;
      if (state.get(next) === 1) {
        const start = stack.indexOf(next);
        cycles.push([...stack.slice(start), next]);
      } else if (!state.get(next)) {
        visit(next);
      }
    }
    stack.pop();
    state.set(nodeId, 2);
  };

  for (const node of doc.nodes) {
    if (!state.get(node.id)) visit(node.id);
  }
  return cycles;
}

function enumeratePathsFrom(doc, rootId, staleNodes, limit) {
  const results = [];
  const adjacency = new Map();
  for (const edge of doc.edges) {
    if (!adjacency.has(edge.source)) adjacency.set(edge.source, []);
    adjacency.get(edge.source).push(edge);
  }

  const walk = (nodeId, nodeIds, edgeIds, refuteCount, visited) => {
    if (results.length >= limit) return;
    const outs = adjacency.get(nodeId) || [];
    if (outs.length === 0 && nodeIds.length > 1) {
      results.push(buildPath(doc, nodeIds, edgeIds, refuteCount, staleNodes));
      return;
    }
    for (const edge of outs) {
      if (visited.has(edge.target)) continue;
      visited.add(edge.target);
      nodeIds.push(edge.target);
      edgeIds.push(edge.id);
      walk(
        edge.target,
        nodeIds,
        edgeIds,
        refuteCount + (edge.relation === 'refutes' ? 1 : 0),
        visited,
      );
      edgeIds.pop();
      nodeIds.pop();
      visited.delete(edge.target);
      if (results.length >= limit) return;
    }
  };

  walk(rootId, [rootId], [], 0, new Set([rootId]));
  return results;
}

function buildPath(doc, nodeIds, edgeIds, refuteCount, staleNodes) {
  const edges = edgeIds.map((id) => doc.edges.find((edge) => edge.id === id));
  const rootMaterial = getMaterial(doc, nodeIds[0]);
  const version = rootMaterial && activeMaterialVersion(rootMaterial);
  return {
    nodeIds: [...nodeIds],
    edges: edges.map((edge) => edge.id),
    relation: refuteCount % 2 === 0 ? 'supports' : 'refutes',
    refuteCount,
    stale: nodeIds.some((id) => staleNodes.has(id)),
    root: {
      materialId: rootMaterial ? rootMaterial.id : null,
      versionId: version ? version.id : null,
      versionIndex: version ? version.index : null,
    },
  };
}

// 计算全部非材料节点的来源路径与状态。
export function analyze(doc) {
  const staleNodes = computeStaleNodes(doc);
  const cycles = detectCycles(doc);
  const pathsByNode = new Map();
  let truncated = false;

  for (const material of doc.nodes.filter((node) => node.type === 'material')) {
    const remaining = MAX_PATHS - countEnumerated(pathsByNode);
    if (remaining <= 0) {
      truncated = true;
      break;
    }
    const paths = enumeratePathsFrom(doc, material.id, staleNodes, remaining);
    for (const path of paths) {
      for (const nodeId of path.nodeIds.slice(1)) {
        if (!pathsByNode.has(nodeId)) pathsByNode.set(nodeId, []);
        pathsByNode.get(nodeId).push(path);
      }
    }
    if (countEnumerated(pathsByNode) >= MAX_PATHS) {
      truncated = true;
    }
  }

  const statuses = {};
  for (const node of doc.nodes) {
    if (node.type === 'material') {
      const version = activeMaterialVersion(node);
      statuses[node.id] = {
        status: version ? NODE_STATUS.SUPPORTED : NODE_STATUS.UNCONNECTED,
        currentPaths: [],
        stalePaths: [],
        staleBasis: false,
      };
      continue;
    }
    const allPaths = pathsByNode.get(node.id) || [];
    const currentPaths = allPaths.filter((path) => !path.stale);
    const stalePaths = allPaths.filter((path) => path.stale);
    statuses[node.id] = {
      status: deriveStatus(currentPaths, stalePaths, node, doc),
      currentPaths,
      stalePaths,
      staleBasis: staleNodes.has(node.id),
    };
  }

  return { statuses, staleNodes: [...staleNodes], cycles, truncated, maxPaths: MAX_PATHS };
}

function countEnumerated(pathsByNode) {
  let total = 0;
  for (const paths of pathsByNode.values()) total += paths.length;
  return total;
}

function deriveStatus(currentPaths, stalePaths, node, doc) {
  if (currentPaths.length === 0) {
    if (stalePaths.length > 0 || getBasis(doc, node.id).length > 0) {
      return NODE_STATUS.STALE;
    }
    return NODE_STATUS.UNCONNECTED;
  }
  const hasSupport = currentPaths.some((path) => path.relation === 'supports');
  const hasRefute = currentPaths.some((path) => path.relation === 'refutes');
  if (hasSupport && hasRefute) return NODE_STATUS.CONTESTED;
  return hasRefute ? NODE_STATUS.REFUTED : NODE_STATUS.SUPPORTED;
}

// 切换材料版本后，列出需要复核的节点（登记依据版本与当前激活版本不一致的节点）。
export function findAffectedNodes(doc, materialId) {
  const affected = [];
  const material = getMaterial(doc, materialId);
  if (!material) return affected;
  for (const node of doc.nodes) {
    if (node.type === 'material') continue;
    const refs = getBasis(doc, node.id);
    if (refs.some((ref) => ref.materialId === materialId && ref.versionId !== material.activeVersionId)) {
      const ref = refs.find((item) => item.materialId === materialId);
      const version = material && getMaterialVersion(material, ref.versionId);
      affected.push({
        nodeId: node.id,
        title: node.title,
        type: node.type,
        fromVersionIndex: version ? version.index : null,
        toVersionIndex: material && activeMaterialVersion(material)
          ? activeMaterialVersion(material).index
          : null,
      });
    }
  }
  return affected;
}
