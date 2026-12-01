import { allConditions, allLeaves, childIdsOf, findField } from './model.js';

export function validateModel(model) {
  const issues = [];
  const nodeIssueMap = {};
  const branchFlagMap = {};

  const push = (issue) => {
    issues.push(issue);
    if (issue.nodeId) {
      nodeIssueMap[issue.nodeId] ??= [];
      nodeIssueMap[issue.nodeId].push(issue);
    }
  };

  const flagBranch = (nodeId, branchId, flag) => {
    const key = `${nodeId}:${branchId}`;
    branchFlagMap[key] ??= {};
    branchFlagMap[key][flag] = true;
  };

  for (const node of allConditions(model)) {
    const field = findField(model, node.fieldId);
    if (!field) {
      push({
        id: `missing-field:${node.id}`,
        category: 'structure',
        severity: 'error',
        nodeId: node.id,
        title: `「${node.name}」引用的字段已不存在`,
        detail: '请重新选择判断字段，或恢复字段库中的对应字段。'
      });
      continue;
    }

    const seen = new Map();
    const knownValues = new Set(field.values);

    node.branches.forEach((branch, index) => {
      const unknown = branch.values.filter((value) => !knownValues.has(value));
      if (unknown.length > 0) {
        push({
          id: `unknown-value:${node.id}:${branch.id}`,
          category: 'uncovered',
          severity: 'error',
          nodeId: node.id,
          branchId: branch.id,
          title: `「${node.name}」的分支「${branch.label}」引用了失效取值`,
          detail: `取值 ${unknown.join('、')} 已不在字段「${field.name}」的取值列表中。`
        });
      }

      const duplicated = branch.values.filter((value) => seen.has(value));
      if (duplicated.length > 0) {
        const owners = [...new Set(duplicated.map((value) => seen.get(value)))];
        push({
          id: `duplicate:${node.id}:${branch.id}`,
          category: 'duplicate',
          severity: 'warning',
          nodeId: node.id,
          branchId: branch.id,
          title: `「${node.name}」存在重复命中：分支「${branch.label}」与 ${owners
            .map((label) => `「${label}」`)
            .join('、')} 冲突`,
          detail: `重复取值：${[...new Set(duplicated)].join('、')}。运行时优先采用排序更靠前的分支。`
        });
        flagBranch(node.id, branch.id, 'duplicate');
      }
      branch.values.forEach((value) => {
        if (!seen.has(value)) seen.set(value, branch.label);
      });

      const fullyShadowed =
        branch.values.length > 0 &&
        branch.values.every((value) => {
          for (let earlier = 0; earlier < index; earlier += 1) {
            if (node.branches[earlier].values.includes(value)) return true;
          }
          return false;
        });
      if (fullyShadowed) {
        push({
          id: `unreachable-branch:${node.id}:${branch.id}`,
          category: 'unreachable',
          severity: 'warning',
          nodeId: node.id,
          branchId: branch.id,
          title: `「${node.name}」的分支「${branch.label}」不可达`,
          detail: '该分支的全部取值都已被上方更高优先级分支覆盖，永远不会命中。'
        });
        flagBranch(node.id, branch.id, 'unreachable');
      }

      if (!branch.childId) {
        push({
          id: `no-child:${node.id}:${branch.id}`,
          category: 'structure',
          severity: 'error',
          nodeId: node.id,
          branchId: branch.id,
          title: `「${node.name}」的分支「${branch.label}」未设置流向`,
          detail: '请为该分支选择一个条件节点或叶子结果。'
        });
      }
    });

    const covered = new Set();
    node.branches.forEach((branch) => branch.values.forEach((value) => covered.add(value)));
    const uncoveredValues = field.values.filter((value) => !covered.has(value));
    if (uncoveredValues.length > 0) {
      push({
        id: `uncovered:${node.id}`,
        category: 'uncovered',
        severity: node.defaultChildId ? 'info' : 'error',
        nodeId: node.id,
        title: node.defaultChildId
          ? `「${node.name}」有 ${uncoveredValues.length} 个取值走默认分支兜底`
          : `「${node.name}」存在未覆盖取值且没有默认分支`,
        detail: node.defaultChildId
          ? `未显式覆盖：${uncoveredValues.join('、')}，将统一进入默认分支。`
          : `未覆盖取值：${uncoveredValues.join('、')}。样例命中这些值时无路可走，请补充分支或启用默认分支。`
      });
    }

    if (node.defaultChildId && field.values.every((value) => covered.has(value))) {
      push({
        id: `unreachable-default:${node.id}`,
        category: 'unreachable',
        severity: 'info',
        nodeId: node.id,
        title: `「${node.name}」的默认分支不可达`,
        detail: `字段「${field.name}」的全部 ${field.values.length} 个取值均已被显式分支覆盖，默认分支永远不会生效。`
      });
    }
  }

  const reachable = collectReachable(model);
  for (const node of [...allConditions(model), ...allLeaves(model)]) {
    if (node.id !== model.rootId && !reachable.has(node.id)) {
      push({
        id: `orphan:${node.id}`,
        category: 'unreachable',
        severity: 'warning',
        nodeId: node.id,
        title: `节点「${node.name}」不可达`,
        detail: '没有任何从根节点出发的分支连接到该节点，它不会参与路径计算。'
      });
    }
  }

  const cycles = detectCycles(model);
  cycles.forEach((cycle) => {
    push({
      id: `cycle:${cycle.map((id) => id).join('>')}`,
      category: 'structure',
      severity: 'error',
      nodeId: cycle[0],
      title: '检测到循环引用',
      detail: `路径在节点 ${cycle.map((id) => model.nodes[id]?.name ?? id).join(' → ')} 之间形成环。`
    });
  });

  const counts = {
    all: issues.length,
    uncovered: issues.filter((issue) => issue.category === 'uncovered').length,
    duplicate: issues.filter((issue) => issue.category === 'duplicate').length,
    unreachable: issues.filter((issue) => issue.category === 'unreachable').length,
    errors: issues.filter((issue) => issue.severity === 'error').length,
    warnings: issues.filter((issue) => issue.severity === 'warning').length
  };

  return { issues, nodeIssueMap, branchFlagMap, counts };
}

export function collectReachable(model) {
  const reachable = new Set();
  if (!model.rootId || !model.nodes[model.rootId]) return reachable;
  const stack = [model.rootId];
  while (stack.length) {
    const id = stack.pop();
    if (reachable.has(id)) continue;
    reachable.add(id);
    const node = model.nodes[id];
    if (node?.type === 'condition') {
      childIdsOf(node).forEach((childId) => {
        if (model.nodes[childId]) stack.push(childId);
      });
    }
  }
  return reachable;
}

export function detectCycles(model) {
  const cycles = [];
  const state = new Map();
  const stack = [];

  const visit = (id) => {
    state.set(id, 'visiting');
    stack.push(id);
    const node = model.nodes[id];
    if (node?.type === 'condition') {
      for (const childId of childIdsOf(node)) {
        if (!model.nodes[childId]) continue;
        if (state.get(childId) === 'visiting') {
          const start = stack.indexOf(childId);
          cycles.push(stack.slice(start).concat(childId));
        } else if (!state.has(childId)) {
          visit(childId);
        }
      }
    }
    stack.pop();
    state.set(id, 'done');
  };

  Object.keys(model.nodes).forEach((id) => {
    if (!state.has(id)) visit(id);
  });
  return cycles;
}

export function canDeleteField(model, fieldId) {
  const references = allConditions(model).filter((node) => node.fieldId === fieldId);
  return {
    ok: references.length === 0,
    references,
    reason:
      references.length === 0
        ? null
        : `字段仍被 ${references.length} 个条件节点引用：${references
            .map((node) => `「${node.name}」`)
            .join('、')}`
  };
}

export function branchFlags(validation, nodeId, branchId) {
  return validation.branchFlagMap[`${nodeId}:${branchId}`] ?? {};
}
