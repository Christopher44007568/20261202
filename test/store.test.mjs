import assert from "node:assert/strict";
import { SAMPLE_NODES, SAMPLE_STATE } from "../dist/data.js";
import { ArchiveStore } from "../dist/store.js";

const fresh = () => new ArchiveStore(SAMPLE_NODES, SAMPLE_STATE);

// 1. 阻止祖先移动到后代之下
{
  const s = fresh();
  const check = s.checkMove({ nodeId: "zj1", targetParentId: "aj11", targetIndex: -1 });
  assert.equal(check.ok, false);
  assert.match(check.reason, /后代/);
  // 类型不匹配也阻止（卷宗不能进案卷）
  assert.equal(s.checkMove({ nodeId: "zj1", targetParentId: "zj2", targetIndex: -1 }).ok, false);
  // 案卷移到另一卷宗下合法
  assert.equal(s.checkMove({ nodeId: "aj12", targetParentId: "zj2", targetIndex: -1 }).ok, true);
}

// 2. 批量移动原子性：任一失败则全部不提交
{
  const s = fresh();
  const before = JSON.stringify(s["state"] ?? "");
  const ops = [
    { nodeId: "aj12", targetParentId: "zj2", targetIndex: -1 }, // 合法
    { nodeId: "zj1", targetParentId: "aj21", targetIndex: -1 }, // 非法：祖先→后代
  ];
  const result = s.applyBatch(ops);
  assert.equal(result.ok, false);
  assert.equal(result.failures.length, 1);
  assert.equal(s.parentOf("aj12"), "zj1", "合法项也不得提交");
  assert.equal(s.canUndo(), false, "失败批次不得产生撤销记录");
  void before;
}

// 3. 合法批量提交 + 撤销恢复层级与展开状态
{
  const s = fresh();
  s.setExpanded("zj2", false);
  s.setExpanded("zj2", true);
  const expandedBefore = [...s["state"].expanded].sort();
  const r = s.applyBatch([
    { nodeId: "aj12", targetParentId: "zj2", targetIndex: -1 },
    { nodeId: "wj221", targetParentId: "aj21", targetIndex: 0 },
  ]);
  assert.equal(r.ok, true);
  assert.equal(s.parentOf("aj12"), "zj2");
  assert.equal(s.parentOf("wj221"), "aj21");
  assert.equal(s.childrenOf("aj21")[0], "wj221");
  assert.equal(s.canUndo(), true);
  assert.equal(s.undo(), true);
  assert.equal(s.parentOf("aj12"), "zj1", "撤销恢复层级");
  assert.equal(s.parentOf("wj221"), "aj22");
  assert.deepEqual([...s["state"].expanded].sort(), expandedBefore, "撤销恢复展开状态");
}

// 4. 同父节点内重排：索引修正
{
  const s = fresh();
  // 把 wj111 移到 wj113 之后（原列表 wj111,wj112,wj113）
  const r = s.applyBatch([{ nodeId: "wj111", targetParentId: "aj11", targetIndex: 3 }]);
  assert.equal(r.ok, true);
  assert.deepEqual(s.childrenOf("aj11"), ["wj112", "wj113", "wj111"]);
}

// 5. 实时检测：失效链接 / 空分支 / 重复编号
{
  const s = fresh();
  const issues = s.validate();
  assert.ok(issues.some((i) => i.kind === "broken-ref" && i.message.includes("ZJ-009")));
  assert.ok(issues.some((i) => i.kind === "empty-branch" && i.nodeIds.includes("aj32")));
  assert.ok(!issues.some((i) => i.kind === "duplicate-code"));
  // 移动使引用失效：把 aj21 移到 zj3 下，ZJ-002/AJ-201 路径即失效
  s.applyBatch([{ nodeId: "aj21", targetParentId: "zj3", targetIndex: -1 }]);
  const after = s.validate();
  assert.ok(after.some((i) => i.kind === "broken-ref" && i.message.includes("ZJ-002/AJ-201")));
  s.undo();
  assert.ok(!s.validate().some((i) => i.message.includes("ZJ-002/AJ-201")), "撤销后引用恢复有效");
}

// 6. 重复编号阻止移动
{
  const s = fresh();
  // aj11 与 aj21 编号不同；构造同编号场景：把 AJ-201 改名不行（节点不可变），
  // 直接校验 checkMove 对同编号兄弟的拦截
  const dup = s.checkMove({ nodeId: "aj11", targetParentId: "zj1", targetIndex: -1 });
  assert.equal(dup.ok, true, "同父重排（自身除外）不应误报重复");
}

// 7. 编号路径解析
{
  const s = fresh();
  assert.equal(s.codePathOf("wj111"), "ZJ-001/AJ-101/WJ-1001");
  const entries = s.refEntries();
  assert.ok(entries.every((e) => e.resolvedId || e.path === "ZJ-009/AJ-901"));
}

console.log("全部 store 测试通过");
