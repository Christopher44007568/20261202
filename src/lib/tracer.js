import { findField } from './model.js';

export function tracePath(model, input) {
  const steps = [];
  const activeEdges = [];
  const activeNodeIds = [];
  const activeBranchIds = [];
  const visited = new Set();

  if (!model.rootId || !model.nodes[model.rootId]) {
    return {
      ok: false,
      reason: 'no-root',
      steps,
      activeEdges,
      activeNodeIds,
      activeBranchIds,
      leaf: null
    };
  }

  let currentId = model.rootId;

  while (currentId) {
    if (visited.has(currentId)) {
      return {
        ok: false,
        reason: 'cycle',
        steps,
        activeEdges,
        activeNodeIds,
        activeBranchIds,
        leaf: null
      };
    }
    visited.add(currentId);

    const node = model.nodes[currentId];
    if (!node) {
      return {
        ok: false,
        reason: 'missing-node',
        steps,
        activeEdges,
        activeNodeIds,
        activeBranchIds,
        leaf: null
      };
    }

    if (node.type === 'leaf') {
      activeNodeIds.push(node.id);
      return {
        ok: true,
        reason: 'reached-leaf',
        steps,
        activeEdges,
        activeNodeIds,
        activeBranchIds,
        leaf: node
      };
    }

    activeNodeIds.push(node.id);
    const field = findField(model, node.fieldId);
    const value = input[node.fieldId];
    const branchIndex = node.branches.findIndex((branch) => branch.values.includes(value));
    let step;

    if (branchIndex >= 0) {
      const branch = node.branches[branchIndex];
      activeBranchIds.push(branch.id);
      activeEdges.push({ from: node.id, to: branch.childId, branchId: branch.id, kind: 'branch' });
      step = {
        nodeId: node.id,
        nodeName: node.name,
        fieldId: node.fieldId,
        fieldName: field?.name ?? '(失效字段)',
        value,
        matchType: 'branch',
        branchId: branch.id,
        branchLabel: branch.label,
        priority: branchIndex + 1,
        nextId: branch.childId
      };
      currentId = branch.childId;
    } else if (node.defaultChildId) {
      activeEdges.push({ from: node.id, to: node.defaultChildId, branchId: null, kind: 'default' });
      step = {
        nodeId: node.id,
        nodeName: node.name,
        fieldId: node.fieldId,
        fieldName: field?.name ?? '(失效字段)',
        value: value ?? '(未提供)',
        matchType: 'default',
        branchId: null,
        branchLabel: '默认分支',
        priority: null,
        nextId: node.defaultChildId
      };
      currentId = node.defaultChildId;
    } else {
      step = {
        nodeId: node.id,
        nodeName: node.name,
        fieldId: node.fieldId,
        fieldName: field?.name ?? '(失效字段)',
        value: value ?? '(未提供)',
        matchType: 'dead-end',
        branchId: null,
        branchLabel: null,
        priority: null,
        nextId: null
      };
      steps.push(step);
      return {
        ok: false,
        reason: 'no-route',
        steps,
        activeEdges,
        activeNodeIds,
        activeBranchIds,
        leaf: null
      };
    }

    steps.push(step);
    if (!currentId || !model.nodes[currentId]) {
      return {
        ok: false,
        reason: 'missing-target',
        steps,
        activeEdges,
        activeNodeIds,
        activeBranchIds,
        leaf: null
      };
    }
  }

  return {
    ok: false,
    reason: 'no-root',
    steps,
    activeEdges,
    activeNodeIds,
    activeBranchIds,
    leaf: null
  };
}

export function isEdgeActive(trace, fromId, toId, branchId) {
  return trace.activeEdges.some(
    (edge) => edge.from === fromId && edge.to === toId && (branchId ? edge.branchId === branchId : edge.kind === 'default')
  );
}
