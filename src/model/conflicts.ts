import { areOrdered } from './graph';
import type { EditorState, ToolConflict } from './types';

/**
 * 工具冲突检查：
 * 两个零件需要同一把工具、且彼此不存在任何方向的先后依赖路径
 * （即可能在同一并行阶段争抢工具），判定为冲突。
 * 同时标记冲突是否发生在同一子装配内部。
 */
export function findToolConflicts(state: EditorState): ToolConflict[] {
  const conflicts: ToolConflict[] = [];
  const byTool = new Map<string, typeof state.nodes>();
  for (const node of state.nodes) {
    const tool = node.tool.trim();
    if (!tool) continue;
    const list = byTool.get(tool);
    if (list) list.push(node);
    else byTool.set(tool, [node]);
  }

  for (const [tool, nodes] of byTool) {
    for (let i = 0; i < nodes.length; i += 1) {
      for (let j = i + 1; j < nodes.length; j += 1) {
        const a = nodes[i];
        const b = nodes[j];
        if (areOrdered(state.edges, a.id, b.id)) continue;
        const sameGroup = a.groupId !== null && a.groupId === b.groupId;
        const groupName = sameGroup
          ? state.groups.find((group) => group.id === a.groupId)?.name ?? null
          : null;
        conflicts.push({ tool, a: a.id, b: b.id, sameGroup, groupName });
      }
    }
  }
  return conflicts;
}
