// 疏散图数据模型：节点（房间/走廊/楼梯/出口）与路径（边）

export const NODE_TYPES = ['room', 'corridor', 'stair', 'exit'];

export const NODE_TYPE_LABELS = {
  room: '房间',
  corridor: '走廊',
  stair: '楼梯',
  exit: '出口',
};

export const NODE_MARKERS = {
  room: 'rect',
  corridor: 'rect',
  stair: 'diamond',
  exit: 'circle',
};

let idCounter = 0;

export function genId(prefix = 'n') {
  idCounter += 1;
  return `${prefix}_${Date.now().toString(36)}_${idCounter}`;
}

export function makeNode(partial = {}) {
  const type = NODE_TYPES.includes(partial.type) ? partial.type : 'room';
  return {
    id: partial.id || genId(type[0]),
    type,
    label: partial.label || `${NODE_TYPE_LABELS[type]}`,
    x: Number.isFinite(partial.x) ? partial.x : 400,
    y: Number.isFinite(partial.y) ? partial.y : 300,
    occupants: Number.isFinite(partial.occupants) ? partial.occupants : 0,
  };
}

// directed: true 表示仅可 from -> to；false 表示双向通行
export function makeEdge(partial = {}) {
  return {
    id: partial.id || genId('e'),
    from: partial.from || '',
    to: partial.to || '',
    capacity: Number.isFinite(partial.capacity) ? partial.capacity : 50,
    directed: partial.directed ?? false,
  };
}

export function makeGraph() {
  return { nodes: [], edges: [], version: 0 };
}

// 边是否允许从 a 节点前往 b 节点
export function edgeAllows(edge, a, b) {
  if (edge.from === a && edge.to === b) return true;
  if (!edge.directed && edge.from === b && edge.to === a) return true;
  return false;
}

export function edgeOtherEnd(edge, nodeId) {
  if (edge.from === nodeId) return edge.to;
  if (edge.to === nodeId) return edge.from;
  return null;
}

// 邻接表：nodeId -> [{ nodeId, edgeId, capacity, directed }]
export function buildAdjacency(graph) {
  const adjacency = new Map();
  for (const node of graph.nodes) adjacency.set(node.id, []);
  for (const edge of graph.edges) {
    if (!adjacency.has(edge.from) || !adjacency.has(edge.to)) continue;
    adjacency.get(edge.from).push({
      nodeId: edge.to,
      edgeId: edge.id,
      capacity: edge.capacity,
      reverse: false,
    });
    if (!edge.directed) {
      adjacency.get(edge.to).push({
        nodeId: edge.from,
        edgeId: edge.id,
        capacity: edge.capacity,
        reverse: true,
      });
    }
  }
  return adjacency;
}

export function findEdge(graph, edgeId) {
  return graph.edges.find((edge) => edge.id === edgeId) || null;
}

export function findNode(graph, nodeId) {
  return graph.nodes.find((node) => node.id === nodeId) || null;
}

// 校验数据完整性，返回错误字符串数组（空数组表示合法）
export function validateGraph(graph) {
  const errors = [];
  const ids = new Set();
  for (const node of graph.nodes) {
    if (ids.has(node.id)) errors.push(`节点 id 重复：${node.id}`);
    ids.add(node.id);
    if (!NODE_TYPES.includes(node.type)) errors.push(`节点 ${node.id} 类型非法`);
    if (node.occupants < 0) errors.push(`节点 ${node.label} 占用人数不能为负`);
  }
  const edgeIds = new Set();
  for (const edge of graph.edges) {
    if (edgeIds.has(edge.id)) errors.push(`路径 id 重复：${edge.id}`);
    edgeIds.add(edge.id);
    if (!ids.has(edge.from) || !ids.has(edge.to)) {
      errors.push(`路径 ${edge.id} 引用了不存在的节点`);
    }
    if (edge.from === edge.to) errors.push(`路径 ${edge.id} 不能连接同一节点`);
    if (!(edge.capacity >= 0)) errors.push(`路径 ${edge.id} 容量非法`);
  }
  return errors;
}
