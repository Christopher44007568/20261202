import type {
  DependencyEdge,
  DependencyNode,
  DependencyProject,
  LayoutPosition,
} from './types';

interface ComponentLayout {
  nodes: DependencyNode[];
  rank: number;
  order: number;
}

function stronglyConnectedComponents(
  nodes: DependencyNode[],
  edges: DependencyEdge[],
): { components: string[][]; componentByNode: Map<string, number> } {
  const adjacency = new Map<string, string[]>();
  for (const node of nodes) adjacency.set(node.id, []);
  for (const edge of edges) adjacency.get(edge.from)?.push(edge.to);

  let index = 0;
  const indices = new Map<string, number>();
  const lowLinks = new Map<string, number>();
  const stack: string[] = [];
  const onStack = new Set<string>();
  const components: string[][] = [];

  function visit(id: string): void {
    indices.set(id, index);
    lowLinks.set(id, index);
    index += 1;
    stack.push(id);
    onStack.add(id);

    for (const next of adjacency.get(id) ?? []) {
      if (!indices.has(next)) {
        visit(next);
        lowLinks.set(id, Math.min(lowLinks.get(id)!, lowLinks.get(next)!));
      } else if (onStack.has(next)) {
        lowLinks.set(id, Math.min(lowLinks.get(id)!, indices.get(next)!));
      }
    }

    if (indices.get(id) === lowLinks.get(id)) {
      const component: string[] = [];
      let current: string | undefined;
      do {
        current = stack.pop();
        if (!current) break;
        onStack.delete(current);
        component.push(current);
      } while (current !== id);
      components.push(component);
    }
  }

  for (const node of nodes) {
    if (!indices.has(node.id)) visit(node.id);
  }

  const componentByNode = new Map<string, number>();
  components.forEach((component, componentIndex) => {
    component.forEach((id) => componentByNode.set(id, componentIndex));
  });
  return { components, componentByNode };
}

export function computeLayout(
  nodes: DependencyNode[],
  edges: DependencyEdge[],
): Map<string, LayoutPosition> {
  const result = new Map<string, LayoutPosition>();
  if (nodes.length === 0) return result;

  const { components, componentByNode } = stronglyConnectedComponents(nodes, edges);
  const componentCount = components.length;
  const outgoing = Array.from({ length: componentCount }, () => new Set<number>());
  const incoming = Array.from({ length: componentCount }, () => new Set<number>());
  const indegree = new Array<number>(componentCount).fill(0);

  for (const edge of edges) {
    const from = componentByNode.get(edge.from);
    const to = componentByNode.get(edge.to);
    if (from === undefined || to === undefined || from === to) continue;
    if (!outgoing[from].has(to)) {
      outgoing[from].add(to);
      incoming[to].add(from);
      indegree[to] += 1;
    }
  }

  const rank = new Array<number>(componentCount).fill(0);
  const queue: number[] = [];
  for (let componentIndex = 0; componentIndex < componentCount; componentIndex += 1) {
    if (indegree[componentIndex] === 0) queue.push(componentIndex);
  }

  for (let cursor = 0; cursor < queue.length; cursor += 1) {
    const current = queue[cursor];
    for (const next of outgoing[current]) {
      rank[next] = Math.max(rank[next], rank[current] + 1);
      indegree[next] -= 1;
      if (indegree[next] === 0) queue.push(next);
    }
  }

  const nodeById = new Map(nodes.map((node) => [node.id, node]));
  const componentRoot = new Map<number, DependencyNode>();
  for (const node of nodes) {
    const componentIndex = componentByNode.get(node.id);
    if (componentIndex === undefined) continue;
    const existing = componentRoot.get(componentIndex);
    if (!existing || (node.kind === 'root' && existing.kind !== 'root')) {
      componentRoot.set(componentIndex, node);
    }
  }

  const working: ComponentLayout[] = components.map((component, componentIndex) => ({
    rank: rank[componentIndex],
    order: 0,
    nodes: component
      .map((id) => nodeById.get(id))
      .filter((node): node is DependencyNode => Boolean(node))
      .sort((a, b) => {
        if (a.kind === 'root' && b.kind !== 'root') return -1;
        if (b.kind === 'root' && a.kind !== 'root') return 1;
        return a.name.localeCompare(b.name, undefined, { numeric: true });
      }),
  }));

  working.sort(
    (a, b) =>
      a.rank - b.rank ||
      Number(b.nodes[0]?.kind === 'root') - Number(a.nodes[0]?.kind === 'root') ||
      (a.nodes[0]?.name ?? '').localeCompare(b.nodes[0]?.name ?? '', undefined, {
        numeric: true,
      }),
  );

  const maxRank = working.reduce((max, component) => Math.max(max, component.rank), 0);
  const columns = Array.from({ length: maxRank + 1 }, () => [] as ComponentLayout[]);
  for (const component of working) columns[component.rank].push(component);

  const componentOrder = new Map<number, number>();
  const refreshOrder = (column: ComponentLayout[]) => {
    column.forEach((component, order) => {
      component.order = order;
      const componentIndex = componentByNode.get(component.nodes[0]?.id ?? '');
      if (componentIndex !== undefined) componentOrder.set(componentIndex, order);
    });
  };
  columns.forEach(refreshOrder);

  function sortColumnByNeighbors(columnIndex: number, direction: 'in' | 'out'): void {
    const column = columns[columnIndex];
    if (!column || column.length < 2) return;
    const scores = new Map<number, number>();
    column.forEach((component, fallbackOrder) => {
      const componentIndex = componentByNode.get(component.nodes[0]?.id ?? '');
      if (componentIndex === undefined) {
        scores.set(fallbackOrder, fallbackOrder);
        return;
      }
      const neighbors =
        direction === 'in' ? [...incoming[componentIndex]] : [...outgoing[componentIndex]];
      const neighborOrders = neighbors
        .map((index) => componentOrder.get(index))
        .filter((value): value is number => value !== undefined);
      scores.set(
        fallbackOrder,
        neighborOrders.length > 0
          ? neighborOrders.reduce((sum, value) => sum + value, 0) / neighborOrders.length
          : fallbackOrder,
      );
    });
    column.sort((a, b) => {
      const left = scores.get(a.order) ?? a.order;
      const right = scores.get(b.order) ?? b.order;
      return left - right || a.nodes[0]?.name.localeCompare(b.nodes[0]?.name ?? '') || 0;
    });
    refreshOrder(column);
  }

  for (let pass = 0; pass < 4; pass += 1) {
    if (pass % 2 === 0) {
      for (let columnIndex = 1; columnIndex < columns.length; columnIndex += 1) {
        sortColumnByNeighbors(columnIndex, 'in');
      }
    } else {
      for (let columnIndex = columns.length - 2; columnIndex >= 0; columnIndex -= 1) {
        sortColumnByNeighbors(columnIndex, 'out');
      }
    }
  }

  const maxColumnItems = columns.reduce((max, column) => Math.max(max, column.length), 0);
  const totalHeight = Math.max(0, maxColumnItems - 1) * 112;
  const columnWidth = 288;
  const verticalGap = 112;

  for (let columnIndex = 0; columnIndex < columns.length; columnIndex += 1) {
    const column = columns[columnIndex];
    const columnHeight = Math.max(0, column.length - 1) * verticalGap;
    const startY = (totalHeight - columnHeight) / 2;
    const x = columnIndex * columnWidth;
    let y = startY;

    for (const component of column) {
      for (const node of component.nodes) {
        result.set(node.id, { x, y });
        y += verticalGap;
      }
    }
  }

  return result;
}

export function layoutProject(project: DependencyProject, force = false): DependencyProject {
  const positioned = project.nodes.filter(
    (node) => Number.isFinite(node.x) && Number.isFinite(node.y) && (node.x !== 0 || node.y !== 0),
  );
  const needsLayout =
    force || positioned.length < Math.max(1, project.nodes.length * 0.8);
  if (!needsLayout) return project;
  const positions = computeLayout(project.nodes, project.edges);
  return {
    ...project,
    nodes: project.nodes.map((node) => ({
      ...node,
      ...(positions.get(node.id) ?? { x: node.x, y: node.y }),
    })),
  };
}
