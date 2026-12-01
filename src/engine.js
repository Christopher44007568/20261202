// 版本迁移状态图 —— 纯函数分析引擎（无 DOM、无依赖，可直接被 Node 测试）。
//
// 领域模型：
//   version { id, label, seq, note? }        节点：数据版本
//   script  { id, name, from, to, kind }     有向边：升级(upgrade)或回滚(rollback)脚本
//   mainLine: string[]                       预期发布主线的版本 id 顺序

export const KIND_LABEL = { upgrade: '升级脚本', rollback: '回滚脚本' };

export function rankOf(version, index = 0) {
  const n = Number(version?.seq);
  return Number.isFinite(n) ? n : 1000 + index;
}

export function versionOrder(versions) {
  return versions
    .map((version, index) => ({ id: version.id, rank: rankOf(version, index), index }))
    .sort((a, b) => a.rank - b.rank || a.index - b.index);
}

// 按版本顺序方向筛选边：升级方向要求边从低版本指向高版本，回滚反之。
export function edgesForDirection(scripts, versions, direction) {
  if (direction === 'any') return scripts.slice();
  const rank = new Map(versions.map((version, index) => [version.id, rankOf(version, index)]));
  return scripts.filter((edge) => {
    const fromRank = rank.get(edge.from);
    const toRank = rank.get(edge.to);
    if (fromRank === undefined || toRank === undefined) return false;
    return direction === 'upgrade' ? toRank > fromRank : toRank < fromRank;
  });
}

export function buildAdjacency(scripts) {
  const adjacency = new Map();
  for (const edge of scripts) {
    if (!adjacency.has(edge.from)) adjacency.set(edge.from, []);
    adjacency.get(edge.from).push(edge);
  }
  return adjacency;
}

export function pathKey(edgeIds) {
  return edgeIds.length ? edgeIds.join('>') : '__self__';
}

// 枚举 start -> target 的所有简单有向路径（DFS，按 scripts 数组顺序确定）。
export function findPaths(scripts, startId, targetId, options = {}) {
  const { maxPaths = 24, maxDepth = 80 } = options;
  if (!startId || !targetId) return { paths: [], truncated: false };
  if (startId === targetId) {
    return {
      paths: [
      { key: '__self__', nodeIds: [startId], edgeIds: [], edges: [], length: 0, upgradeCount: 0, rollbackCount: 0 }
      ],
      truncated: false
    };
  }
  const adjacency = buildAdjacency(scripts);
  const paths = [];
  let truncated = false;
  const nodePath = [startId];
  const edgePath = [];
  const visited = new Set([startId]);

  const dfs = (current) => {
    if (paths.length >= maxPaths) {
      truncated = true;
      return;
    }
    if (edgePath.length >= maxDepth) return;
    const outgoing = adjacency.get(current) || [];
    for (const edge of outgoing) {
      if (visited.has(edge.to)) continue;
      visited.add(edge.to);
      nodePath.push(edge.to);
      edgePath.push(edge);
      if (edge.to === targetId) {
        paths.push(toPathRecord(nodePath, edgePath));
        if (paths.length >= maxPaths) truncated = true;
      } else {
        dfs(edge.to);
      }
      edgePath.pop();
      nodePath.pop();
      visited.delete(edge.to);
      if (truncated) return;
    }
  };
  dfs(startId);
  paths.sort((a, b) => a.length - b.length || (a.key < b.key ? -1 : a.key > b.key ? 1 : 0));
  return { paths, truncated };
}

function toPathRecord(nodeIds, edges) {
  const edgeIds = edges.map((edge) => edge.id);
  return {
    key: pathKey(edgeIds),
    nodeIds: nodeIds.slice(),
    edgeIds,
    edges: edges.slice(),
    length: edges.length,
    upgradeCount: edges.filter((edge) => edge.kind === 'upgrade').length,
    rollbackCount: edges.filter((edge) => edge.kind === 'rollback').length
  };
}

export function reachableSet(scripts, startId) {
  const adjacency = buildAdjacency(scripts);
  const seen = new Set([startId]);
  const queue = [startId];
  while (queue.length) {
    const current = queue.shift();
    for (const edge of adjacency.get(current) || []) {
      if (!seen.has(edge.to)) {
        seen.add(edge.to);
        queue.push(edge.to);
      }
    }
  }
  return seen;
}

// 规划方向：优先用主线位置，否则用版本顺序值（seq）。
export function planDirection(versions, mainLine, startId, targetId) {
  const main = Array.isArray(mainLine) ? mainLine : [];
  if (main.includes(startId) && main.includes(targetId)) {
    return main.indexOf(startId) <= main.indexOf(targetId) ? 'upgrade' : 'rollback';
  }
  const order = versionOrder(versions);
  const si = order.findIndex((item) => item.id === startId);
  const ti = order.findIndex((item) => item.id === targetId);
  if (si === -1 || ti === -1 || si === ti) return 'any';
  return si < ti ? 'upgrade' : 'rollback';
}

// 构造从 start 到 target 的“预期行进链”（按发布顺序，随方向反转）。
export function travelChain(versions, mainLine, startId, targetId) {
  const main = Array.isArray(mainLine) ? mainLine.filter((id) => versions.some((v) => v.id === id)) : [];
  let ordered;
  if (main.includes(startId) && main.includes(targetId)) {
    ordered = main.slice();
  } else {
    ordered = versionOrder(versions).map((item) => item.id);
  }
  const si = ordered.indexOf(startId);
  const ti = ordered.indexOf(targetId);
  if (si === -1 || ti === -1) return [startId, targetId];
  if (si <= ti) return ordered.slice(si, ti + 1);
  return ordered.slice(ti, si + 1).reverse();
}

function labelOf(versions, id) {
  return versions.find((version) => version.id === id)?.label || id;
}

// 不可达诊断：沿预期链逐段核对脚本，返回第一个精确断点与全部缺失段。
export function diagnoseBreak(versions, scripts, mainLine, startId, targetId) {
  const versionIds = new Set(versions.map((version) => version.id));
  if (!versionIds.has(startId) || !versionIds.has(targetId)) {
    return { reachable: false, invalidPair: true, direction: 'any', chain: [], missing: [], breakpoint: null };
  }
  const direction = planDirection(versions, mainLine, startId, targetId);
  const directional = direction === 'any' ? scripts.slice() : edgesForDirection(scripts, versions, direction);
  const result = findPaths(directional, startId, targetId, { maxPaths: 8 });
  if (result.paths.length > 0) {
    return { reachable: true, direction, chain: travelChain(versions, mainLine, startId, targetId), missing: [], breakpoint: null, paths: result.paths };
  }

  const chain = travelChain(versions, mainLine, startId, targetId);
  const expectedKind = direction === 'rollback' ? 'rollback' : 'upgrade';
  const missing = [];
  for (let index = 0; index < chain.length - 1; index += 1) {
    const from = chain[index];
    const to = chain[index + 1];
    const forward = scripts.filter((edge) => edge.from === from && edge.to === to);
    if (forward.length === 0) {
      const reverseEdges = scripts.filter((edge) => edge.from === to && edge.to === from);
      missing.push({
        from,
        to,
        index,
        expectedKind,
        fromLabel: labelOf(versions, from),
        toLabel: labelOf(versions, to),
        reverseEdges: reverseEdges.map((edge) => ({ id: edge.id, name: edge.name, kind: edge.kind }))
      });
    }
  }
  const breakpoint = missing[0] || null;
  return {
    reachable: false,
    invalidPair: false,
    direction,
    chain,
    missing,
    breakpoint,
    reachableIds: [...reachableSet(scripts, startId)]
  };
}

// 缺失脚本分析：主线上相邻版本之间缺少升级脚本的段落，以及完全孤立的版本。
export function missingScripts(versions, scripts, mainLine) {
  const main = (Array.isArray(mainLine) ? mainLine : []).filter((id) => versions.some((v) => v.id === id));
  const links = [];
  for (let index = 0; index < main.length - 1; index += 1) {
    const from = main[index];
    const to = main[index + 1];
    const exists = scripts.some((edge) => edge.from === from && edge.to === to);
    if (!exists) {
      links.push({
        id: `missing-${from}-${to}`,
        from,
        to,
        index,
        expectedKind: 'upgrade',
        fromLabel: labelOf(versions, from),
        toLabel: labelOf(versions, to),
        reverseEdges: scripts.filter((edge) => edge.from === to && edge.to === from).map((edge) => edge.id)
      });
    }
  }
  const incident = new Set();
  for (const edge of scripts) {
    incident.add(edge.from);
    incident.add(edge.to);
  }
  const orphans = versions
    .filter((version) => !incident.has(version.id))
    .map((version) => ({ id: version.id, label: version.label, note: version.note || '' }));
  return { links, orphans };
}

// 版本分叉 / 汇合：同一版本存在 >=2 条同向出站（入站）脚本通向不同版本。
export function findForks(versions, scripts) {
  const upgradeEdges = edgesForDirection(scripts, versions, 'upgrade');
  const forks = [];
  const outgoing = new Map();
  for (const edge of upgradeEdges) {
    if (!outgoing.has(edge.from)) outgoing.set(edge.from, []);
    outgoing.get(edge.from).push(edge);
  }
  for (const [nodeId, edges] of outgoing) {
    const targets = new Set(edges.map((edge) => edge.to));
    if (targets.size >= 2) {
      forks.push({
        nodeId,
        nodeLabel: labelOf(versions, nodeId),
        branches: edges
          .map((edge) => ({ edgeId: edge.id, name: edge.name, toId: edge.to, toLabel: labelOf(versions, edge.to), kind: edge.kind }))
          .sort((a, b) => rankOf(versions.find((v) => v.id === a.toId)) - rankOf(versions.find((v) => v.id === b.toId)))
      });
    }
  }
  const merges = [];
  const incoming = new Map();
  for (const edge of upgradeEdges) {
    if (!incoming.has(edge.to)) incoming.set(edge.to, []);
    incoming.get(edge.to).push(edge);
  }
  for (const [nodeId, edges] of incoming) {
    const sources = new Set(edges.map((edge) => edge.from));
    if (sources.size >= 2) {
      merges.push({
        nodeId,
        nodeLabel: labelOf(versions, nodeId),
        inputs: edges.map((edge) => ({ edgeId: edge.id, name: edge.name, fromId: edge.from, fromLabel: labelOf(versions, edge.from) }))
      });
    }
  }
  return { forks: forks.sort((a, b) => a.nodeLabel.localeCompare(b.nodeLabel)), merges };
}

// 重复路径：同一对起止版本之间存在 >=2 条同向简单路径（分叉菱形等）。
export function findDuplicateGroups(versions, scripts, options = {}) {
  const { maxPathsPerPair = 8, maxGroups = 24 } = options;
  const groups = [];
  const order = versionOrder(versions).map((item) => item.id);
  for (const direction of ['upgrade', 'rollback']) {
    const directional = edgesForDirection(scripts, versions, direction);
    const pairs = [];
    for (let i = 0; i < order.length; i += 1) {
      for (let j = i + 1; j < order.length; j += 1) {
        pairs.push(direction === 'upgrade' ? [order[i], order[j]] : [order[j], order[i]]);
      }
    }
    for (const [startId, targetId] of pairs) {
      const found = findPaths(directional, startId, targetId, { maxPaths: maxPathsPerPair });
      if (found.paths.length >= 2) {
        groups.push({
          id: `${direction}:${startId}->${targetId}`,
          direction,
          startId,
          targetId,
          startLabel: labelOf(versions, startId),
          targetLabel: labelOf(versions, targetId),
          pathCount: found.paths.length,
          truncated: found.truncated,
          paths: found.paths.map((path) => ({
            key: path.key,
            edgeIds: path.edgeIds,
            length: path.length,
            names: path.edges.map((edge) => edge.name),
            nodeLabels: path.nodeIds.map((id) => labelOf(versions, id))
          }))
        });
      }
      if (groups.length >= maxGroups) return groups;
    }
  }
  return groups.sort((a, b) => b.pathCount - a.pathCount || a.startLabel.localeCompare(b.startLabel));
}

// 统计一条边被全图多少条规划路径依赖（删除前调用，用于失效提示）。
export function analyzeEdgeUsage(versions, scripts, edgeId) {
  const order = versionOrder(versions).map((item) => item.id);
  let pathCount = 0;
  const pairs = [];
  for (const direction of ['upgrade', 'rollback']) {
    const directional = edgesForDirection(scripts, versions, direction);
    const pairList = [];
    for (let i = 0; i < order.length; i += 1) {
      for (let j = i + 1; j < order.length; j += 1) {
        pairList.push(direction === 'upgrade' ? [order[i], order[j]] : [order[j], order[i]]);
      }
    }
    for (const [startId, targetId] of pairList) {
      const found = findPaths(directional, startId, targetId, { maxPaths: 64 });
      const using = found.paths.filter((path) => path.edgeIds.includes(edgeId));
      if (using.length) {
        pathCount += using.length;
        pairs.push({ direction, startId, targetId, count: using.length });
      }
    }
  }
  return { edgeId, pathCount, pairs };
}

// 确定性布局：主线版本按 mainLine 顺序分列；分支版本插入相邻主线列；
// 其余节点回退到升级边最长路径分层，保证分叉菱形与断点缺口横向可读。
export function layoutGraph(versions, scripts, options = {}) {
  const { nodeW = 140, nodeH = 62, colGap = 56, rowGap = 26, marginX = 56, marginY = 56, mainLine = null } = options;
  const positions = {};
  const colOf = new Map();
  const main = Array.isArray(mainLine) ? mainLine.filter((id) => versions.some((v) => v.id === id)) : [];
  main.forEach((id, index) => colOf.set(id, index));
  const maxMainCol = main.length - 1;

  const upgradeEdges = edgesForDirection(scripts, versions, 'upgrade');
  const neighbors = new Map(versions.map((v) => [v.id, []]));
  for (const edge of upgradeEdges) {
    neighbors.get(edge.from)?.push({ other: edge.to, dir: 'out' });
    neighbors.get(edge.to)?.push({ other: edge.from, dir: 'in' });
  }

  // 非主线节点：用相邻主线节点的列均值定位（热修复分支会落在分叉/汇合之间的列）。
  const fallbackNodes = [];
  for (const version of versions) {
    if (colOf.has(version.id)) continue;
    const mainCols = (neighbors.get(version.id) || [])
      .map((link) => colOf.get(link.other))
      .filter((col) => col !== undefined);
    if (mainCols.length) {
      colOf.set(version.id, Math.round(mainCols.reduce((a, b) => a + b, 0) / mainCols.length));
    } else {
      fallbackNodes.push(version.id);
    }
  }

  // 完全无主线邻接的节点（孤立版本等）：按升级最长路径放到主线之后的新列带。
  if (fallbackNodes.length) {
    const incoming = new Map(fallbackNodes.map((id) => [id, []]));
    for (const edge of upgradeEdges) {
      if (incoming.has(edge.to) && fallbackNodes.includes(edge.from)) incoming.get(edge.to).push(edge.from);
    }
    const memo = new Map();
    const rankOfNode = (id) => {
      if (memo.has(id)) return memo.get(id);
      const preds = incoming.get(id) || [];
      const rank = preds.length ? 1 + Math.max(...preds.map((p) => rankOfNode(p))) : 0;
      memo.set(id, rank);
      return rank;
    };
    for (const id of fallbackNodes) colOf.set(id, maxMainCol + 2 + rankOfNode(id));
  }

  const columns = new Map();
  for (const version of versions) {
    const col = colOf.get(version.id) ?? 0;
    if (!columns.has(col)) columns.set(col, []);
    columns.get(col).push(version.id);
  }
  let maxWidth = 0;
  let maxHeight = 0;
  for (const [col, ids] of columns) {
    ids.sort((a, b) => rankOf(versions.find((v) => v.id === a)) - rankOf(versions.find((v) => v.id === b)) || a.localeCompare(b));
    ids.forEach((id, row) => {
      const x = marginX + col * (nodeW + colGap);
      const y = marginY + row * (nodeH + rowGap);
      positions[id] = { x, y, col, row };
      maxWidth = Math.max(maxWidth, x + nodeW);
      maxHeight = Math.max(maxHeight, y + nodeH);
    });
  }
  return { positions, width: maxWidth + marginX, height: maxHeight + marginY, nodeW, nodeH };
}

function connectedComponents(versionIds, scripts) {
  const adjacency = new Map(versionIds.map((id) => [id, new Set()]));
  for (const edge of scripts) {
    if (adjacency.has(edge.from) && adjacency.has(edge.to)) {
      adjacency.get(edge.from).add(edge.to);
      adjacency.get(edge.to).add(edge.from);
    }
  }
  const seen = new Set();
  const components = [];
  for (const id of versionIds) {
    if (seen.has(id)) continue;
    const component = [];
    const queue = [id];
    seen.add(id);
    while (queue.length) {
      const current = queue.shift();
      component.push(current);
      for (const next of adjacency.get(current) || []) {
        if (!seen.has(next)) {
          seen.add(next);
          queue.push(next);
        }
      }
    }
    components.push(component);
  }
  return components;
}

// 从节点矩形中心朝 (towardX, towardY) 方向求与边框的交点，用于连线端点。
export function rectBorderPoint(pos, nodeW, nodeH, towardX, towardY) {
  const cx = pos.x + nodeW / 2;
  const cy = pos.y + nodeH / 2;
  const dx = towardX - cx;
  const dy = towardY - cy;
  if (dx === 0 && dy === 0) return { x: cx, y: cy };
  const scaleX = dx === 0 ? Infinity : (nodeW / 2) / Math.abs(dx);
  const scaleY = dy === 0 ? Infinity : (nodeH / 2) / Math.abs(dy);
  const scale = Math.min(scaleX, scaleY);
  return { x: cx + dx * scale, y: cy + dy * scale };
}

// 生成贝塞尔连线；回滚边向屏幕下方弓起，避免与同对版本之间的升级边重合。
export function edgeCurve(fromPoint, toPoint, direction = 'upgrade') {
  const chordX = toPoint.x - fromPoint.x;
  const chordY = toPoint.y - fromPoint.y;
  const chordLength = Math.hypot(chordX, chordY) || 1;
  const handle = Math.max(36, Math.abs(chordX) * 0.45);
  const ux = chordX / chordLength;
  const uy = chordY / chordLength;
  let c1x = fromPoint.x + ux * handle;
  let c1y = fromPoint.y + uy * handle * 0.7;
  let c2x = toPoint.x - ux * handle;
  let c2y = toPoint.y - uy * handle * 0.7;

  if (direction === 'rollback') {
    // 弦的垂直方向，统一选择朝向屏幕下方（py > 0）的一侧。
    let perpX = -uy;
    let perpY = ux;
    if (perpY < 0) {
      perpX = -perpX;
      perpY = -perpY;
    }
    const bow = 46;
    c1x += perpX * bow;
    c1y += perpY * bow;
    c2x += perpX * bow;
    c2y += perpY * bow;
  }

  const d = `M ${fromPoint.x.toFixed(1)} ${fromPoint.y.toFixed(1)} C ${c1x.toFixed(1)} ${c1y.toFixed(1)}, ${c2x.toFixed(1)} ${c2y.toFixed(1)}, ${toPoint.x.toFixed(1)} ${toPoint.y.toFixed(1)}`;
  // 三次贝塞尔 t=0.5 的中点。
  const midX = 0.125 * fromPoint.x + 0.375 * c1x + 0.375 * c2x + 0.125 * toPoint.x;
  const midY = 0.125 * fromPoint.y + 0.375 * c1y + 0.375 * c2y + 0.125 * toPoint.y;
  return { d, midX, midY };
}

export function edgePath(fromPoint, toPoint, direction = 'upgrade') {
  return edgeCurve(fromPoint, toPoint, direction).d;
}
