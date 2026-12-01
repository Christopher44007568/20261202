import type {
  ConflictGroup,
  CycleAnalysis,
  CycleGroup,
  DependencyEdge,
  DependencyKind,
  DependencyNode,
  DependencyProject,
  EdgeKind,
  GraphStats,
  ViewFilter,
  VisibleGraph,
} from './types';
import { edgeKey, makeId } from './utils';

const KINDS = new Set<DependencyKind>(['root', 'runtime', 'dev', 'peer', 'optional']);
const EDGE_KINDS = new Set<EdgeKind>(['runtime', 'dev', 'peer', 'optional']);

export function normalizeProject(input: Partial<DependencyProject>): DependencyProject {
  const rawNodes = Array.isArray(input.nodes) ? input.nodes : [];
  const usedIds = new Set<string>();
  const idMap = new Map<string, string>();
  const nodes: DependencyNode[] = [];

  for (const raw of rawNodes) {
    if (!raw || typeof raw !== 'object') continue;
    const oldId = typeof raw.id === 'string' && raw.id ? raw.id : makeId('node');
    let id = oldId;
    let suffix = 2;
    while (usedIds.has(id)) {
      id = `${oldId}_${suffix}`;
      suffix += 1;
    }
    usedIds.add(id);
    if (!idMap.has(oldId)) idMap.set(oldId, id);

    nodes.push({
      id,
      name:
        typeof raw.name === 'string' && raw.name.trim()
          ? raw.name.trim()
          : '未命名包',
      version:
        typeof raw.version === 'string' && raw.version.trim()
          ? raw.version.trim()
          : '0.0.0',
      kind: KINDS.has(raw.kind as DependencyKind)
        ? (raw.kind as DependencyKind)
        : 'runtime',
      description:
        typeof raw.description === 'string' && raw.description.trim()
          ? raw.description.trim()
          : undefined,
      x: Number.isFinite(raw.x) ? Number(raw.x) : 0,
      y: Number.isFinite(raw.y) ? Number(raw.y) : 0,
    });
  }

  if (nodes.length > 0 && !nodes.some((node) => node.kind === 'root')) {
    const incoming = new Set(
      (Array.isArray(input.edges) ? input.edges : []).map((edge) => edge?.to),
    );
    const candidate = nodes.find((node) => !incoming.has(node.id)) ?? nodes[0];
    candidate.kind = 'root';
  }

  const rawEdges = Array.isArray(input.edges) ? input.edges : [];
  const edgeKeys = new Set<string>();
  const edges: DependencyEdge[] = [];

  for (const raw of rawEdges) {
    if (!raw || typeof raw !== 'object') continue;
    const from = idMap.get(String(raw.from));
    const to = idMap.get(String(raw.to));
    if (!from || !to || from === to) continue;
    const kind = EDGE_KINDS.has(raw.kind as EdgeKind)
      ? (raw.kind as EdgeKind)
      : 'runtime';
    const constraint =
      typeof raw.constraint === 'string' && raw.constraint.trim()
        ? raw.constraint.trim()
        : '*';
    const signature = edgeKey({ from, to, kind, constraint });
    if (edgeKeys.has(signature)) continue;
    edgeKeys.add(signature);
    edges.push({
      id:
        typeof raw.id === 'string' && raw.id && !edges.some((edge) => edge.id === raw.id)
          ? raw.id
          : makeId('edge'),
      from,
      to,
      constraint,
      kind,
    });
  }

  const nodeIds = new Set(nodes.map((node) => node.id));
  const collapsed = Array.isArray(input.collapsed)
    ? [...new Set(input.collapsed.filter((id): id is string => typeof id === 'string'))].filter(
        (id) => nodeIds.has(id),
      )
    : [];

  return {
    schemaVersion: 1,
    name:
      typeof input.name === 'string' && input.name.trim()
        ? input.name.trim()
        : '未命名依赖图',
    version:
      typeof input.version === 'string' && input.version.trim()
        ? input.version.trim()
        : '1.0.0',
    source:
      typeof input.source === 'string' && input.source.trim()
        ? input.source.trim()
        : '本地导入',
    importedAt:
      typeof input.importedAt === 'string' && input.importedAt
        ? input.importedAt
        : new Date().toISOString(),
    nodes,
    edges,
    collapsed,
  };
}

export function findConflicts(nodes: DependencyNode[]): ConflictGroup[] {
  const byName = new Map<string, DependencyNode[]>();
  for (const node of nodes) {
    if (node.kind === 'root') continue;
    const list = byName.get(node.name) ?? [];
    list.push(node);
    byName.set(node.name, list);
  }

  const groups: ConflictGroup[] = [];
  for (const [name, groupNodes] of byName) {
    const versions = [...new Set(groupNodes.map((node) => node.version))];
    if (versions.length < 2) continue;
    groups.push({
      name,
      versions: versions.sort((a, b) => a.localeCompare(b, undefined, { numeric: true })),
      nodes: groupNodes,
      nodeIds: new Set(groupNodes.map((node) => node.id)),
    });
  }

  return groups.sort((a, b) => b.versions.length - a.versions.length || a.name.localeCompare(b.name));
}

export function analyzeCycles(
  nodes: DependencyNode[],
  edges: DependencyEdge[],
): CycleAnalysis {
  const adjacency = new Map<string, string[]>();
  for (const node of nodes) adjacency.set(node.id, []);
  for (const edge of edges) adjacency.get(edge.from)?.push(edge.to);

  let index = 0;
  const indices = new Map<string, number>();
  const lowLinks = new Map<string, number>();
  const stack: string[] = [];
  const onStack = new Set<string>();
  const components: string[][] = [];

  function strongConnect(nodeId: string): void {
    indices.set(nodeId, index);
    lowLinks.set(nodeId, index);
    index += 1;
    stack.push(nodeId);
    onStack.add(nodeId);

    for (const next of adjacency.get(nodeId) ?? []) {
      if (!indices.has(next)) {
        strongConnect(next);
        lowLinks.set(nodeId, Math.min(lowLinks.get(nodeId)!, lowLinks.get(next)!));
      } else if (onStack.has(next)) {
        lowLinks.set(nodeId, Math.min(lowLinks.get(nodeId)!, indices.get(next)!));
      }
    }

    if (lowLinks.get(nodeId) === indices.get(nodeId)) {
      const component: string[] = [];
      let current: string | undefined;
      do {
        current = stack.pop();
        if (!current) break;
        onStack.delete(current);
        component.push(current);
      } while (current !== nodeId);
      components.push(component);
    }
  }

  for (const node of nodes) {
    if (!indices.has(node.id)) strongConnect(node.id);
  }

  const componentByNode = new Map<string, number>();
  components.forEach((component, componentIndex) => {
    component.forEach((id) => componentByNode.set(id, componentIndex));
  });

  const selfLoops = new Set(edges.filter((edge) => edge.from === edge.to).map((edge) => edge.from));
  const cycleComponents = components
    .map((component, componentIndex) => ({ component, componentIndex }))
    .filter(({ component }) => component.length > 1 || selfLoops.has(component[0]));

  const nodeIds = new Set<string>();
  const componentIndexes = new Set<number>();
  for (const { component, componentIndex } of cycleComponents) {
    componentIndexes.add(componentIndex);
    component.forEach((id) => nodeIds.add(id));
  }

  const edgeIds = new Set<string>();
  for (const edge of edges) {
    const fromComponent = componentByNode.get(edge.from);
    const toComponent = componentByNode.get(edge.to);
    if (fromComponent !== undefined && componentIndexes.has(fromComponent) && fromComponent === toComponent) {
      edgeIds.add(edge.id);
    }
  }

  const nodeById = new Map(nodes.map((node) => [node.id, node]));
  const groups: CycleGroup[] = cycleComponents.map(({ component, componentIndex }) => {
    const sorted = [...component].sort((a, b) => {
      const left = nodeById.get(a);
      const right = nodeById.get(b);
      return (left?.name ?? a).localeCompare(right?.name ?? b, undefined, { numeric: true });
    });
    const names = sorted.map((id) => {
      const node = nodeById.get(id);
      return node ? `${node.name}@${node.version}` : id;
    });
    return {
      id: `cycle_${componentIndex}`,
      nodeIds: sorted,
      edgeIds: edges
        .filter(
          (edge) =>
            componentIndexes.has(componentByNode.get(edge.from) ?? -1) &&
            componentByNode.get(edge.from) === componentByNode.get(edge.to),
        )
        .map((edge) => edge.id),
      label: names.length > 3 ? `${names.slice(0, 3).join(' → ')} +${names.length - 3}` : names.join(' → '),
    };
  });

  return { nodeIds, edgeIds, groups };
}

export function buildVisibleGraph(
  project: DependencyProject,
  filter: ViewFilter,
  search: string,
  conflicts: ConflictGroup[],
  cycles: CycleAnalysis,
): VisibleGraph {
  const collapsed = new Set(project.collapsed);
  const outgoing = new Map<string, DependencyEdge[]>();
  const incomingCount = new Map<string, number>();
  for (const node of project.nodes) {
    outgoing.set(node.id, []);
    incomingCount.set(node.id, 0);
  }
  for (const edge of project.edges) {
    outgoing.get(edge.from)?.push(edge);
    incomingCount.set(edge.to, (incomingCount.get(edge.to) ?? 0) + 1);
  }

  const baseVisible = new Set<string>();
  const seeds = project.nodes.filter(
    (node) => node.kind === 'root' || (incomingCount.get(node.id) ?? 0) === 0,
  );
  if (seeds.length === 0 && project.nodes.length > 0) seeds.push(project.nodes[0]);
  const queue = seeds.map((node) => node.id);
  for (const id of queue) baseVisible.add(id);

  for (let cursor = 0; cursor < queue.length; cursor += 1) {
    const id = queue[cursor];
    if (collapsed.has(id)) continue;
    for (const edge of outgoing.get(id) ?? []) {
      if (!baseVisible.has(edge.to)) {
        baseVisible.add(edge.to);
        queue.push(edge.to);
      }
    }
  }

  function oneHopContext(seedIds: Set<string>, direction: 'in' | 'out' | 'both'): Set<string> {
    const context = new Set<string>();
    for (const edge of project.edges) {
      if (!baseVisible.has(edge.from) || !baseVisible.has(edge.to)) continue;
      if (direction !== 'in' && seedIds.has(edge.from) && !seedIds.has(edge.to)) {
        context.add(edge.to);
      }
      if (direction !== 'out' && seedIds.has(edge.to) && !seedIds.has(edge.from)) {
        context.add(edge.from);
      }
    }
    return context;
  }

  let activeIds = new Set(baseVisible);
  let filterContextIds = new Set<string>();
  if (filter === 'conflicts') {
    const conflictIds = new Set(
      conflicts.reduce<string[]>((ids, group) => ids.concat([...group.nodeIds]), []),
    );
    filterContextIds = oneHopContext(conflictIds, 'in');
    activeIds = new Set([...conflictIds, ...filterContextIds]);
  } else if (filter === 'cycles') {
    filterContextIds = oneHopContext(cycles.nodeIds, 'both');
    activeIds = new Set([...cycles.nodeIds, ...filterContextIds]);
  }

  const query = search.trim().toLocaleLowerCase();
  let visibleIds = activeIds;
  let highlightedIds = new Set<string>();
  let contextIds = filterContextIds;

  if (query) {
    const matches = new Set<string>();
    for (const node of project.nodes) {
      if (!activeIds.has(node.id)) continue;
      if (
        node.name.toLocaleLowerCase().includes(query) ||
        node.version.toLocaleLowerCase().includes(query)
      ) {
        matches.add(node.id);
      }
    }
    const withContext = new Set(matches);
    for (const edge of project.edges) {
      if (matches.has(edge.from) && activeIds.has(edge.to)) withContext.add(edge.to);
      if (matches.has(edge.to) && activeIds.has(edge.from)) withContext.add(edge.from);
    }
    highlightedIds = matches;
    contextIds = new Set([
      ...filterContextIds,
      ...[...withContext].filter((id) => !matches.has(id)),
    ]);
    visibleIds = withContext;
  }

  const visibleNodes = project.nodes.filter((node) => visibleIds.has(node.id));
  const visibleEdges = project.edges.filter(
    (edge) =>
      visibleIds.has(edge.from) &&
      visibleIds.has(edge.to) &&
      !collapsed.has(edge.from),
  );

  const collapsedChildCount = new Map<string, number>();
  for (const node of visibleNodes) {
    if (!collapsed.has(node.id)) continue;
    collapsedChildCount.set(node.id, outgoing.get(node.id)?.length ?? 0);
  }

  return {
    nodes: visibleNodes,
    edges: visibleEdges,
    visibleIds,
    highlightedIds,
    contextIds,
    collapsedChildCount,
  };
}

export function computeStats(
  project: DependencyProject,
  conflicts: ConflictGroup[],
  cycles: CycleAnalysis,
): GraphStats {
  return {
    nodes: project.nodes.length,
    edges: project.edges.length,
    packages: new Set(project.nodes.map((node) => node.name)).size,
    conflicts: conflicts.length,
    cycles: cycles.groups.length,
    collapsed: project.collapsed.length,
  };
}

export function getRootNode(project: DependencyProject): DependencyNode | undefined {
  return project.nodes.find((node) => node.kind === 'root') ?? project.nodes[0];
}

export function getConflictsForNode(
  name: string,
  conflicts: ConflictGroup[],
): ConflictGroup | undefined {
  return conflicts.find((group) => group.name === name);
}
