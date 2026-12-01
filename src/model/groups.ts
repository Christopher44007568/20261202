import { assertEdgesIntact, reachableFrom } from './graph';
import type { EditorState, SubAssembly } from './types';

export class GroupError extends Error {}

let groupSeq = 0;

export function createGroupId(existing: SubAssembly[]): string {
  let id = '';
  do {
    groupSeq += 1;
    id = `g-${groupSeq}-${Date.now().toString(36)}`;
  } while (existing.some((group) => group.id === id));
  return id;
}

/**
 * 将若干零件组合为一个子装配。
 *
 * 不变量：
 * 1. 仅允许尚未分组的零件参与；
 * 2. 分组本身不改动任何依赖边，节点 id 保持稳定，因此组内相对顺序完全不变；
 * 3. 选中集合必须关于依赖关系“凸”：若 a、b 在组内且存在路径 a -> ... -> b，
 *    路径上的所有节点都必须在组内，否则子装配无法作为连续装配块存在；
 * 4. 操作后执行边完整性守卫，杜绝悬空依赖边。
 */
export function groupNodes(state: EditorState, nodeIds: string[], name: string): EditorState {
  const uniqueIds = [...new Set(nodeIds)];
  if (uniqueIds.length < 1) throw new GroupError('至少选择一个零件才能建立子装配');

  const selected = state.nodes.filter((node) => uniqueIds.includes(node.id));
  if (selected.length !== uniqueIds.length) {
    throw new GroupError('选择集合中包含不存在的零件');
  }
  if (selected.some((node) => node.groupId !== null)) {
    throw new GroupError('已属于其他子装配的零件不能再次分组');
  }

  const selectedSet = new Set(uniqueIds);

  // 凸包检查：任意两个选中节点若存在依赖路径，路径上的全部节点都必须在选中集合内。
  for (const source of uniqueIds) {
    const reachable = reachableFrom(state.edges, source);
    for (const target of uniqueIds) {
      if (source === target || !reachable.has(target)) continue;
      for (const intermediate of reachable) {
        if (intermediate !== source && intermediate !== target && !selectedSet.has(intermediate)) {
          const outside = state.nodes.find((node) => node.id === intermediate);
          throw new GroupError(
            `依赖路径上的零件 ${outside?.label ?? intermediate} 不在选择集合内，无法构成连续子装配`,
          );
        }
      }
    }
  }

  const group: SubAssembly = { id: createGroupId(state.groups), name: name.trim() || '新建子装配' };
  const next: EditorState = {
    groups: [...state.groups, group],
    edges: state.edges.map((edge) => ({ ...edge })),
    nodes: state.nodes.map((node) =>
      selectedSet.has(node.id) ? { ...node, groupId: group.id } : { ...node },
    ),
  };
  assertEdgesIntact(next);
  return next;
}

/**
 * 拆分子装配：解除组内零件的 groupId 并删除分组记录。
 * 依赖边全部以零件 id 为端点，拆分不删除任何零件，因此边永远不会悬空；
 * 仍统一执行边完整性守卫以强制该不变量。
 */
export function ungroup(state: EditorState, groupId: string): EditorState {
  if (!state.groups.some((group) => group.id === groupId)) {
    throw new GroupError('待拆分的子装配不存在');
  }
  const next: EditorState = {
    groups: state.groups.filter((group) => group.id !== groupId),
    edges: state.edges.map((edge) => ({ ...edge })),
    nodes: state.nodes.map((node) =>
      node.groupId === groupId ? { ...node, groupId: null } : { ...node },
    ),
  };
  assertEdgesIntact(next);
  return next;
}
