import test from 'node:test';
import assert from 'node:assert/strict';
import {
  createNode,
  createDefaultTree,
  addChild,
  changeNodeType,
  renameNode,
  removeSubtree,
  findEmptyGates,
  findUnexpandedEvents,
  findRootToBasicPaths,
  computeMinimalCutSets,
  minimizeCutSets,
  validateTree,
  serializeTree,
  parseTree,
  layoutTree,
  findCycles,
  isGate,
} from '../src/faultTree.js';

function treeOf(rootType, childSpecs) {
  const root = createNode(rootType, 'R');
  const nodes = { [root.id]: root };
  const build = (parent, specs) => {
    specs.forEach(([type, label, kids = []]) => {
      const child = createNode(type, label);
      nodes[child.id] = child;
      if (isGate(parent.type)) parent.children.push(child.id);
      build(child, kids);
    });
  };
  build(root, childSpecs);
  return { rootId: root.id, nodes };
}

test('默认树：根到基础事件路径数量正确', () => {
  const tree = createDefaultTree();
  const { paths, deadEnds } = findRootToBasicPaths(tree);
  assert.equal(paths.length, 3);
  assert.equal(deadEnds.length, 0);
  paths.forEach((path) => {
    assert.equal(path[0], tree.rootId);
    assert.equal(tree.nodes[path.at(-1)].type, 'basic');
  });
});

test('空门与未展开中间事件能被检出', () => {
  const tree = treeOf('and', [
    ['or', '空或门'],
    ['intermediate', '未展开M'],
  ]);
  const empty = findEmptyGates(tree);
  const unexpanded = findUnexpandedEvents(tree);
  assert.equal(empty.length, 1);
  assert.equal(tree.nodes[empty[0]].label, '空或门');
  assert.equal(unexpanded.length, 1);
  assert.equal(tree.nodes[unexpanded[0]].label, '未展开M');
  const problems = validateTree(tree);
  assert.ok(problems.some((p) => p.code === 'empty_gate'));
  assert.ok(problems.some((p) => p.code === 'unexpanded'));
});

test('或门割集为子割集的并集', () => {
  const tree = treeOf('or', [
    ['basic', 'A'],
    ['basic', 'B'],
  ]);
  const mcs = computeMinimalCutSets(tree);
  assert.deepEqual(mcs.map((s) => s.length).sort(), [1, 1]);
  const labels = mcs.flat().map((id) => tree.nodes[id].label).sort();
  assert.deepEqual(labels, ['A', 'B']);
});

test('与门割集为子割集的笛卡尔积', () => {
  const tree = treeOf('and', [
    ['basic', 'A'],
    ['basic', 'B'],
  ]);
  const mcs = computeMinimalCutSets(tree);
  assert.equal(mcs.length, 1);
  assert.equal(mcs[0].length, 2);
});

test('混合树最小割集与吸收化简', () => {
  // R(AND): OR(A,B) AND OR(A2,C)，四个基础事件 id 互不相同
  // 笛卡尔积得到 4 个二元割集，彼此都不是子集，全部保留为最小割集
  const tree = treeOf('and', [
    ['or', 'G1', [['basic', 'A'], ['basic', 'B']]],
    ['or', 'G2', [['basic', 'A2'], ['basic', 'C']]],
  ]);
  const mcs = computeMinimalCutSets(tree);
  assert.equal(mcs.length, 4);
  assert.ok(mcs.every((cs) => cs.length === 2));
});

test('共享同一基础事件时割集发生吸收化简', () => {
  // 手工构造共享节点：OR(A,B) AND OR(A,C)，A 为同一节点
  const root = createNode('and', 'R');
  const g1 = createNode('or', 'G1');
  const g2 = createNode('or', 'G2');
  const a = createNode('basic', 'A');
  const b = createNode('basic', 'B');
  const c = createNode('basic', 'C');
  root.children = [g1.id, g2.id];
  g1.children = [a.id, b.id];
  g2.children = [a.id, c.id];
  const tree = {
    rootId: root.id,
    nodes: Object.fromEntries([root, g1, g2, a, b, c].map((n) => [n.id, n])),
  };
  const mcs = computeMinimalCutSets(tree);
  assert.deepEqual(
    mcs.map((cs) => cs.map((id) => tree.nodes[id].label).sort()),
    [['A'], ['B', 'C']],
  );
});

test('minimizeCutSets 处理重复与子集', () => {
  assert.deepEqual(minimizeCutSets([['x'], ['x', 'y'], ['y', 'x'], ['z']]),
    [['x'], ['z']]);
});

test('门类型切换后割集立即重算（与→或）', () => {
  let tree = treeOf('and', [
    ['basic', 'A'],
    ['basic', 'B'],
  ]);
  assert.equal(computeMinimalCutSets(tree).length, 1);
  tree = changeNodeType(tree, tree.rootId, 'or');
  assert.equal(computeMinimalCutSets(tree).length, 2);
});

test('门切换为基础事件时清空子节点，切换为中间事件保留子树', () => {
  let tree = treeOf('and', [['basic', 'A']]);
  const kept = changeNodeType(tree, tree.rootId, 'intermediate');
  assert.equal(kept.nodes[tree.rootId].children.length, 1);
  tree = changeNodeType(tree, tree.rootId, 'basic');
  assert.equal(tree.nodes[tree.rootId].children.length, 0);
  assert.equal(findEmptyGates(tree).length, 0);
});

test('addChild 不允许挂在基础事件下，removeSubtree 清理引用', () => {
  let tree = treeOf('or', [['basic', 'A']]);
  const basicId = tree.rootId ? Object.values(tree.nodes).find((n) => n.type === 'basic').id : null;
  assert.throws(() => addChild(tree, basicId, 'basic', 'X'));
  const { tree: grown, nodeId } = addChild(tree, tree.rootId, 'and', '新门');
  assert.equal(grown.nodes[nodeId].type, 'and');
  const shrunk = removeSubtree(grown, nodeId);
  assert.equal(shrunk.nodes[nodeId], undefined);
  assert.ok(!shrunk.nodes[tree.rootId].children.includes(nodeId));
  assert.throws(() => removeSubtree(shrunk, shrunk.rootId));
});

test('renameNode 保留结构只改标签', () => {
  const tree = treeOf('and', [['basic', 'A']]);
  const next = renameNode(tree, tree.rootId, '顶事件');
  assert.equal(next.nodes[tree.rootId].label, '顶事件');
  assert.deepEqual(next.nodes[tree.rootId].children, tree.nodes[tree.rootId].children);
});

test('环路检测', () => {
  const gate = createNode('and', 'G');
  const basic = createNode('basic', 'B');
  gate.children = [basic.id];
  basic.children = [gate.id]; // 手工制造环（basic 正常不会有子节点）
  const tree = { rootId: gate.id, nodes: { [gate.id]: gate, [basic.id]: basic } };
  assert.ok(findCycles(tree).length > 0);
});

test('导出再导入后树形关系完全一致', () => {
  const tree = createDefaultTree();
  const json = serializeTree(tree);
  const restored = parseTree(json);
  assert.equal(restored.rootId, tree.rootId);
  assert.deepEqual(Object.keys(restored.nodes).sort(), Object.keys(tree.nodes).sort());
  Object.values(tree.nodes).forEach((node) => {
    const copy = restored.nodes[node.id];
    assert.equal(copy.type, node.type);
    assert.equal(copy.label, node.label);
    assert.deepEqual(copy.children, node.children);
    assert.equal(copy.id, node.id);
  });
  assert.deepEqual(computeMinimalCutSets(restored), computeMinimalCutSets(tree));
});

test('导入非法数据时报错而不是静默损坏', () => {
  assert.throws(() => parseTree('{bad json'));
  assert.throws(() => parseTree(JSON.stringify({ rootId: 'x', nodes: {} })));
  const tree = treeOf('and', [['basic', 'A']]);
  const json = JSON.parse(serializeTree(tree));
  json.nodes[tree.rootId].children.push('missing-id');
  assert.throws(() => parseTree(JSON.stringify(json)));
  const orphan = createNode('basic', '孤立');
  const withOrphan = JSON.parse(serializeTree(tree));
  withOrphan.nodes[orphan.id] = orphan;
  assert.throws(() => parseTree(JSON.stringify(withOrphan)));
});

test('布局为每个节点分配不重叠的水平位置且边齐全', () => {
  const tree = createDefaultTree();
  const { positions, edges, width, height } = layoutTree(tree);
  assert.equal(positions.size, Object.keys(tree.nodes).length);
  const rects = [...positions.values()];
  for (let i = 0; i < rects.length; i += 1) {
    for (let j = i + 1; j < rects.length; j += 1) {
      if (rects[i].depth !== rects[j].depth) continue;
      const gap = Math.abs(rects[i].x - rects[j].x);
      assert.ok(gap >= 132 + 28 - 1, '同层节点至少保留水平间距');
    }
  }
  const edgeCount = Object.values(tree.nodes).reduce((sum, n) => sum + n.children.length, 0);
  assert.equal(edges.length, edgeCount);
  assert.ok(width > 0 && height > 0);
});

test('空门在路径计算中进入 deadEnds', () => {
  const tree = treeOf('and', [['or', '空门'], ['basic', 'A']]);
  const { paths, deadEnds } = findRootToBasicPaths(tree);
  assert.equal(paths.length, 1);
  assert.equal(deadEnds.length, 1);
});
