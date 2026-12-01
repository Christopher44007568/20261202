// 故障树核心逻辑：纯函数模块，不依赖 DOM / Vue，可直接在 Node 中测试。
// 数据模型：
//   tree = { rootId: string, nodes: { [id]: FNode } }
//   FNode = {
//     id: string,
//     type: 'and' | 'or' | 'basic' | 'intermediate',
//     label: string,
//     children: string[]   // 仅 and/or 门允许有子节点
//   }

export const GATE_TYPES = ['and', 'or'];
export const EVENT_TYPES = ['basic', 'intermediate'];
export const ALL_TYPES = ['and', 'or', 'basic', 'intermediate'];

export const TYPE_LABELS = {
  and: '与门',
  or: '或门',
  basic: '基础事件',
  intermediate: '中间事件',
};

let idCounter = 0;

export function createId(prefix = 'n') {
  idCounter += 1;
  return `${prefix}_${Date.now().toString(36)}_${idCounter}`;
}

export function isGate(type) {
  return GATE_TYPES.includes(type);
}

export function createNode(type = 'and', label = '', children = []) {
  if (!ALL_TYPES.includes(type)) {
    throw new Error(`未知节点类型: ${type}`);
  }
  return {
    id: createId(type),
    type,
    label: label || TYPE_LABELS[type],
    children: isGate(type) ? [...children] : [],
  };
}

export function createDefaultTree() {
  const top = createNode('and', '顶事件（与门）');
  const left = createNode('or', '中间事件 A（或门）');
  const right = createNode('intermediate', '中间事件 B');
  const basic1 = createNode('basic', '基础事件 B1');
  const basic2 = createNode('basic', '基础事件 B2');
  const basic3 = createNode('basic', '基础事件 A1');
  top.children = [left.id, right.id];
  left.children = [basic1.id, basic3.id];
  right.children = [basic2.id];
  const nodes = {};
  [top, left, right, basic1, basic2, basic3].forEach((node) => {
    nodes[node.id] = node;
  });
  return { rootId: top.id, nodes };
}

export function getNode(tree, id) {
  return tree.nodes[id] || null;
}

export function childrenOf(tree, id) {
  const node = tree.nodes[id];
  if (!node) return [];
  return node.children
    .map((childId) => tree.nodes[childId])
    .filter(Boolean);
}

// 深度优先遍历，回调返回 false 可跳过该节点的子树。
export function walk(tree, id, visit, seen = new Set()) {
  const node = tree.nodes[id];
  if (!node || seen.has(id)) return;
  seen.add(id);
  const descend = visit(node);
  if (descend === false) return;
  for (const childId of node.children) {
    walk(tree, childId, visit, seen);
  }
}

export function collectSubtreeIds(tree, id) {
  const ids = [];
  walk(tree, id, (node) => {
    ids.push(node.id);
  });
  return ids;
}

// 返回从 rootId 到每个可达节点的父映射（用于环检测与孤立节点检查）。
export function parentMap(tree) {
  const parents = {};
  Object.values(tree.nodes).forEach((node) => {
    node.children.forEach((childId) => {
      if (!parents[childId]) parents[childId] = [];
      parents[childId].push(node.id);
    });
  });
  return parents;
}

// ---------- 结构变更（均为不可变风格，返回新 tree，便于 Vue 响应式与撤销） ----------

function cloneTree(tree) {
  const nodes = {};
  Object.values(tree.nodes).forEach((node) => {
    nodes[node.id] = { ...node, children: [...node.children] };
  });
  return { rootId: tree.rootId, nodes };
}

export function addChild(tree, parentId, childType, childLabel = '') {
  const next = cloneTree(tree);
  const parent = next.nodes[parentId];
  if (!parent) throw new Error(`父节点不存在: ${parentId}`);
  if (parent.type === 'basic') {
    throw new Error('基础事件不能添加子节点');
  }
  const child = createNode(childType, childLabel);
  next.nodes[child.id] = child;
  parent.children.push(child.id);
  return { tree: next, nodeId: child.id };
}

// 门切换为事件类型时清空 children；事件切换为门时保留（重新挂上的子节点仍在）。
export function changeNodeType(tree, nodeId, newType) {
  if (!ALL_TYPES.includes(newType)) {
    throw new Error(`未知节点类型: ${newType}`);
  }
  const next = cloneTree(tree);
  const node = next.nodes[nodeId];
  if (!node) throw new Error(`节点不存在: ${nodeId}`);
  if (node.type === newType) return next;
  node.type = newType;
  if (newType === 'basic') {
    node.children = [];
  }
  return next;
}

export function renameNode(tree, nodeId, label) {
  const next = cloneTree(tree);
  const node = next.nodes[nodeId];
  if (!node) throw new Error(`节点不存在: ${nodeId}`);
  node.label = label;
  return next;
}

// 删除节点及其整棵子树，并清理其他节点对它的引用。
export function removeSubtree(tree, nodeId) {
  if (tree.rootId === nodeId) {
    throw new Error('不能删除根节点');
  }
  const next = cloneTree(tree);
  const doomed = new Set(collectSubtreeIds(next, nodeId));
  doomed.forEach((id) => {
    delete next.nodes[id];
  });
  Object.values(next.nodes).forEach((node) => {
    node.children = node.children.filter((id) => !doomed.has(id));
  });
  return next;
}

// ---------- 校验 ----------

// 空门：and/or 门没有任何输入子节点。
export function findEmptyGates(tree) {
  return Object.values(tree.nodes)
    .filter((node) => isGate(node.type) && node.children.length === 0)
    .map((node) => node.id);
}

// 未展开事件：中间事件没有任何输入（未继续分解为子树）。
export function findUnexpandedEvents(tree) {
  return Object.values(tree.nodes)
    .filter((node) => node.type === 'intermediate')
    .map((node) => node.id);
}

export function findOrphans(tree) {
  const reachable = new Set();
  walk(tree, tree.rootId, (node) => {
    reachable.add(node.id);
  });
  return Object.keys(tree.nodes).filter((id) => !reachable.has(id));
}

export function findCycles(tree) {
  const cycles = [];
  const state = {}; // 0=未访问 1=访问中 2=完成
  const stack = [];
  const dfs = (id) => {
    state[id] = 1;
    stack.push(id);
    for (const childId of tree.nodes[id]?.children || []) {
      if (!tree.nodes[childId]) continue;
      if (state[childId] === 1) {
        const start = stack.indexOf(childId);
        cycles.push([...stack.slice(start), childId]);
      } else if (!state[childId]) {
        dfs(childId);
      }
    }
    stack.pop();
    state[id] = 2;
  };
  if (tree.nodes[tree.rootId]) dfs(tree.rootId);
  return cycles;
}

export function validateTree(tree) {
  const problems = [];
  if (!tree || typeof tree !== 'object' || !tree.nodes) {
    return [{ level: 'error', code: 'bad_shape', message: '故障树数据结构不合法', nodeId: null }];
  }
  if (!tree.nodes[tree.rootId]) {
    problems.push({ level: 'error', code: 'missing_root', message: '根节点不存在', nodeId: null });
  }
  findCycles(tree).forEach((cycle) => {
    problems.push({
      level: 'error',
      code: 'cycle',
      nodeId: cycle[0],
      message: `检测到环路: ${cycle.map((id) => labelOf(tree, id)).join(' → ')}`,
    });
  });
  findOrphans(tree).forEach((id) => {
    problems.push({ level: 'warning', code: 'orphan', nodeId: id, message: `节点“${labelOf(tree, id)}”不在根树中` });
  });
  findEmptyGates(tree).forEach((id) => {
    problems.push({ level: 'error', code: 'empty_gate', nodeId: id, message: `门“${labelOf(tree, id)}”没有任何输入` });
  });
  findUnexpandedEvents(tree).forEach((id) => {
    problems.push({ level: 'warning', code: 'unexpanded', nodeId: id, message: `中间事件“${labelOf(tree, id)}”未展开` });
  });
  return problems;
}

function labelOf(tree, id) {
  const node = tree.nodes[id];
  return node ? node.label || id : id;
}

// ---------- 根事件 → 基础事件路径 ----------

// 返回所有从根到基础事件的路径，每条路径是节点 id 数组（含根与基础事件）。
// 遇到中间事件/空门时路径无法继续，记入 deadEnds。
export function findRootToBasicPaths(tree) {
  const paths = [];
  const deadEnds = [];
  if (!tree.nodes[tree.rootId]) return { paths, deadEnds };

  const dfs = (id, trail, seen) => {
    const node = tree.nodes[id];
    if (!node || seen.has(id)) return;
    const nextSeen = new Set(seen).add(id);
    const nextTrail = [...trail, id];
    if (node.type === 'basic') {
      paths.push(nextTrail);
      return;
    }
    // 已展开的中间事件作为连接点透传到其子树
    if (node.type === 'intermediate' && node.children.length > 0) {
      node.children.forEach((childId) => dfs(childId, nextTrail, nextSeen));
      return;
    }
    if (node.children.length === 0) {
      deadEnds.push(nextTrail);
      return;
    }
    node.children.forEach((childId) => dfs(childId, nextTrail, nextSeen));
  };
  dfs(tree.rootId, [], new Set());
  return { paths, deadEnds };
}

// ---------- 最小割集（MCS） ----------
// 布尔表达式自底向上展开：
//   基础事件/未展开中间事件 → 单元素割集
//   或门 → 子表达式的并集
//   与门 → 子表达式的笛卡尔积（集合并）
// 最后做吸收化简：若割集 A 是 B 的子集，则删除 B。

function cutSetsOf(tree, id, memo, seen) {
  if (memo.has(id)) return memo.get(id);
  if (seen.has(id)) return [[]]; // 防御性：环路时按空处理，正常数据不会触发
  const node = tree.nodes[id];
  if (!node) return [];
  seen.add(id);

  let result;
  if (node.type === 'basic') {
    result = [[id]];
  } else if (node.type === 'intermediate' && node.children.length === 0) {
    // 未展开的中间事件：视为一个待展开的事件项参与割集计算
    result = [[id]];
  } else if (node.children.length === 0) {
    result = []; // 空门：无有效割集
  } else if (node.type === 'or') {
    result = node.children.flatMap((childId) =>
      cutSetsOf(tree, childId, memo, new Set(seen)));
  } else {
    // 与门，以及已展开的中间事件（按与门语义聚合）：笛卡尔积
    result = [[]];
    for (const childId of node.children) {
      const childSets = cutSetsOf(tree, childId, memo, new Set(seen));
      const merged = [];
      for (const acc of result) {
        for (const cs of childSets) {
          merged.push([...new Set([...acc, ...cs])]);
        }
      }
      result = merged;
    }
  }
  // 割集内部去重并排序，保证后续吸收化简基于规范化表示
  result = result.map((cs) => [...new Set(cs)].sort());
  seen.delete(id);
  memo.set(id, result);
  return result;
}

function setEqual(a, b) {
  if (a.length !== b.length) return false;
  const setB = new Set(b);
  return a.every((x) => setB.has(x));
}

function isSubset(small, big) {
  const setBig = new Set(big);
  return small.every((x) => setBig.has(x));
}

// 吸收化简并去重，割集内部按 id 排序，割集之间按长度/字典序排序。
export function minimizeCutSets(rawCutSets) {
  const unique = [];
  for (const cs of rawCutSets) {
    const sorted = [...new Set(cs)].sort();
    if (!unique.some((other) => setEqual(other, sorted))) {
      unique.push(sorted);
    }
  }
  const minimal = unique.filter(
    (cs) => !unique.some((other) => other !== cs && isSubset(other, cs)),
  );
  minimal.sort((a, b) => a.length - b.length || a.join(',').localeCompare(b.join(',')));
  return minimal;
}

export function computeMinimalCutSets(tree) {
  if (!tree || !tree.nodes[tree.rootId]) return [];
  const memo = new Map();
  const raw = cutSetsOf(tree, tree.rootId, memo, new Set());
  return minimizeCutSets(raw);
}

// ---------- 导入 / 导出 ----------

export const FORMAT_VERSION = 1;

export function serializeTree(tree, extra = {}) {
  const normalized = cloneTree(tree);
  return JSON.stringify(
    {
      format: 'fault-tree-editor',
      version: FORMAT_VERSION,
      exportedAt: new Date().toISOString(),
      rootId: normalized.rootId,
      nodes: normalized.nodes,
      ...extra,
    },
    null,
    2,
  );
}

// 严格校验后返回规范化的 tree；任何结构问题都抛错，保证重新导入后树形关系一致。
export function parseTree(jsonText) {
  let data;
  try {
    data = JSON.parse(jsonText);
  } catch (err) {
    throw new Error(`文件不是合法 JSON: ${err.message}`);
  }
  if (!data || typeof data !== 'object') {
    throw new Error('导入内容不是故障树对象');
  }
  if (data.format && data.format !== 'fault-tree-editor') {
    throw new Error(`不支持的文件格式: ${data.format}`);
  }
  if (!data.nodes || typeof data.nodes !== 'object' || Array.isArray(data.nodes)) {
    throw new Error('缺少 nodes 映射');
  }
  const nodes = {};
  for (const [id, raw] of Object.entries(data.nodes)) {
    if (!raw || typeof raw !== 'object') throw new Error(`节点 ${id} 结构不合法`);
    if (!ALL_TYPES.includes(raw.type)) throw new Error(`节点 ${id} 类型非法: ${raw.type}`);
    const children = Array.isArray(raw.children) ? raw.children : [];
    if (raw.type === 'basic' && children.length > 0) {
      throw new Error(`基础事件 ${id} 不允许拥有子节点`);
    }
    if (children.some((childId) => !data.nodes[childId])) {
      throw new Error(`节点 ${id} 引用了不存在的子节点`);
    }
    if (new Set(children).size !== children.length) {
      throw new Error(`节点 ${id} 的子节点存在重复`);
    }
    nodes[id] = {
      id: raw.id || id,
      type: raw.type,
      label: String(raw.label ?? id),
      children: [...children],
    };
  }
  if (!data.rootId || !nodes[data.rootId]) {
    throw new Error('rootId 指向的根节点不存在');
  }
  const tree = { rootId: data.rootId, nodes };
  if (findCycles(tree).length > 0) {
    throw new Error('导入数据包含环路，无法构建故障树');
  }
  const orphans = findOrphans(tree);
  if (orphans.length > 0) {
    // 孤立节点不允许进入，保证“导出再导入”关系完全一致
    throw new Error(`存在 ${orphans.length} 个与根节点不连通的节点`);
  }
  return tree;
}

// ---------- SVG 自动布局（分层 + 子树水平分配） ----------

export const LAYOUT = {
  nodeWidth: 132,
  nodeHeight: 56,
  hGap: 28,
  vGap: 84,
  marginX: 40,
  marginY: 32,
};

// 返回 { positions: Map<id,{x,y,width,height,depth}>, width, height, edges }
export function layoutTree(tree) {
  const positions = new Map();
  if (!tree.nodes[tree.rootId]) {
    return { positions, width: 0, height: 0, edges: [] };
  }

  // 标准子树宽度布局：
  // 1) measure(id) 后序计算每棵子树需要的水平宽度；
  // 2) assign(id, left, depth) 在给定左边界内排列子树，父节点在子树范围内居中。
  // 共享节点只参与一次布局，避免重叠。
  const measured = new Map();
  const measure = (id, seen) => {
    const node = tree.nodes[id];
    if (!node || seen.has(id)) return 0;
    seen.add(id);
    if (node.children.length === 0) {
      measured.set(id, LAYOUT.nodeWidth);
      return LAYOUT.nodeWidth;
    }
    let total = 0;
    node.children.forEach((childId, index) => {
      total += measure(childId, seen);
      if (index > 0) total += LAYOUT.hGap;
    });
    const width = Math.max(LAYOUT.nodeWidth, total);
    measured.set(id, width);
    return width;
  };

  const assign = (id, left, depth, seen) => {
    const node = tree.nodes[id];
    if (!node || seen.has(id)) return;
    seen.add(id);
    const selfWidth = measured.get(id) || LAYOUT.nodeWidth;
    if (node.children.length === 0) {
      positions.set(id, {
        x: left,
        y: LAYOUT.marginY + depth * (LAYOUT.nodeHeight + LAYOUT.vGap),
        width: LAYOUT.nodeWidth,
        height: LAYOUT.nodeHeight,
        depth,
      });
      return;
    }
    const kidsTotal = node.children.reduce((sum, childId, index) => {
      if (positions.has(childId) || !measured.has(childId)) return sum;
      return sum + measured.get(childId) + (index > 0 ? LAYOUT.hGap : 0);
    }, 0);
    let cursor = left + (selfWidth - kidsTotal) / 2;
    node.children.forEach((childId) => {
      if (!measured.has(childId) || positions.has(childId)) return;
      assign(childId, cursor, depth + 1, seen);
      cursor += measured.get(childId) + LAYOUT.hGap;
    });
    const kidRects = node.children
      .map((childId) => positions.get(childId))
      .filter(Boolean);
    const first = kidRects[0];
    const last = kidRects[kidRects.length - 1];
    const centerX = (first.x + last.x + last.width) / 2;
    positions.set(id, {
      x: centerX - LAYOUT.nodeWidth / 2,
      y: LAYOUT.marginY + depth * (LAYOUT.nodeHeight + LAYOUT.vGap),
      width: LAYOUT.nodeWidth,
      height: LAYOUT.nodeHeight,
      depth,
    });
  };
  measure(tree.rootId, new Set());
  assign(tree.rootId, LAYOUT.marginX, 0, new Set());

  const width = Math.max(...[...positions.values()].map((p) => p.x + p.width)) + LAYOUT.marginX;
  const maxDepth = Math.max(...[...positions.values()].map((p) => p.depth));
  const height = LAYOUT.marginY * 2 + (maxDepth + 1) * LAYOUT.nodeHeight + maxDepth * LAYOUT.vGap;

  const edges = [];
  Object.values(tree.nodes).forEach((node) => {
    node.children.forEach((childId) => {
      if (positions.has(node.id) && positions.has(childId)) {
        edges.push({ from: node.id, to: childId });
      }
    });
  });
  return { positions, width, height, edges };
}
