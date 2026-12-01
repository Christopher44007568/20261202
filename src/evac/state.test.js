import { describe, expect, it } from 'vitest';
import { makeEdge, makeNode } from './model.js';
import { planEvacuation } from './routing.js';

// 复刻编辑器中的失效判定：结果版本必须与当前图版本一致，否则视为过期
function isStale(planner, graphVersion) {
  return Boolean(planner.result) && planner.resultVersion !== graphVersion;
}

function makeFixture() {
  return {
    version: 1,
    nodes: [
      makeNode({ id: 'R', type: 'room', label: '房间', x: 0, y: 0, occupants: 10 }),
      makeNode({ id: 'C', type: 'corridor', label: '走廊', x: 100, y: 0 }),
      makeNode({ id: 'E', type: 'exit', label: '出口', x: 200, y: 0 }),
    ],
    edges: [
      makeEdge({ id: 'e1', from: 'R', to: 'C', capacity: 20, directed: true }),
      makeEdge({ id: 'e2', from: 'C', to: 'E', capacity: 20, directed: false }),
    ],
  };
}

describe('规划结果失效机制', () => {
  it('图版本提升后，已有搜索结果立即标记为过期', () => {
    const graph = makeFixture();
    const planner = {
      sourceId: 'R',
      result: planEvacuation(graph, 'R'),
      resultVersion: graph.version,
    };
    expect(planner.result.status).toBe('ok');
    expect(isStale(planner, graph.version)).toBe(false);

    // 用户翻转单向边方向（R->C 变为 C->R），编辑器会提升版本号
    graph.edges[0] = { ...graph.edges[0], from: 'C', to: 'R' };
    graph.version += 1;

    expect(isStale(planner, graph.version)).toBe(true);
  });

  it('过期结果不会被当作当前路径：重新规划前房间已不可达', () => {
    const graph = makeFixture();
    const oldPlanner = {
      sourceId: 'R',
      result: planEvacuation(graph, 'R'),
      resultVersion: graph.version,
    };
    graph.edges[0] = { ...graph.edges[0], from: 'C', to: 'R' };
    graph.version += 1;

    // 旧结果仍记录着 R-C-E，但 UI 只允许以过期样式展示，且必须重新规划
    expect(isStale(oldPlanner, graph.version)).toBe(true);
    const fresh = planEvacuation(graph, 'R');
    expect(fresh.status).toBe('unreachable');
    expect(fresh.edgeIds).toBeUndefined();
  });

  it('容量修改同样使旧结果过期，重新规划后状态切换为容量不足', () => {
    const graph = makeFixture();
    const planner = {
      sourceId: 'R',
      result: planEvacuation(graph, 'R'),
      resultVersion: graph.version,
    };
    graph.edges[0] = { ...graph.edges[0], capacity: 2 };
    graph.version += 1;
    expect(isStale(planner, graph.version)).toBe(true);
    expect(planEvacuation(graph, 'R').status).toBe('capacity_insufficient');
  });
});
