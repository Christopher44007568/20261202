import { describe, expect, it } from 'vitest';
import { findElementaryCycles, nodesInAnyCycle } from './cycles';
import { GraphStore, validateGraph } from './store';
import type { Graph } from './types';

const node = (id: string, layer: number) => ({
  id,
  label: id,
  owner: '',
  completionCondition: '',
  layer,
  x: 0,
  y: 0,
});

const edge = (id: string, from: string, to: string) => ({ id, from, to });

describe('环检测', () => {
  it('准确列出多个相互独立环的全部参与节点', () => {
    // 环1: A→B→A；环2: C→D→E→C；F、G 不在任何环上
    const nodes = ['A', 'B', 'C', 'D', 'E', 'F', 'G'];
    const edges = [
      edge('e1', 'A', 'B'),
      edge('e2', 'B', 'A'),
      edge('e3', 'C', 'D'),
      edge('e4', 'D', 'E'),
      edge('e5', 'E', 'C'),
      edge('e6', 'F', 'A'),
      edge('e7', 'E', 'G'),
    ];
    const cycles = findElementaryCycles(nodes, edges);
    expect(cycles).toHaveLength(2);
    const asSets = cycles.map((c) => new Set(c));
    expect(asSets).toContainEqual(new Set(['A', 'B']));
    expect(asSets).toContainEqual(new Set(['C', 'D', 'E']));
    expect([...nodesInAnyCycle(nodes, edges)].sort()).toEqual(['A', 'B', 'C', 'D', 'E']);
  });

  it('识别共享节点的多个基本环（8 字形）', () => {
    // A→B→A 与 A→C→A 共享节点 A
    const nodes = ['A', 'B', 'C'];
    const edges = [edge('e1', 'A', 'B'), edge('e2', 'B', 'A'), edge('e3', 'A', 'C'), edge('e4', 'C', 'A')];
    const cycles = findElementaryCycles(nodes, edges);
    expect(cycles).toHaveLength(2);
    expect([...nodesInAnyCycle(nodes, edges)].sort()).toEqual(['A', 'B', 'C']);
  });

  it('识别嵌套环中的全部基本环', () => {
    // A→B→C→A 与 A→C→A（由 A→C 捷径产生）
    const nodes = ['A', 'B', 'C'];
    const edges = [edge('e1', 'A', 'B'), edge('e2', 'B', 'C'), edge('e3', 'C', 'A'), edge('e4', 'A', 'C')];
    const cycles = findElementaryCycles(nodes, edges);
    expect(cycles).toHaveLength(2);
    expect([...nodesInAnyCycle(nodes, edges)].sort()).toEqual(['A', 'B', 'C']);
  });

  it('无环图返回空结果', () => {
    const nodes = ['A', 'B', 'C'];
    const edges = [edge('e1', 'A', 'B'), edge('e2', 'B', 'C')];
    expect(findElementaryCycles(nodes, edges)).toHaveLength(0);
    expect(nodesInAnyCycle(nodes, edges).size).toBe(0);
  });
});

describe('事务提交与校验', () => {
  const baseGraph = (): Graph => ({
    nodes: [node('A', 0), node('B', 1), node('C', 2), node('D', 2)],
    edges: [edge('e1', 'A', 'B')],
  });

  it('合法批量连线作为单条历史写入', () => {
    const store = new GraphStore(baseGraph());
    const result = store.commit([
      { kind: 'add', edge: edge('e2', 'B', 'C') },
      { kind: 'add', edge: edge('e3', 'B', 'D') },
    ]);
    expect(result.ok).toBe(true);
    expect(store.getGraph().edges).toHaveLength(3);
    expect(store.getHistory()).toHaveLength(1);
  });

  it('成环事务被整体拒绝，图与历史均不变', () => {
    const store = new GraphStore(baseGraph());
    // B→C 合法，但 C→A 会构成 A→B→C→A 的环（且违反层级）
    const result = store.commit([
      { kind: 'add', edge: edge('e2', 'B', 'C') },
      { kind: 'add', edge: edge('e3', 'C', 'A') },
    ]);
    expect(result.ok).toBe(false);
    if (!result.ok) {
      const codes = result.issues.map((i) => i.code);
      expect(codes).toContain('cycle');
      expect(codes).toContain('layer');
      const cycleIssue = result.issues.find((i) => i.code === 'cycle');
      expect(cycleIssue?.cycleNodes?.sort()).toEqual(['A', 'B', 'C']);
    }
    expect(store.getGraph().edges).toHaveLength(1);
    expect(store.getHistory()).toHaveLength(0);
  });

  it('层级违规被拒绝：前置依赖必须位于更早层级', () => {
    const store = new GraphStore(baseGraph());
    const result = store.commit([{ kind: 'add', edge: edge('e2', 'C', 'B') }]);
    expect(result.ok).toBe(false);
    if (!result.ok) expect(result.issues[0].code).toBe('layer');
    expect(store.getGraph().edges).toHaveLength(1);
  });

  it('移动连线同样触发校验', () => {
    const store = new GraphStore(baseGraph());
    const bad = store.commit([{ kind: 'move', edgeId: 'e1', from: 'B', to: 'A' }]);
    expect(bad.ok).toBe(false);
    const good = store.commit([{ kind: 'move', edgeId: 'e1', from: 'A', to: 'C' }]);
    expect(good.ok).toBe(true);
    expect(store.getGraph().edges[0]).toMatchObject({ from: 'A', to: 'C' });
  });

  it('撤销一次批量连线后图结构和历史长度恢复原状', () => {
    const store = new GraphStore(baseGraph());
    const before = JSON.stringify(store.getGraph());
    store.commit([
      { kind: 'add', edge: edge('e2', 'B', 'C') },
      { kind: 'add', edge: edge('e3', 'B', 'D') },
      { kind: 'remove', edgeId: 'e1' },
    ]);
    expect(store.getHistory()).toHaveLength(1);
    const undone = store.undo();
    expect(undone).not.toBeNull();
    expect(store.getHistory()).toHaveLength(0);
    expect(JSON.stringify(store.getGraph())).toBe(before);
  });

  it('撤销移动连线恢复原端点', () => {
    const store = new GraphStore(baseGraph());
    store.commit([{ kind: 'move', edgeId: 'e1', from: 'A', to: 'D' }]);
    store.undo();
    expect(store.getGraph().edges[0]).toMatchObject({ id: 'e1', from: 'A', to: 'B' });
    expect(store.getHistory()).toHaveLength(0);
  });

  it('validateGraph 报告重复边与自环', () => {
    const g: Graph = {
      nodes: [node('A', 0), node('B', 1)],
      edges: [edge('e1', 'A', 'B'), edge('e2', 'A', 'B'), edge('e3', 'A', 'A')],
    };
    const codes = validateGraph(g).map((i) => i.code);
    expect(codes).toContain('duplicate');
    expect(codes).toContain('self-loop');
  });
});
