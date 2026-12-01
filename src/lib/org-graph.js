function toDate(value) {
  return new Date(`${value}T00:00:00`);
}

export function delegationStatus(delegation, asOf) {
  const now = toDate(asOf);
  if (toDate(delegation.startDate) > now) return 'future';
  if (toDate(delegation.endDate) < now) return 'expired';
  return 'active';
}

export function isActive(delegation, asOf) {
  return delegationStatus(delegation, asOf) === 'active';
}

export function buildIndex(data) {
  const positions = new Map();
  const departments = new Map();
  for (const dept of data.departments) departments.set(dept.id, dept);
  for (const pos of data.positions) positions.set(pos.id, pos);
  return { positions, departments };
}

export function findCycleDelegations(delegations, asOf) {
  const active = delegations.filter((d) => isActive(d, asOf));
  const outgoing = new Map();
  for (const d of active) {
    if (!outgoing.has(d.fromPositionId)) outgoing.set(d.fromPositionId, []);
    outgoing.get(d.fromPositionId).push(d);
  }

  const state = new Map();
  const stack = [];
  const cycleIds = new Set();

  function visit(positionId) {
    state.set(positionId, 'visiting');
    for (const edge of outgoing.get(positionId) ?? []) {
      stack.push(edge);
      const nextState = state.get(edge.toPositionId);
      if (nextState === 'visiting') {
        const start = stack.findIndex((e) => e.fromPositionId === edge.toPositionId);
        for (let i = start; i < stack.length; i += 1) cycleIds.add(stack[i].id);
      } else if (nextState !== 'visited') {
        visit(edge.toPositionId);
      }
      stack.pop();
    }
    state.set(positionId, 'visited');
  }

  for (const d of active) {
    if (state.get(d.fromPositionId) !== 'visited') visit(d.fromPositionId);
  }
  return cycleIds;
}

export function reportViolations(data) {
  const violations = [];
  const roots = data.positions.filter((p) => p.reportsTo.length === 0);
  for (const pos of data.positions) {
    if (pos.reportsTo.length === 0 && roots.length > 1 && pos.id !== roots[0].id) {
      violations.push({ positionId: pos.id, type: 'missing-report', message: '组织存在多个根节点，该岗位缺少上级汇报线' });
    }
    if (pos.reportsTo.length > 1) {
      violations.push({
        positionId: pos.id,
        type: 'multi-report',
        message: `多重汇报：${pos.reportsTo.length} 条实线汇报`
      });
    }
  }
  return violations;
}

export function vacantResponsibilities(data, asOf) {
  const cover = new Map();
  for (const d of data.delegations) {
    if (!isActive(d, asOf)) continue;
    const key = `${d.fromPositionId}:${d.responsibilityId}`;
    if (!cover.has(key)) cover.set(key, d.id);
  }
  const result = [];
  for (const pos of data.positions) {
    for (const resp of pos.responsibilities) {
      if (!resp.vacant && pos.holder !== null) continue;
      const key = `${pos.id}:${resp.id}`;
      result.push({
        positionId: pos.id,
        responsibilityId: resp.id,
        name: resp.name,
        coveredByDelegation: cover.get(key) ?? null
      });
    }
  }
  return result;
}

export function authorityPath(startPositionId, data, asOf) {
  const { positions } = buildIndex(data);
  const activeEdges = data.delegations
    .filter((d) => isActive(d, asOf))
    .filter((d) => d.fromPositionId !== d.toPositionId);
  const outgoing = new Map();
  for (const edge of activeEdges) {
    if (!outgoing.has(edge.fromPositionId)) outgoing.set(edge.fromPositionId, []);
    outgoing.get(edge.fromPositionId).push(edge);
  }

  const chain = [];
  const seen = new Set([startPositionId]);
  let current = startPositionId;
  while (true) {
    const edges = outgoing.get(current) ?? [];
    if (edges.length === 0) break;
    const edge = edges[0];
    chain.push({
      delegationId: edge.id,
      from: current,
      to: edge.toPositionId,
      responsibilityId: edge.responsibilityId,
      multiDelegateConflict: edges.length > 1
    });
    if (seen.has(edge.toPositionId)) {
      chain[chain.length - 1].cyclic = true;
      break;
    }
    seen.add(edge.toPositionId);
    current = edge.toPositionId;
  }

  const start = positions.get(startPositionId);
  const holder = chain.length === 0
    ? start?.holder ?? null
    : positions.get(chain[chain.length - 1].to)?.holder ?? null;
  return { chain, effectiveHolder: holder, hitCycle: chain.some((step) => step.cyclic) };
}

export function actingSummary(data, asOf) {
  const map = new Map();
  for (const d of data.delegations) {
    if (!isActive(d, asOf)) continue;
    if (!map.has(d.fromPositionId)) map.set(d.fromPositionId, []);
    map.get(d.fromPositionId).push(d);
  }
  return map;
}
