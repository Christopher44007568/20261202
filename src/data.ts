import type { ArchiveNode, HierarchyState } from "./types.js";

interface Seed {
  id: string;
  code: string;
  title: string;
  refs?: string[];
  children?: Seed[];
}

const TREE: Seed[] = [
  {
    id: "zj1",
    code: "ZJ-001",
    title: "2023 年度行政文书卷宗",
    children: [
      {
        id: "aj11",
        code: "AJ-101",
        title: "综合办公案卷",
        refs: ["ZJ-002/AJ-201"],
        children: [
          { id: "wj111", code: "WJ-1001", title: "年度工作计划", refs: ["ZJ-001/AJ-102/WJ-1004"] },
          { id: "wj112", code: "WJ-1002", title: "会议纪要汇编" },
          { id: "wj113", code: "WJ-1003", title: "印章使用登记表" },
        ],
      },
      {
        id: "aj12",
        code: "AJ-102",
        title: "人事管理案卷",
        children: [
          { id: "wj121", code: "WJ-1004", title: "干部任免通知", refs: ["ZJ-003/AJ-301"] },
          { id: "wj122", code: "WJ-1005", title: "考勤汇总表" },
        ],
      },
    ],
  },
  {
    id: "zj2",
    code: "ZJ-002",
    title: "2023 年度财务卷宗",
    children: [
      {
        id: "aj21",
        code: "AJ-201",
        title: "预算决算案卷",
        refs: ["ZJ-001/AJ-101/WJ-1001"],
        children: [
          { id: "wj211", code: "WJ-2001", title: "部门预算批复" },
          { id: "wj212", code: "WJ-2002", title: "决算报表" },
        ],
      },
      {
        id: "aj22",
        code: "AJ-202",
        title: "报销凭证案卷",
        children: [
          { id: "wj221", code: "WJ-2003", title: "差旅费报销单" },
        ],
      },
    ],
  },
  {
    id: "zj3",
    code: "ZJ-003",
    title: "2024 年度基建项目卷宗",
    children: [
      {
        id: "aj31",
        code: "AJ-301",
        title: "立项审批案卷",
        children: [
          { id: "wj311", code: "WJ-3001", title: "项目建议书", refs: ["ZJ-002/AJ-202/WJ-2003"] },
          { id: "wj312", code: "WJ-3002", title: "可行性研究报告" },
        ],
      },
      {
        id: "aj32",
        code: "AJ-302",
        title: "施工管理案卷",
        refs: ["ZJ-009/AJ-901"],
        children: [],
      },
    ],
  },
];

function build(): { nodes: Map<string, ArchiveNode>; state: HierarchyState } {
  const nodes = new Map<string, ArchiveNode>();
  const placement: HierarchyState["placement"] = {};
  const children: HierarchyState["children"] = { root: [] };
  const kinds = ["fonds", "series", "item"] as const;

  const walk = (seed: Seed, parentId: string | null, depth: number): void => {
    const kind = kinds[depth];
    if (!kind) throw new Error("样例数据层级过深");
    nodes.set(seed.id, {
      id: seed.id,
      kind,
      code: seed.code,
      title: seed.title,
      refs: seed.refs ? [...seed.refs] : [],
    });
    const key = parentId ?? "root";
    (children[key] ??= []).push(seed.id);
    placement[seed.id] = { parentId, index: children[key].length - 1 };
    if (seed.children) {
      children[seed.id] = [];
      for (const child of seed.children) walk(child, seed.id, depth + 1);
    }
  };

  for (const seed of TREE) walk(seed, null, 0);

  const expanded = TREE.map((s) => s.id);
  return { nodes, state: { placement, children, expanded } };
}

const built = build();
export const SAMPLE_NODES = built.nodes;
export const SAMPLE_STATE = built.state;
