import { branchId, conditionId, fieldId, leafId } from './ids.js';

export function createField(name, values = []) {
  return { id: fieldId(), name, values: [...values] };
}

export function createBranch(label, values = [], childId = null) {
  return { id: branchId(), label, values: [...values], childId };
}

export function createCondition(name, fieldIdRef, branches = [], defaultChildId = null) {
  return {
    id: conditionId(),
    type: 'condition',
    name,
    fieldId: fieldIdRef,
    branches,
    defaultChildId
  };
}

export function createLeaf(name, description = '', tags = []) {
  return { id: leafId(), type: 'leaf', name, description, tags: [...tags] };
}

export function createEmptyModel() {
  return { fields: [], nodes: {}, rootId: null };
}

export function cloneModel(model) {
  return JSON.parse(JSON.stringify(model));
}

export function allConditions(model) {
  return Object.values(model.nodes).filter((node) => node.type === 'condition');
}

export function allLeaves(model) {
  return Object.values(model.nodes).filter((node) => node.type === 'leaf');
}

export function findField(model, id) {
  return model.fields.find((field) => field.id === id) ?? null;
}

export function getNode(model, id) {
  return (id && model.nodes[id]) || null;
}

export function fieldReferenceCount(model, id) {
  return allConditions(model).filter((node) => node.fieldId === id).length;
}

export function childIdsOf(node) {
  if (!node || node.type !== 'condition') return [];
  const ids = node.branches.map((branch) => branch.childId);
  if (node.defaultChildId) ids.push(node.defaultChildId);
  return ids.filter(Boolean);
}

export function branchIncomingRefs(model, nodeId) {
  const refs = [];
  for (const node of allConditions(model)) {
    node.branches.forEach((branch) => {
      if (branch.childId === nodeId) refs.push({ node, branch, kind: 'branch' });
    });
    if (node.defaultChildId === nodeId) refs.push({ node, branch: null, kind: 'default' });
  }
  return refs;
}
