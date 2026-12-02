// 证据溯源图核心引擎：纯函数、无 DOM 依赖，可在 Node 与浏览器中运行。

export const NODE_TYPES = ['material', 'process', 'assertion', 'conclusion'];
export const EDGE_RELATIONS = ['supports', 'refutes'];
export const MAX_PATHS = 1000;

export const NODE_STATUS = Object.freeze({
  SUPPORTED: 'supported',
  REFUTED: 'refuted',
  CONTESTED: 'contested',
  STALE: 'stale',
  UNCONNECTED: 'unconnected',
});

export const STATUS_LABEL = Object.freeze({
  supported: '有支持依据',
  refuted: '被反驳',
  contested: '支持与反驳并存（争议中）',
  stale: '依据已过期，需复核',
  unconnected: '缺少溯源路径',
});

let idCounter = 0;
export function uid(prefix = 'n') {
  idCounter += 1;
  return `${prefix}_${Date.now().toString(36)}_${idCounter}`;
}

export function createDocument() {
  return {
    version: 1,
    nodes: [],
    edges: [],
    basis: {},
    updatedAt: new Date().toISOString(),
  };
}

export function getNode(doc, nodeId) {
  return doc.nodes.find((node) => node.id === nodeId) || null;
}

export function getMaterial(doc, nodeId) {
  const node = getNode(doc, nodeId);
  return node && node.type === 'material' ? node : null;
}

export function getMaterialVersion(material, versionId) {
  return material.versions.find((item) => item.id === versionId) || null;
}

export function activeMaterialVersion(material) {
  return getMaterialVersion(material, material.activeVersionId);
}

export function addMaterialVersion(doc, nodeId, { content = '', note = '' }, nodeArg) {
  const material = nodeArg || getMaterial(doc, nodeId);
  if (!material) throw new Error(`材料节点不存在: ${nodeId}`);
  const version = {
    id: uid('v'),
    index: material.versions.length + 1,
    content,
    note,
    createdAt: new Date().toISOString(),
  };
  material.versions.push(version);
  if (!material.activeVersionId) material.activeVersionId = version.id;
  doc.updatedAt = new Date().toISOString();
  return version;
}

// 切换材料版本：返回受影响的非材料节点 id 列表（basis 中引用非新版本的节点）。
export function setActiveMaterialVersion(doc, nodeId, versionId) {
  const material = getMaterial(doc, nodeId);
  if (!material) throw new Error(`材料节点不存在: ${nodeId}`);
  const version = getMaterialVersion(material, versionId);
  if (!version) throw new Error(`材料版本不存在: ${versionId}`);
  const previousId = material.activeVersionId;
  if (previousId === versionId) return [];
  material.activeVersionId = versionId;
  const affected = [];
  for (const [nodeIdKey, refs] of Object.entries(doc.basis || {})) {
    if (refs.some((ref) => ref.materialId === nodeId && ref.versionId !== versionId)) {
      affected.push(nodeIdKey);
    }
  }
  doc.updatedAt = new Date().toISOString();
  return affected;
}

export function getBasis(doc, nodeId) {
  return (doc.basis && doc.basis[nodeId]) || [];
}

// 记录某节点引用了哪个材料的哪个版本（断言/结论的人工登记依据）。
export function attachBasis(doc, nodeId, materialId, versionId) {
  const node = getNode(doc, nodeId);
  const material = getMaterial(doc, materialId);
  if (!node || node.type === 'material') throw new Error('只有非材料节点可以登记依据');
  if (!material) throw new Error('依据材料不存在');
  if (!getMaterialVersion(material, versionId)) throw new Error('材料版本不存在');
  if (!doc.basis) doc.basis = {};
  if (!doc.basis[nodeId]) doc.basis[nodeId] = [];
  const exists = doc.basis[nodeId].some(
    (ref) => ref.materialId === materialId && ref.versionId === versionId,
  );
  if (!exists) doc.basis[nodeId].push({ materialId, versionId });
  doc.updatedAt = new Date().toISOString();
}

export function detachBasis(doc, nodeId, materialId) {
  if (!doc.basis || !doc.basis[nodeId]) return;
  doc.basis[nodeId] = doc.basis[nodeId].filter((ref) => ref.materialId !== materialId);
  doc.updatedAt = new Date().toISOString();
}

// 将节点对某材料的依据刷新为该材料当前激活版本，返回是否发生变化。
export function rebaseBasis(doc, nodeId, materialId) {
  const material = getMaterial(doc, materialId);
  const refs = doc.basis && doc.basis[nodeId];
  if (!material || !refs) return false;
  let changed = false;
  for (const ref of refs) {
    if (ref.materialId === materialId && ref.versionId !== material.activeVersionId) {
      ref.versionId = material.activeVersionId;
      changed = true;
    }
  }
  if (changed) doc.updatedAt = new Date().toISOString();
  return changed;
}

export function addNode(doc, input) {
  const type = input.type;
  if (!NODE_TYPES.includes(type)) {
    throw new Error(`未知节点类型: ${type}`);
  }
  const node = {
    id: input.id || uid(type.slice(0, 3)),
    type,
    title: input.title || '未命名节点',
    detail: input.detail || '',
    x: input.x ?? 120,
    y: input.y ?? 120,
    createdAt: new Date().toISOString(),
  };
  if (type === 'material') {
    node.versions = [];
    node.activeVersionId = null;
    if (input.content != null || input.note != null) {
      addMaterialVersion(doc, node.id, {
        content: input.content || '',
        note: input.note || '',
      }, node);
    }
  }
  doc.nodes.push(node);
  doc.updatedAt = new Date().toISOString();
  return node;
}

export function updateNode(doc, nodeId, patch) {
  const node = getNode(doc, nodeId);
  if (!node) throw new Error(`节点不存在: ${nodeId}`);
  for (const key of ['title', 'detail', 'x', 'y']) {
    if (key in patch) node[key] = patch[key];
  }
  doc.updatedAt = new Date().toISOString();
  return node;
}

export function removeNode(doc, nodeId) {
  doc.edges = doc.edges.filter(
    (edge) => edge.source !== nodeId && edge.target !== nodeId,
  );
  delete doc.basis[nodeId];
  doc.nodes = doc.nodes.filter((node) => node.id !== nodeId);
  doc.updatedAt = new Date().toISOString();
}

export function addEdge(doc, { source, target, relation, label = '' }) {
  if (!EDGE_RELATIONS.includes(relation)) {
    throw new Error(`连线关系必须是 supports 或 refutes: ${relation}`);
  }
  if (!getNode(doc, source) || !getNode(doc, target)) {
    throw new Error('连线的端点不存在');
  }
  if (source === target) throw new Error('不允许节点连接自身');
  const duplicated = doc.edges.some(
    (edge) => edge.source === source && edge.target === target && edge.relation === relation,
  );
  if (duplicated) throw new Error('相同关系的连线已存在');
  const edge = { id: uid('e'), source, target, relation, label };
  doc.edges.push(edge);
  doc.updatedAt = new Date().toISOString();
  return edge;
}

export function removeEdge(doc, edgeId) {
  doc.edges = doc.edges.filter((edge) => edge.id !== edgeId);
  doc.updatedAt = new Date().toISOString();
}

export function outgoingEdges(doc, nodeId) {
  return doc.edges.filter((edge) => edge.source === nodeId);
}

export function incomingEdges(doc, nodeId) {
  return doc.edges.filter((edge) => edge.target === nodeId);
}
