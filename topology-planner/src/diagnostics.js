const DIAGNOSTIC_RULES = {
  'no-egress': { label: '无出口子网', severity: 'error' },
  'port-overusage': { label: '端口超配', severity: 'warning' },
  'illegal-zone': { label: '跨分区非法连接', severity: 'error' },
  'dangling-link': { label: '悬空连线', severity: 'error' },
  'port-conflict': { label: '端口被重复占用', severity: 'error' },
  'bad-direction': { label: '端口方向不匹配', severity: 'warning' }
};

const DIRECTION_COMPATIBILITY = {
  bidirectional: new Set(['bidirectional', 'egress', 'ingress']),
  egress: new Set(['bidirectional', 'ingress']),
  ingress: new Set(['bidirectional', 'egress'])
};

export function ruleLabel(rule) {
  return DIAGNOSTIC_RULES[rule]?.label ?? rule;
}

export function ruleSeverity(rule) {
  return DIAGNOSTIC_RULES[rule]?.severity ?? 'warning';
}

function buildIndex(data) {
  const nodeMap = new Map();
  for (const node of data.nodes ?? []) {
    nodeMap.set(node.id, node);
  }
  const portMap = new Map();
  for (const node of data.nodes ?? []) {
    for (const port of node.ports ?? []) {
      portMap.set(`${node.id}/${port.id}`, { node, port });
    }
  }
  return { nodeMap, portMap };
}

function resolveEndpoint(endpoint, nodeMap, portMap) {
  const node = nodeMap.get(endpoint?.node);
  const entry = portMap.get(`${endpoint?.node}/${endpoint?.port}`);
  return { node, port: entry?.port ?? null };
}

function findPolicy(policies, from, to) {
  return (policies ?? []).find(
    (policy) => policy.from === from && policy.to === to
  );
}

function directionCompatible(left, right) {
  return DIRECTION_COMPATIBILITY[left]?.has(right) ?? false;
}

function makeDiagnostic(rule, target, message, details = {}) {
  return {
    id: `${rule}:${target}`,
    rule,
    severity: ruleSeverity(rule),
    target,
    message,
    ...details
  };
}

export function runDiagnostics(data) {
  const diagnostics = [];
  const { nodeMap, portMap } = buildIndex(data);
  const portUsage = new Map();
  const adjacency = new Map();

  for (const node of data.nodes ?? []) {
    adjacency.set(node.id, new Set());
  }

  for (const link of data.links ?? []) {
    const [first, second] = link.endpoints ?? [];
    const left = resolveEndpoint(first, nodeMap, portMap);
    const right = resolveEndpoint(second, nodeMap, portMap);

    if (!left.node || !right.node || !left.port || !right.port) {
      diagnostics.push(
        makeDiagnostic('dangling-link', link.id, `连线 ${link.id} 引用了不存在的节点或端口`, {
          linkId: link.id
        })
      );
      continue;
    }

    for (const endpoint of [first, second]) {
      const key = `${endpoint.node}/${endpoint.port}`;
      const usage = portUsage.get(key) ?? { links: [], bandwidth: 0 };
      usage.links.push(link.id);
      usage.bandwidth += Number(link.bandwidth ?? 0);
      portUsage.set(key, usage);
    }

    adjacency.get(left.node.id)?.add(right.node.id);
    adjacency.get(right.node.id)?.add(left.node.id);

    if (!directionCompatible(first.direction, second.direction)) {
      diagnostics.push(
        makeDiagnostic(
          'bad-direction',
          link.id,
          `连线 ${link.id} 两端端口方向不兼容（${first.direction} ↔ ${second.direction}）`,
          { linkId: link.id }
        )
      );
    }

    if (left.node.zone !== right.node.zone) {
      const mode = link.mode ?? 'full';
      const requiredPairs = resolvePolicyPairs(
        mode,
        first,
        second,
        left.node.zone,
        right.node.zone
      );
      const permitted = requiredPairs.every(([from, to]) => {
        const policy = findPolicy(data.zonePolicies, from, to);
        return Boolean(policy && policy.allowedModes.includes(mode));
      });

      if (!permitted) {
        diagnostics.push(
          makeDiagnostic(
            'illegal-zone',
            link.id,
            `连线 ${link.id} 跨越 ${left.node.zone} → ${right.node.zone}，未获分区策略放行`,
            {
              linkId: link.id,
              fromZone: left.node.zone,
              toZone: right.node.zone
            }
          )
        );
      }
    }
  }

  collectPortUsageDiagnostics(portMap, portUsage, diagnostics);
  collectEgressDiagnostics(data, nodeMap, adjacency, diagnostics);

  return diagnostics.sort((a, b) =>
    a.id === b.id ? 0 : a.id < b.id ? -1 : 1
  );
}

function resolvePolicyPairs(mode, first, second, leftZone, rightZone) {
  if (mode === 'full') {
    return [[leftZone, rightZone], [rightZone, leftZone]];
  }
  if (first.direction === 'egress' && second.direction === 'ingress') {
    return [[leftZone, rightZone]];
  }
  if (first.direction === 'ingress' && second.direction === 'egress') {
    return [[rightZone, leftZone]];
  }
  return [[leftZone, rightZone]];
}

function collectPortUsageDiagnostics(portMap, portUsage, diagnostics) {
  for (const [key, { node, port }] of portMap) {
    const usage = portUsage.get(key);
    if (!usage) continue;

    if (usage.links.length > 1) {
      diagnostics.push(
        makeDiagnostic(
          'port-conflict',
          key,
          `端口 ${node.name}/${port.name} 被 ${usage.links.length} 条连线同时占用`,
          { nodeId: node.id, portId: port.id, linkIds: [...usage.links] }
        )
      );
    }

    if (usage.bandwidth > Number(port.capacity ?? 0)) {
      diagnostics.push(
        makeDiagnostic(
          'port-overusage',
          key,
          `端口 ${node.name}/${port.name} 带宽超配：${usage.bandwidth} > ${port.capacity} Mbps`,
          {
            nodeId: node.id,
            portId: port.id,
            used: usage.bandwidth,
            capacity: port.capacity
          }
        )
      );
    }
  }
}

function collectEgressDiagnostics(data, nodeMap, adjacency, diagnostics) {
  const visited = new Set();

  for (const node of data.nodes ?? []) {
    if (visited.has(node.id)) continue;

    const component = [];
    const queue = [node.id];
    visited.add(node.id);

    while (queue.length > 0) {
      const currentId = queue.shift();
      const current = nodeMap.get(currentId);
      component.push(current);
      for (const neighbor of adjacency.get(currentId) ?? []) {
        if (!visited.has(neighbor)) {
          visited.add(neighbor);
          queue.push(neighbor);
        }
      }
    }

    const hasEgress = component.some((member) =>
      (member.ports ?? []).some((port) => port.role === 'wan')
    );

    if (!hasEgress) {
      const target = component.map((member) => member.id).sort().join('+');
      diagnostics.push(
        makeDiagnostic(
          'no-egress',
          target,
          `子网 ${component.map((member) => member.name).join('、')} 没有任何出口路由器/WAN 端口`,
          { nodeIds: component.map((member) => member.id) }
        )
      );
    }
  }
}
