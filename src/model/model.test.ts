import { describe, expect, it } from 'vitest';
import { findToolConflicts } from './conflicts';
import { findDanglingEdges, wouldCreateCycle } from './graph';
import { GroupError, groupNodes, ungroup } from './groups';
import { buildSequencePreview } from './sequence';
import type { EditorState } from './types';

function makeState(): EditorState {
  return {
    groups: [],
    nodes: [
      { id: 'n1', label: 'P-001', name: 'A', x: 0, y: 0, direction: 'top', tool: '扳手', groupId: null },
      { id: 'n2', label: 'P-002', name: 'B', x: 0, y: 0, direction: 'top', tool: '扳手', groupId: null },
      { id: 'n3', label: 'P-003', name: 'C', x: 0, y: 0, direction: 'top', tool: '螺丝刀', groupId: null },
      { id: 'n4', label: 'P-004', name: 'D', x: 0, y: 0, direction: 'top', tool: '螺丝刀', groupId: null },
    ],
    edges: [
      { id: 'e1', from: 'n1', to: 'n2' },
      { id: 'e2', from: 'n1', to: 'n3' },
      { id: 'e3', from: 'n2', to: 'n4' },
      { id: 'e4', from: 'n3', to: 'n4' },
    ],
  };
}

describe('子装配分组', () => {
  it('分组后内部零件的相对顺序保持不变', () => {
    const state = makeState();
    const before = buildSequencePreview(state).order.map((entry) => entry.nodeId);

    const grouped = groupNodes(state, ['n2', 'n4'], '子装配X');
    const groupId = grouped.groups[0].id;
    expect(grouped.nodes.filter((node) => node.groupId === groupId).map((node) => node.id)).toEqual(['n2', 'n4']);

    const after = buildSequencePreview(grouped);
    expect(after.ok).toBe(true);
    const groupedOrder = after.order.map((entry) => entry.nodeId);
    expect(groupedOrder.filter((id) => ['n2', 'n4'].includes(id))).toEqual(['n2', 'n4']);
    expect(groupedOrder).toEqual(before);
  });

  it('分组过程不新增、不删除任何依赖边', () => {
    const state = makeState();
    const grouped = groupNodes(state, ['n1', 'n2', 'n3', 'n4'], '整体装配');
    expect(grouped.edges.map((edge) => edge.id).sort()).toEqual(state.edges.map((edge) => edge.id).sort());
    expect(findDanglingEdges(grouped)).toHaveLength(0);
  });

  it('拒绝跨越中间依赖节点的非凸分组', () => {
    const state = makeState();
    expect(() => groupNodes(state, ['n1', 'n4'], '断裂分组')).toThrow(GroupError);
  });

  it('拒绝把已分组零件再次分组', () => {
    const state = makeState();
    const grouped = groupNodes(state, ['n3', 'n4'], '组1');
    expect(() => groupNodes(grouped, ['n2', 'n3'], '组2')).toThrow(GroupError);
  });
});

describe('拆分子装配', () => {
  it('拆分后所有依赖边仍然指向存在的节点，无悬空边', () => {
    const state = makeState();
    const grouped = groupNodes(state, ['n1', 'n2', 'n3', 'n4'], '整体装配');
    const groupId = grouped.groups[0].id;

    const split = ungroup(grouped, groupId);
    expect(split.groups).toHaveLength(0);
    expect(split.nodes.every((node) => node.groupId === null)).toBe(true);
    expect(findDanglingEdges(split)).toHaveLength(0);
    expect(split.edges).toHaveLength(state.edges.length);
  });

  it('拆分不存在的分组时抛错', () => {
    const state = makeState();
    expect(() => ungroup(state, 'missing')).toThrow(GroupError);
  });
});

describe('顺序预览', () => {
  it('按依赖关系分层并标注并行步骤', () => {
    const preview = buildSequencePreview(makeState());
    expect(preview.ok).toBe(true);
    expect(preview.steps.map((step) => step.entries.map((entry) => entry.nodeId))).toEqual([
      ['n1'],
      ['n2', 'n3'],
      ['n4'],
    ]);
  });

  it('检测环并返回环上节点', () => {
    const state = makeState();
    state.edges.push({ id: 'e5', from: 'n4', to: 'n1' });
    const preview = buildSequencePreview(state);
    expect(preview.ok).toBe(false);
    expect(preview.cycleNodeIds.length).toBeGreaterThan(0);
    expect(preview.order).toEqual([]);
  });
});

describe('工具冲突检查', () => {
  it('标记无先后依赖且共用工具的零件', () => {
    const conflicts = findToolConflicts(makeState());
    expect(conflicts).toHaveLength(0);

    const conflictState = makeState();
    conflictState.nodes = [
      { id: 'x1', label: 'X-001', name: '', x: 0, y: 0, direction: 'top', tool: '扭力扳手', groupId: null },
      { id: 'x2', label: 'X-002', name: '', x: 0, y: 0, direction: 'top', tool: '扭力扳手', groupId: null },
    ];
    conflictState.edges = [];
    const found = findToolConflicts(conflictState);
    expect(found).toHaveLength(1);
    expect(found[0].tool).toBe('扭力扳手');
  });

  it('存在先后依赖的零件使用同一工具不算冲突', () => {
    const state: EditorState = {
      groups: [],
      nodes: [
        { id: 'a', label: 'A', name: '', x: 0, y: 0, direction: 'top', tool: '焊枪', groupId: null },
        { id: 'b', label: 'B', name: '', x: 0, y: 0, direction: 'top', tool: '焊枪', groupId: null },
      ],
      edges: [{ id: 'e', from: 'a', to: 'b' }],
    };
    expect(findToolConflicts(state)).toHaveLength(0);
  });

  it('标记同一子装配内部的工具冲突', () => {
    const state: EditorState = {
      groups: [],
      nodes: [
        { id: 'g1', label: 'G-001', name: '', x: 0, y: 0, direction: 'top', tool: '卡簧钳', groupId: null },
        { id: 'g2', label: 'G-002', name: '', x: 0, y: 0, direction: 'top', tool: '卡簧钳', groupId: null },
      ],
      edges: [],
    };
    const grouped = groupNodes(state, ['g1', 'g2'], '并行组');
    const conflict = findToolConflicts(grouped)[0];
    expect(conflict).toBeDefined();
    expect(conflict.sameGroup).toBe(true);
    expect(conflict.groupName).toBe('并行组');
  });
});

describe('依赖边守卫', () => {
  it('拒绝自环、重复边和成环连线', () => {
    const state = makeState();
    expect(wouldCreateCycle(state.edges, 'n1', 'n1')).toBe(true);
    expect(wouldCreateCycle(state.edges, 'n1', 'n2')).toBe(true);
    expect(wouldCreateCycle(state.edges, 'n4', 'n1')).toBe(true);
    expect(wouldCreateCycle(state.edges, 'n2', 'n3')).toBe(false);
  });
});
