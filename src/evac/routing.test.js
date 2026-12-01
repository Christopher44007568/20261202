import { describe, expect, it } from 'vitest';
import { makeEdge, makeNode } from './model.js';
import { planEvacuation } from './routing.js';

function graph(nodes, edges) {
  return {
    nodes: nodes.map((node) => makeNode(node)),
    edges: edges.map((edge) => makeEdge(edge)),
    version: 0,
  };
}

const rooms = () => [
  { id: 'A', type: 'room', label: 'A', x: 0, y: 0, occupants: 10 },
  { id: 'B', type: 'corridor', label: 'B', x: 100, y: 0, occupants: 0 },
  { id: 'E', type: 'exit', label: 'E', x: 200, y: 0, occupants: 0 },
];

describe('planEvacuation', () => {
  it('双向边时返回最近出口的合法路径', () => {
    const g = graph(rooms(), [
      { id: 'e1', from: 'A', to: 'B', capacity: 20, directed: false },
      { id: 'e2', from: 'B', to: 'E', capacity: 20, directed: false },
    ]);
    const result = planEvacuation(g, 'A');
    expect(result.status).toBe('ok');
    expect(result.nodeIds).toEqual(['A', 'B', 'E']);
    expect(result.bottleneckEdgeIds).toEqual([]);
  });

  it('容量低于房间人数时标记容量不足并指出瓶颈边', () => {
    const g = graph(rooms(), [
      { id: 'e1', from: 'A', to: 'B', capacity: 5, directed: false },
      { id: 'e2', from: 'B', to: 'E', capacity: 20, directed: false },
    ]);
    const result = planEvacuation(g, 'A');
    expect(result.status).toBe('capacity_insufficient');
    expect(result.bottleneckEdgeIds).toEqual(['e1']);
    expect(result.nodeIds).toEqual(['A', 'B', 'E']);
  });

  it('单向边方向不允许通行时判定不可达，与容量不足明确区分', () => {
    const g = graph(rooms(), [
      // 只能 B -> A，A 没有任何出边
      { id: 'e1', from: 'B', to: 'A', capacity: 99, directed: true },
      { id: 'e2', from: 'B', to: 'E', capacity: 99, directed: false },
    ]);
    const result = planEvacuation(g, 'A');
    expect(result.status).toBe('unreachable');
    expect(result.edgeIds).toBeUndefined();
  });

  it('存在多个出口时选择距离最近的出口', () => {
    const nodes = [
      ...rooms(),
      { id: 'E2', type: 'exit', label: 'E2', x: 100, y: 60, occupants: 0 },
    ];
    const g = graph(nodes, [
      { id: 'e1', from: 'A', to: 'B', capacity: 20, directed: false },
      { id: 'e2', from: 'B', to: 'E', capacity: 20, directed: false },
      { id: 'e3', from: 'B', to: 'E2', capacity: 20, directed: false },
    ]);
    const result = planEvacuation(g, 'A');
    expect(result.status).toBe('ok');
    expect(result.exitId).toBe('E2');
  });

  it('容量不足的最近出口不会被误判为不可达', () => {
    const g = graph(rooms(), [
      { id: 'e1', from: 'A', to: 'B', capacity: 1, directed: false },
      { id: 'e2', from: 'B', to: 'E', capacity: 1, directed: false },
    ]);
    const result = planEvacuation(g, 'A');
    expect(['unreachable', 'ok']).not.toContain(result.status);
    expect(result.status).toBe('capacity_insufficient');
  });

  it('出口节点自身返回零步合法路径', () => {
    const g = graph(rooms(), []);
    const result = planEvacuation(g, 'E');
    expect(result.status).toBe('ok');
    expect(result.nodeIds).toEqual(['E']);
  });

  it('不存在的起始节点返回 invalid', () => {
    const g = graph(rooms(), []);
    expect(planEvacuation(g, 'GHOST').status).toBe('invalid');
  });

  it('修改单向边方向后沿新方向才能规划出路径', () => {
    const g = graph(rooms(), [
      { id: 'e1', from: 'B', to: 'A', capacity: 99, directed: true },
      { id: 'e2', from: 'B', to: 'E', capacity: 99, directed: false },
    ]);
    expect(planEvacuation(g, 'A').status).toBe('unreachable');
    // 翻转方向：A -> B 允许通行
    g.edges[0].from = 'A';
    g.edges[0].to = 'B';
    const after = planEvacuation(g, 'A');
    expect(after.status).toBe('ok');
    expect(after.nodeIds).toEqual(['A', 'B', 'E']);
  });
});
