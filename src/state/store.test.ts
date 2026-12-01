// @vitest-environment happy-dom
import { afterEach, describe, expect, it } from 'vitest';
import { AssemblyStore } from './store';
import { findDanglingEdges } from '../model/graph';

describe('AssemblyStore 状态容器', () => {
  afterEach(() => localStorage.clear());

  it('分组后再拆分，依赖边始终完整且内部顺序不变', () => {
    const store = new AssemblyStore();
    const initialOrder = store.snapshot().preview.order.map((entry) => entry.nodeId);

    store.setSelection(['n4', 'n5']);
    const result = store.groupSelected('盖板组件');
    expect(result.ok).toBe(true);
    expect(findDanglingEdges(store.state)).toHaveLength(0);

    const groupId = store.state.groups[0].id;
    const groupedOrder = store.snapshot().preview.order.map((entry) => entry.nodeId);
    expect(groupedOrder.filter((id) => ['n4', 'n5'].includes(id))).toEqual(
      initialOrder.filter((id) => ['n4', 'n5'].includes(id)),
    );

    store.ungroup(groupId);
    expect(store.state.groups).toHaveLength(0);
    expect(findDanglingEdges(store.state)).toHaveLength(0);
    expect(store.state.edges).toHaveLength(6);
  });

  it('删除零件时同步清理关联边，杜绝悬空依赖', () => {
    const store = new AssemblyStore();
    store.deleteNodes(['n2']);
    expect(findDanglingEdges(store.state)).toHaveLength(0);
    expect(store.state.edges.some((edge) => edge.from === 'n2' || edge.to === 'n2')).toBe(false);
  });

  it('拒绝成环连线', () => {
    const store = new AssemblyStore();
    expect(store.addEdge('n6', 'n1').ok).toBe(false);
    expect(store.state.edges).toHaveLength(6);
  });

  it('状态写入 localStorage 并可重新载入', () => {
    const store = new AssemblyStore();
    store.addNode({ label: 'P-999' });
    const reloaded = new AssemblyStore();
    expect(reloaded.state.nodes.some((node) => node.label === 'P-999')).toBe(true);
  });
});
