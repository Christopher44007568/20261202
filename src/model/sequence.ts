import { buildAdjacency, kahnLevels } from './graph';
import type {
  EditorState,
  PartNode,
  SequenceEntry,
  SequencePreview,
  SequenceStep,
} from './types';

function toEntry(node: PartNode, state: EditorState): SequenceEntry {
  const groupName = node.groupId ? state.groups.find((group) => group.id === node.groupId)?.name ?? null : null;
  return {
    nodeId: node.id,
    label: node.label,
    name: node.name,
    tool: node.tool,
    direction: node.direction,
    groupId: node.groupId,
    groupName,
  };
}

const byLabel = (a: PartNode, b: PartNode) => a.label.localeCompare(b.label, 'zh-Hans-CN', { numeric: true });

/**
 * 扁平化拓扑排序：
 * - 始终从“前驱已全部完成”的零件中选择，保证依赖关系；
 * - 一旦开始输出某个子装配的成员，优先继续输出该组中就绪的成员，
 *   使组内相对顺序保持不变且尽量连续成块；
 * - 若组内成员被外部依赖暂时阻塞，则先装配其他就绪零件。
 */
export function flattenOrder(state: EditorState): SequenceEntry[] {
  const nodeById = new Map(state.nodes.map((node) => [node.id, node]));
  const { in: inn, out } = buildAdjacency(state.edges);
  const indegree = new Map<string, number>(state.nodes.map((node) => [node.id, inn.get(node.id)?.length ?? 0]));
  const remainingInGroup = new Map<string, number>();
  for (const node of state.nodes) {
    if (node.groupId) remainingInGroup.set(node.groupId, (remainingInGroup.get(node.groupId) ?? 0) + 1);
  }

  let available = state.nodes.filter((node) => (indegree.get(node.id) ?? 0) === 0).sort(byLabel);
  const order: SequenceEntry[] = [];
  let openGroup: string | null = null;

  while (available.length > 0) {
    let index: number = openGroup ? available.findIndex((node) => node.groupId === openGroup) : -1;
    if (index === -1) {
      openGroup = null;
      const grouped = available.find((node) => node.groupId !== null);
      index = grouped ? available.indexOf(grouped) : 0;
    }
    const [current]: PartNode[] = available.splice(index, 1);
    order.push(toEntry(current, state));

    if (current.groupId) {
      const left: number = (remainingInGroup.get(current.groupId) ?? 1) - 1;
      remainingInGroup.set(current.groupId, left);
      openGroup = left > 0 ? current.groupId : null;
    }

    for (const successorId of out.get(current.id) ?? []) {
      const degree = (indegree.get(successorId) ?? 0) - 1;
      indegree.set(successorId, degree);
      if (degree === 0) {
        const successor = nodeById.get(successorId);
        if (successor) {
          available.push(successor);
          available.sort(byLabel);
        }
      }
    }
  }

  return order;
}

export function buildSequencePreview(state: EditorState): SequencePreview {
  const nodeIds = state.nodes.map((node) => node.id);
  const { levels, cycleNodeIds } = kahnLevels(nodeIds, state.edges);
  const nodeById = new Map(state.nodes.map((node) => [node.id, node]));

  const steps: SequenceStep[] = levels.map((level, levelIndex) => ({
    index: levelIndex + 1,
    entries: level
      .map((id) => nodeById.get(id))
      .filter((node): node is PartNode => Boolean(node))
      .sort(byLabel)
      .map((node) => toEntry(node, state)),
  }));

  const ok = cycleNodeIds.length === 0;
  return { steps, order: ok ? flattenOrder(state) : [], ok, cycleNodeIds };
}
