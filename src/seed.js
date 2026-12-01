// Built-in test dataset: 6 tasks, 2 resources and a pre-existing mutex edge.
export function createSeedState() {
  return {
    version: 1,
    idCounter: { node: 6, edge: 10 },
    nodes: [
      { id: 'T1', kind: 'task', name: '任务 T1', release: 0, duration: 3, priority: 10, x: 150, y: 60 },
      { id: 'T2', kind: 'task', name: '任务 T2', release: 2, duration: 5, priority: 20, x: 150, y: 190 },
      { id: 'T3', kind: 'task', name: '任务 T3', release: 4, duration: 5, priority: 30, x: 150, y: 320 },
      { id: 'T4', kind: 'task', name: '任务 T4', release: 6, duration: 3, priority: 40, x: 150, y: 445 },
      { id: 'T5', kind: 'task', name: '任务 T5', release: 8, duration: 3, priority: 30, x: 430, y: 110 },
      { id: 'T6', kind: 'task', name: '任务 T6', release: 7, duration: 2, priority: 40, x: 430, y: 430 },
      { id: 'R1', kind: 'resource', name: '资源 R1', x: 730, y: 140 },
      { id: 'R2', kind: 'resource', name: '资源 R2', x: 730, y: 370 },
    ],
    edges: [
      { id: 'E1', source: 'T1', target: 'R1', kind: 'exclusive' },
      { id: 'E2', source: 'T2', target: 'R1', kind: 'exclusive' },
      { id: 'E3', source: 'T2', target: 'R2', kind: 'exclusive' },
      { id: 'E4', source: 'T3', target: 'R2', kind: 'exclusive' },
      { id: 'E5', source: 'T4', target: 'R2', kind: 'share' },
      { id: 'E6', source: 'T5', target: 'R1', kind: 'exclusive' },
      { id: 'E7', source: 'T6', target: 'R2', kind: 'share' },
      { id: 'E8', source: 'T5', target: 'T6', kind: 'mutex' },
    ],
  };
}

// A second dataset used to verify that saved test data round-trips.
export function createMiniState() {
  return {
    version: 1,
    idCounter: { node: 2, edge: 2 },
    nodes: [
      { id: 'T1', kind: 'task', name: '任务 T1', release: 0, duration: 2, priority: 10, x: 120, y: 100 },
      { id: 'T2', kind: 'task', name: '任务 T2', release: 1, duration: 2, priority: 20, x: 120, y: 300 },
      { id: 'R1', kind: 'resource', name: '资源 R1', x: 620, y: 200 },
    ],
    edges: [
      { id: 'E1', source: 'T1', target: 'R1', kind: 'exclusive' },
      { id: 'E2', source: 'T2', target: 'R1', kind: 'exclusive' },
    ],
  };
}
