export type NodeKind = "fonds" | "series" | "item";

export const KIND_LABEL: Record<NodeKind, string> = {
  fonds: "卷宗",
  series: "案卷",
  item: "文件",
};

/** 层级允许关系：卷宗 > 案卷 > 文件 */
export const KIND_DEPTH: Record<NodeKind, number> = {
  fonds: 0,
  series: 1,
  item: 2,
};

export interface ArchiveNode {
  id: string;
  kind: NodeKind;
  /** 档号编号，同一父节点下必须唯一 */
  code: string;
  title: string;
  /**
   * 引用清单：指向其他节点的“编号路径”，如 "ZJ-01/AJ-02"。
   * 节点移动后路径可能失效，由校验器实时检测。
   */
  refs: string[];
}

/** 不可变的节点资料 + 可变的层级位置，分开存储便于撤销 */
export interface Placement {
  parentId: string | null;
  index: number;
}

export interface HierarchyState {
  /** id -> 位置 */
  placement: Record<string, Placement>;
  /** parentId("root" 表示顶层) -> 有序子节点 id 列表 */
  children: Record<string, string[]>;
  /** 展开状态 */
  expanded: string[];
}

export interface MoveOp {
  nodeId: string;
  /** 目标父节点，null 表示提升到顶层（仅卷宗允许） */
  targetParentId: string | null;
  /** 目标位置索引；-1 表示追加到末尾 */
  targetIndex: number;
}

export type IssueLevel = "error" | "warning";

export interface Issue {
  level: IssueLevel;
  kind: "duplicate-code" | "broken-ref" | "empty-branch";
  message: string;
  nodeIds: string[];
}

export interface MoveCheck {
  ok: boolean;
  reason?: string;
}

export interface RefEntry {
  fromId: string;
  path: string;
  resolvedId: string | null;
}
