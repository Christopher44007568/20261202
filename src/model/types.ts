/** 零件安装方向 */
export type Direction = 'top' | 'bottom' | 'left' | 'right' | 'front' | 'back';

export const DIRECTION_LABELS: Record<Direction, string> = {
  top: '向上',
  bottom: '向下',
  left: '向左',
  right: '向右',
  front: '向前',
  back: '向后',
};

export const DIRECTIONS: Direction[] = ['top', 'bottom', 'left', 'right', 'front', 'back'];

/** 零件节点：编号、安装方向、所需工具均为前端管理的状态 */
export interface PartNode {
  id: string;
  /** 零件编号，如 P-001 */
  label: string;
  /** 零件名称（可选） */
  name: string;
  x: number;
  y: number;
  direction: Direction;
  /** 所需工具；空字符串表示徒手装配 */
  tool: string;
  /** 所属子装配 id */
  groupId: string | null;
}

/** 依赖边：from 必须先于 to 完成 */
export interface DependencyEdge {
  id: string;
  from: string;
  to: string;
}

/** 子装配（分组） */
export interface SubAssembly {
  id: string;
  name: string;
}

export interface EditorState {
  nodes: PartNode[];
  edges: DependencyEdge[];
  groups: SubAssembly[];
}

/** 顺序预览中的单个零件条目 */
export interface SequenceEntry {
  nodeId: string;
  label: string;
  name: string;
  tool: string;
  direction: Direction;
  groupId: string | null;
  groupName: string | null;
}

/** 顺序预览的一个步骤：同一层零件互不依赖，可并行装配 */
export interface SequenceStep {
  index: number;
  entries: SequenceEntry[];
}

export interface SequencePreview {
  steps: SequenceStep[];
  /** 扁平化的装配顺序，子装配成员尽量连续成块 */
  order: SequenceEntry[];
  /** 拓扑合法时为 true */
  ok: boolean;
  /** 出现环时给出环上的节点 id */
  cycleNodeIds: string[];
}

/** 工具冲突：两个无先后依赖的零件争抢同一工具 */
export interface ToolConflict {
  tool: string;
  a: string;
  b: string;
  sameGroup: boolean;
  groupName: string | null;
}
