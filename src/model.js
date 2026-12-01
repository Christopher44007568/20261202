// Pure domain logic: conflict detection, conflict-path location and scheduling.
// No DOM access here so the same code runs in the browser and in Node tests.

export const EDGE_KINDS = ['exclusive', 'share', 'mutex'];

export const EDGE_LABELS = {
  exclusive: '独占',
  share: '共享',
  mutex: '互斥',
};

const RESOURCE_EDGE_KINDS = new Set(['exclusive', 'share']);

export function nodesById(state) {
  const map = new Map();
  for (const node of state.nodes) map.set(node.id, node);
  return map;
}

export function getNode(state, id) {
  return state.nodes.find((node) => node.id === id) || null;
}

export function getEdge(state, id) {
  return state.edges.find((edge) => edge.id === id) || null;
}

function otherEnd(edge, nodeId) {
  return edge.source === nodeId ? edge.target : edge.source;
}

// Half-open interval overlap: touching endpoints do not conflict.
export function intervalsOverlap(aStart, aEnd, bStart, bEnd) {
  return aStart < bEnd && bStart < aEnd;
}

// Undirected adjacency over the full graph, optionally restricted to edge kinds.
export function buildAdjacency(state, allowedKinds = null) {
  const adjacency = new Map();
  for (const node of state.nodes) adjacency.set(node.id, []);
  for (const edge of state.edges) {
    if (allowedKinds && !allowedKinds.has(edge.kind)) continue;
    if (!adjacency.has(edge.source) || !adjacency.has(edge.target)) continue;
    adjacency.get(edge.source).push({ node: edge.target, edge: edge.id });
    adjacency.get(edge.target).push({ node: edge.source, edge: edge.id });
  }
  return adjacency;
}

// BFS shortest path. Returns { nodes: [...], edges: [...] } or null when
// fromId === toId or no route exists.
export function findPath(state, fromId, toId, allowedKinds = null) {
  if (fromId === toId) return null;
  const adjacency = buildAdjacency(state, allowedKinds);
  if (!adjacency.has(fromId) || !adjacency.has(toId)) return null;
  const predecessors = new Map([[fromId, { node: null, edge: null }]]);
  const queue = [fromId];
  for (let head = 0; head < queue.length; head += 1) {
    const current = queue[head];
    if (current === toId) break;
    for (const next of adjacency.get(current)) {
      if (predecessors.has(next.node)) continue;
      predecessors.set(next.node, { node: current, edge: next.edge });
      queue.push(next.node);
    }
  }
  if (!predecessors.has(toId)) return null;
  const nodes = [];
  const edges = [];
  let cursor = toId;
  while (cursor !== fromId) {
    const step = predecessors.get(cursor);
    nodes.unshift(cursor);
    edges.unshift(step.edge);
    cursor = step.node;
  }
  nodes.unshift(fromId);
  return { nodes, edges };
}

// Desired (naive earliest) execution window for every task:
// each task starts at its own release time, ignoring contention.
export function computeDesiredWindows(state) {
  const windows = new Map();
  for (const node of state.nodes) {
    if (node.kind !== 'task') continue;
    const release = Number(node.release) || 0;
    const duration = Math.max(0, Number(node.duration) || 0);
    windows.set(node.id, { start: release, end: release + duration });
  }
  return windows;
}

// Access mode of a task on a resource, derived from its connecting edges.
function taskResourceLinks(state) {
  const byResource = new Map();
  for (const edge of state.edges) {
    if (!RESOURCE_EDGE_KINDS.has(edge.kind)) continue;
    const source = getNode(state, edge.source);
    const target = getNode(state, edge.target);
    const task = source && source.kind === 'task' ? source : target;
    const resource = source && source.kind === 'resource' ? source : target;
    if (!task || !resource || task.kind !== 'task' || resource.kind !== 'resource') {
      continue;
    }
    if (!byResource.has(resource.id)) byResource.set(resource.id, []);
    byResource.get(resource.id).push({ taskId: task.id, edgeId: edge.id, kind: edge.kind });
  }
  return byResource;
}

function pairKey(a, b) {
  return [a, b].sort((x, y) => x.localeCompare(y, undefined, { numeric: true })).join('|');
}

// All detected conflicts. Each entry carries the exact graph path that
// explains the contention, which the UI highlights for the user.
export function detectConflicts(state) {
  const desired = computeDesiredWindows(state);
  const conflicts = [];
  const seen = new Set();

  const pushConflict = (entry) => {
    const dedupeKey = `${entry.type}:${pairKey(entry.taskA, entry.taskB)}`
      + (entry.resourceId ? `:${entry.resourceId}` : '');
    if (seen.has(dedupeKey)) return;
    seen.add(dedupeKey);
    conflicts.push({ ...entry, id: `c${conflicts.length + 1}`, dedupeKey });
  };

  // 1. Resource-mediated contention: exclusive access clashes with any other
  //    access on the same resource; shared + shared is allowed.
  const linksByResource = taskResourceLinks(state);
  for (const [resourceId, links] of linksByResource) {
    for (let i = 0; i < links.length; i += 1) {
      for (let j = i + 1; j < links.length; j += 1) {
        const left = links[i];
        const right = links[j];
        if (left.kind === 'share' && right.kind === 'share') continue;
        const windowA = desired.get(left.taskId);
        const windowB = desired.get(right.taskId);
        if (!windowA || !windowB) continue;
        if (!intervalsOverlap(windowA.start, windowA.end, windowB.start, windowB.end)) {
          continue;
        }
        pushConflict({
          type: 'resource',
          severity: 'conflict',
          taskA: left.taskId,
          taskB: right.taskId,
          resourceId,
          path: {
            nodes: [left.taskId, resourceId, right.taskId],
            edges: [left.edgeId, right.edgeId],
          },
        });
      }
    }
  }

  // 2. Mutex edges: overlapping desired windows, plus redundancy warnings when
  //    the same pair already contends through a resource path.
  for (const edge of state.edges) {
    if (edge.kind !== 'mutex') continue;
    const sourceNode = getNode(state, edge.source);
    const targetNode = getNode(state, edge.target);
    const mutexTasks = [sourceNode, targetNode].filter((node) => node?.kind === 'task');
    if (mutexTasks.length !== 2) continue;
    const [taskA, taskB] = mutexTasks;
    const windowA = desired.get(taskA.id);
    const windowB = desired.get(taskB.id);
    if (windowA && windowB && intervalsOverlap(
      windowA.start, windowA.end, windowB.start, windowB.end,
    )) {
      pushConflict({
        type: 'mutex',
        severity: 'conflict',
        taskA: taskA.id,
        taskB: taskB.id,
        path: { nodes: [taskA.id, taskB.id], edges: [edge.id] },
      });
    }
    const resourcePath = findPath(state, taskA.id, taskB.id, RESOURCE_EDGE_KINDS);
    if (resourcePath) {
      pushConflict({
        type: 'redundant-mutex',
        severity: 'warning',
        taskA: taskA.id,
        taskB: taskB.id,
        path: resourcePath,
        mutexEdgeId: edge.id,
      });
    }
  }

  return conflicts;
}

// Build the undirected "cannot run at the same time" graph between tasks.
export function buildContentionGraph(state) {
  const contention = new Map();
  for (const node of state.nodes) {
    if (node.kind === 'task') contention.set(node.id, new Set());
  }
  const linksByResource = taskResourceLinks(state);
  for (const links of linksByResource.values()) {
    for (let i = 0; i < links.length; i += 1) {
      for (let j = i + 1; j < links.length; j += 1) {
        if (links[i].kind === 'share' && links[j].kind === 'share') continue;
        contention.get(links[i].taskId)?.add(links[j].taskId);
        contention.get(links[j].taskId)?.add(links[i].taskId);
      }
    }
  }
  for (const edge of state.edges) {
    if (edge.kind !== 'mutex') continue;
    contention.get(edge.source)?.add(edge.target);
    contention.get(edge.target)?.add(edge.source);
  }
  return contention;
}

// Priority-ordered list scheduling: every task starts at the earliest time
// that respects its release time and every already-placed contending task.
export function scheduleTasks(state) {
  const tasks = state.nodes
    .filter((node) => node.kind === 'task')
    .sort((a, b) => {
      const priorityDelta = (Number(a.priority) || 0) - (Number(b.priority) || 0);
      if (priorityDelta !== 0) return priorityDelta;
      return a.id.localeCompare(b.id, undefined, { numeric: true });
    });
  const contention = buildContentionGraph(state);
  const windows = new Map();
  for (const task of tasks) {
    const release = Number(task.release) || 0;
    const duration = Math.max(0, Number(task.duration) || 0);
    let start = release;
    for (const neighborId of contention.get(task.id) || []) {
      const neighborWindow = windows.get(neighborId);
      if (neighborWindow) start = Math.max(start, neighborWindow.end);
    }
    windows.set(task.id, { start, end: start + duration });
  }
  const order = [...windows.entries()]
    .sort((a, b) => {
      if (a[1].start !== b[1].start) return a[1].start - b[1].start;
      const nodeA = getNode(state, a[0]);
      const nodeB = getNode(state, b[0]);
      return (nodeA?.priority || 0) - (nodeB?.priority || 0);
    })
    .map(([taskId]) => taskId);
  const makespan = Math.max(0, ...[...windows.values()].map((window) => window.end));
  return { windows, order, makespan };
}

export function analyze(state) {
  const desired = computeDesiredWindows(state);
  const conflicts = detectConflicts(state);
  const schedule = scheduleTasks(state);
  return { desired, conflicts, schedule };
}
