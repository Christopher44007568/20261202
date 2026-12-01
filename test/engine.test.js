import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';
import {
  findPaths,
  diagnoseBreak,
  missingScripts,
  findForks,
  findDuplicateGroups,
  analyzeEdgeUsage,
  layoutGraph,
  edgesForDirection
} from '../src/engine.js';

const here = dirname(fileURLToPath(import.meta.url));
const sample = JSON.parse(readFileSync(join(here, '..', 'data', 'sample.json'), 'utf8'));
const { versions, scripts, mainLine } = sample;

test('样例数据完整：8 个版本、13 条脚本、主线含断点两侧', () => {
  assert.equal(versions.length, 8);
  assert.equal(scripts.length, 13);
  assert.ok(mainLine.includes('v21'));
  assert.ok(mainLine.includes('v30'));
});

test('分叉菱形：v12 → v21 升级方向恰有 2 条路径', () => {
  const directional = edgesForDirection(scripts, versions, 'upgrade');
  const result = findPaths(directional, 'v12', 'v21', { maxPaths: 16 });
  assert.equal(result.paths.length, 2);
  const edgeSets = result.paths.map((p) => p.edgeIds.join(',')).sort();
  assert.deepEqual(edgeSets, ['u03,u04', 'u03h,u04h']);
});

test('长主线 v1 → v21 升级有 2 条路径，均经过 v11/v12', () => {
  const directional = edgesForDirection(scripts, versions, 'upgrade');
  const result = findPaths(directional, 'v1', 'v21', { maxPaths: 16 });
  assert.equal(result.paths.length, 2);
  for (const path of result.paths) {
    assert.deepEqual(path.nodeIds.slice(0, 3), ['v1', 'v11', 'v12']);
    assert.ok(path.edgeIds.includes('u01'));
    assert.ok(path.edgeIds.includes('u02'));
  }
});

test('回滚方向 v21 → v12 有 2 条对称回滚路径', () => {
  const directional = edgesForDirection(scripts, versions, 'rollback');
  const result = findPaths(directional, 'v21', 'v12', { maxPaths: 16 });
  assert.equal(result.paths.length, 2);
  const edgeSets = result.paths.map((p) => p.edgeIds.slice().sort().join(',')).sort();
  assert.deepEqual(edgeSets, ['r03,r04', 'r03h,r04h']);
});

test('默认目标 v30 不可达：精确断点为 v21 → v30', () => {
  const diag = diagnoseBreak(versions, scripts, mainLine, 'v1', 'v30');
  assert.equal(diag.reachable, false);
  assert.equal(diag.direction, 'upgrade');
  assert.ok(diag.breakpoint);
  assert.equal(diag.breakpoint.from, 'v21');
  assert.equal(diag.breakpoint.to, 'v30');
  assert.equal(diag.breakpoint.expectedKind, 'upgrade');
  assert.equal(diag.missing.length, 1);
});

test('回滚到断点另一侧 v31：断点为 v31 → v30（缺反向脚本）', () => {
  const diag = diagnoseBreak(versions, scripts, mainLine, 'v31', 'v1');
  assert.equal(diag.reachable, false);
  assert.equal(diag.direction, 'rollback');
  assert.equal(diag.breakpoint.from, 'v31');
  assert.equal(diag.breakpoint.to, 'v30');
  assert.equal(diag.breakpoint.expectedKind, 'rollback');
  // 存在反向的升级脚本 u06（v30→v31），诊断应给出反向脚本提示
  assert.ok(diag.breakpoint.reverseEdges.some((e) => e.id === 'u06'));
});

test('缺失脚本分析：主线仅缺 v21 → v30 一段，无孤立版本', () => {
  const missing = missingScripts(versions, scripts, mainLine);
  assert.equal(missing.links.length, 1);
  assert.equal(missing.links[0].from, 'v21');
  assert.equal(missing.links[0].to, 'v30');
  assert.deepEqual(missing.orphans.map((v) => v.id).sort(), []);
});

test('分叉检测：v12 是分叉点（2 个升级分支），v21 是汇合点', () => {
  const { forks, merges } = findForks(versions, scripts);
  const fork = forks.find((f) => f.nodeId === 'v12');
  assert.ok(fork);
  assert.equal(fork.branches.length, 2);
  assert.deepEqual(fork.branches.map((b) => b.toId).sort(), ['v20', 'v20h']);
  assert.ok(merges.some((m) => m.nodeId === 'v21'));
});

test('重复路径分组同时覆盖升级菱形与回滚菱形', () => {
  const groups = findDuplicateGroups(versions, scripts);
  const up = groups.filter((g) => g.direction === 'upgrade');
  const rb = groups.filter((g) => g.direction === 'rollback');
  assert.ok(up.some((g) => g.startId === 'v12' && g.targetId === 'v21' && g.pathCount === 2));
  assert.ok(up.some((g) => g.startId === 'v1' && g.targetId === 'v21'));
  assert.ok(rb.some((g) => g.startId === 'v21' && g.targetId === 'v12' && g.pathCount === 2));
  for (const group of groups) assert.ok(group.pathCount >= 2);
});

test('删除 u03 后：v12 → v21 仅剩热修复一条路径，断点分析不变', () => {
  const remaining = scripts.filter((s) => s.id !== 'u03');
  const directional = edgesForDirection(remaining, versions, 'upgrade');
  const result = findPaths(directional, 'v12', 'v21', { maxPaths: 16 });
  assert.equal(result.paths.length, 1);
  assert.deepEqual(result.paths[0].edgeIds, ['u03h', 'u04h']);
  const diag = diagnoseBreak(versions, remaining, mainLine, 'v1', 'v30');
  // u03 本身就是主线 v12 → v20 的衔接脚本，删除后第一个精确断点前移到 v12 → v20
  assert.equal(diag.breakpoint.from, 'v12');
  assert.equal(diag.breakpoint.to, 'v20');
  assert.ok(diag.breakpoint.reverseEdges.some((e) => e.id === 'r03'));
});

test('补建 v21 → v30 脚本后：v1 → v30 可达且有 2 条路径', () => {
  const repaired = [...scripts, { id: 'u05', name: '005_migrate_v3.sql', from: 'v21', to: 'v30', kind: 'upgrade' }];
  const diag = diagnoseBreak(versions, repaired, mainLine, 'v1', 'v30');
  assert.equal(diag.reachable, true);
  assert.equal(diag.breakpoint, null);
  const directional = edgesForDirection(repaired, versions, 'upgrade');
  const result = findPaths(directional, 'v1', 'v30', { maxPaths: 16 });
  assert.equal(result.paths.length, 2);
  for (const path of result.paths) assert.ok(path.edgeIds.includes('u05'));
});

test('analyzeEdgeUsage 统计依赖 u03 的路径数', () => {
  const usage = analyzeEdgeUsage(versions, scripts, 'u03');
  assert.ok(usage.pathCount >= 2);
  assert.ok(usage.pairs.some((p) => p.startId === 'v12' && p.targetId === 'v21'));
});

test('布局为每个版本返回坐标且内容尺寸为正', () => {
  const layout = layoutGraph(versions, scripts);
  for (const version of versions) {
    const pos = layout.positions[version.id];
    assert.ok(pos, `缺少 ${version.id} 的布局`);
    assert.ok(Number.isFinite(pos.x) && Number.isFinite(pos.y));
  }
  assert.ok(layout.width > 400 && layout.height > 120);

  const mainLayout = layoutGraph(versions, scripts, { mainLine, nodeW: 138, nodeH: 60, colGap: 52 });
  assert.ok(mainLayout.width < 1500, `主线布局应紧凑，实际宽度 ${mainLayout.width}`);
  assert.equal(mainLayout.positions.v21.col, 4);
  assert.equal(mainLayout.positions.v30.col, 5);
  assert.equal(mainLayout.positions.v20h.col, 3);
});

test('起点等于目标时返回空步自身路径', () => {
  const result = findPaths(scripts, 'v1', 'v1');
  assert.equal(result.paths.length, 1);
  assert.equal(result.paths[0].length, 0);
});
