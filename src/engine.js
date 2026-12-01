import {
  ROLES, SCOPES, BASE_ASSIGNMENTS, PEOPLE, isDateInRange, grantKey
} from './model.js';

// 委托人是否持有足以覆盖（角色等级 >= 目标 且 资源范围包含目标）的授权
function grantorHolds(heldKeys, role, scope) {
  return heldKeys.some((key) => {
    const [heldRole, heldScope] = key.split('@');
    const roleOk = ROLES[heldRole].level >= ROLES[role].level;
    let scopeOk = false;
    let cursor = scope;
    while (cursor) {
      if (cursor === heldScope) { scopeOk = true; break; }
      cursor = SCOPES[cursor].parent;
    }
    return roleOk && scopeOk;
  });
}

function seedBaseGrants() {
  const held = {};
  for (const assignment of BASE_ASSIGNMENTS) {
    if (!held[assignment.personId]) held[assignment.personId] = [];
    held[assignment.personId].push(grantKey(assignment.role, assignment.scope));
  }
  return held;
}

// Floyd-Warshall 可达性，用于识别环路边（u->v 在环上 ⇔ v 可回到 u）
function findCycleEdgeIds(nodes, edges) {
  const reach = {};
  for (const node of nodes) reach[node] = new Set();
  for (const edge of edges) reach[edge.from].add(edge.to);
  for (const k of nodes) {
    for (const i of nodes) {
      if (!reach[i].has(k)) continue;
      for (const j of reach[k]) reach[i].add(j);
    }
  }
  const cyclic = new Set();
  for (const edge of edges) {
    if (reach[edge.to]?.has(edge.from)) cyclic.add(edge.id);
  }
  return cyclic;
}

// 在有效授权边上枚举简单路径，得到每条委托链
function buildChains(authorizedEdges) {
  const outgoing = {};
  for (const edge of authorizedEdges) {
    (outgoing[edge.from] ||= []).push(edge);
  }
  const chains = [];
  const dfs = (personId, path, visited) => {
    for (const edge of outgoing[personId] || []) {
      if (visited.has(edge.to)) continue;
      const nextPath = [...path, edge];
      chains.push({
        personId: edge.to,
        role: edge.role,
        scope: edge.scope,
        edgeIds: nextPath.map((item) => item.id),
        path: nextPath
      });
      dfs(edge.to, nextPath, new Set(visited).add(edge.to));
    }
  };
  for (const startId of Object.keys(outgoing)) {
    dfs(startId, [], new Set([startId]));
  }
  return chains;
}

export function analyze(delegations, currentDate) {
  const nodes = Object.keys(PEOPLE);
  const active = delegations.filter((item) => !item.revoked);
  const expiredEdges = active.filter(
    (item) => !isDateInRange(currentDate, item.startDate, item.endDate)
  );
  const live = active.filter(
    (item) => isDateInRange(currentDate, item.startDate, item.endDate)
  );

  // 第一阶段：在全部存活边上识别结构性循环，环内边单独处理，
  // 避免“环引导”出本不存在的授权（例如断链人员被环重新激活）。
  const cycleEdgeIds = findCycleEdgeIds(nodes, live);

  // 第二阶段：仅以非环边做信任收敛。授权只能从基础授权出发沿有效委托传播。
  const cleanHeld = seedBaseGrants();
  const authorizedIds = new Set();
  let changed = true;
  const cleanEdges = live.filter((edge) => !cycleEdgeIds.has(edge.id));
  while (changed) {
    changed = false;
    for (const edge of cleanEdges) {
      if (authorizedIds.has(edge.id)) continue;
      if (grantorHolds(cleanHeld[edge.from] || [], edge.role, edge.scope)) {
        authorizedIds.add(edge.id);
        const target = cleanHeld[edge.to] ||= [];
        const key = grantKey(edge.role, edge.scope);
        if (!target.includes(key)) target.push(key);
        changed = true;
      }
    }
  }

  // 第三阶段：环内边只有在委托人具备独立于环的有效授权时才生效，
  // 但仍保留“循环”标记用于告警展示。
  for (const edge of live) {
    if (cycleEdgeIds.has(edge.id)
      && grantorHolds(cleanHeld[edge.from] || [], edge.role, edge.scope)) {
      authorizedIds.add(edge.id);
      const target = cleanHeld[edge.to] ||= [];
      const key = grantKey(edge.role, edge.scope);
      if (!target.includes(key)) target.push(key);
    }
  }

  const authorizedEdges = live.filter((edge) => authorizedIds.has(edge.id));
  const chains = buildChains(authorizedEdges);

  const edgeState = {};
  for (const delegation of delegations) {
    let status;
    const reasons = [];
    if (delegation.revoked) {
      status = 'revoked';
      reasons.push('委托已撤销，边不再生效');
    } else if (!isDateInRange(currentDate, delegation.startDate, delegation.endDate)) {
      status = 'expired';
      reasons.push(`有效期 ${delegation.startDate} 至 ${delegation.endDate}，当前已过期但路径仍可见`);
    } else if (!authorizedIds.has(delegation.id)) {
      const holderKeys = cleanHeld[delegation.from] || [];
      if (holderKeys.length === 0) {
        status = 'upstreamBroken';
        reasons.push('委托人自身无有效授权，上游断链导致本委托失效');
      } else {
        status = 'overPrivilege';
        reasons.push('委托角色或资源范围超出委托人实际持有的权限');
      }
    } else if (cycleEdgeIds.has(delegation.id)) {
      status = 'cycle';
      reasons.push('该边位于循环委托环上，权限在环内重复流转');
    } else {
      status = 'valid';
      reasons.push('委托有效，权限可正常向下游传递');
    }
    edgeState[delegation.id] = { status, reasons };
  }

  return {
    edgeState,
    held: cleanHeld,
    chains,
    cycleEdgeIds,
    expiredEdges,
    authorizedIds,
    issues: {
      overPrivilege: delegations.filter((item) => edgeState[item.id].status === 'overPrivilege'),
      upstreamBroken: delegations.filter((item) => edgeState[item.id].status === 'upstreamBroken'),
      cycle: [...cycleEdgeIds],
      expired: expiredEdges
    }
  };
}
