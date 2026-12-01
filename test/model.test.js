import { test } from 'node:test';
import assert from 'node:assert/strict';
import { MigrationModel, validateSnapshot } from '../src/model.js';
import { SAMPLE_DATA } from '../src/sample-data.js';
import { missingScripts } from '../src/engine.js';

function freshModel() {
  return new MigrationModel(SAMPLE_DATA);
}

test('模型初始状态与样例一致，默认规划为不可达断点 v1 → v30', () => {
  const model = freshModel();
  assert.equal(model.state.versions.length, 8);
  assert.equal(model.state.scripts.length, 13);
  const plan = model.getPlan();
  assert.equal(plan.diag.reachable, false);
  assert.equal(plan.diag.breakpoint.from, 'v21');
  assert.equal(plan.diag.breakpoint.to, 'v30');
});

test('规划分叉路径并保存；删除主路线脚本 u03 后路径与计划立即失效', () => {
  const model = freshModel();
  model.setPlanner({ startId: 'v12', targetId: 'v21' });
  let plan = model.getPlan();
  assert.equal(plan.paths.length, 2);
  const mainPath = plan.paths.find((p) => p.edgeIds.join(',') === 'u03,u04');
  assert.ok(mainPath);
  model.choosePath(mainPath);
  const saved = model.saveCurrentPlan('主路线计划');
  assert.equal(saved.ok, true);
  assert.equal(model.state.planner.saved[0].status, 'active');

  const events = [];
  model.subscribe((state) => events.push(state.scripts.length));

  const result = model.deleteScript('u03');
  assert.equal(result.ok, true);
  assert.equal(model.state.scripts.length, 12);
  assert.ok(events.length >= 1, '删除必须触发变更通知');

  // 当前规划只剩热修复路径，且选中的主路线高亮被清除
  plan = model.getPlan();
  assert.equal(plan.paths.length, 1);
  assert.deepEqual(plan.paths[0].edgeIds, ['u03h', 'u04h']);
  assert.equal(model.state.planner.chosenKey, null);
  assert.equal(model.state.highlight, null);

  // 已保存计划依赖 u03，立即标记失效并记录缺失脚本
  const savedPlan = model.state.planner.saved[0];
  assert.equal(savedPlan.status, 'invalid');
  assert.deepEqual(savedPlan.missingEdgeIds, ['u03']);
  assert.equal(savedPlan.missingNames.u03, '003_rename_username.sql');

  // 失效横幅包含精确影响信息
  assert.ok(model.state.planner.banner);
  assert.match(model.state.planner.banner.text, /003_rename_username\.sql/);
  assert.match(model.state.planner.banner.text, /路径已失效|失效/);

  // 撤销删除后脚本恢复，保存计划重新有效
  model.undoDeleteScript();
  assert.equal(model.getScript('u03')?.name, '003_rename_username.sql');
  assert.equal(model.state.planner.saved[0].status, 'active');
  assert.equal(model.state.planner.banner, null);
  plan = model.getPlan();
  assert.equal(plan.paths.length, 2);
});

test('删除热修复边 u03h 时，热修复保存计划失效而主路线不受影响', () => {
  const model = freshModel();
  model.setPlanner({ startId: 'v12', targetId: 'v21' });
  const hotPath = model.getPlan().paths.find((p) => p.edgeIds.includes('u03h'));
  model.choosePath(hotPath);
  model.saveCurrentPlan('热修复计划');
  model.deleteScript('u03h');
  const savedPlan = model.state.planner.saved[0];
  assert.equal(savedPlan.status, 'invalid');
  assert.deepEqual(savedPlan.missingEdgeIds, ['u03h']);
  const plan = model.getPlan();
  assert.equal(plan.paths.length, 1);
  assert.deepEqual(plan.paths[0].edgeIds, ['u03', 'u04']);
});

test('补建断点脚本 u05 后默认规划立即变为可达', () => {
  const model = freshModel();
  const before = model.getPlan();
  assert.equal(before.diag.breakpoint.to, 'v30');
  const added = model.addScript({
    name: '005_migrate_v3.sql',
    from: 'v21',
    to: 'v30',
    kind: 'upgrade',
    note: '补建'
  });
  assert.equal(added.ok, true);
  const after = model.getPlan();
  assert.equal(after.diag.reachable, true);
  assert.equal(after.paths.length, 2);
  for (const path of after.paths) assert.ok(path.edgeIds.includes(added.script.id));
});

test('新增版本追加到主线并产生新的缺失脚本段', () => {
  const model = freshModel();
  const result = model.addVersion({ label: 'v9.9.9', seq: '99', note: '临时目标' });
  assert.equal(result.ok, true);
  assert.equal(model.state.versions.length, 9);
  assert.deepEqual(model.state.mainLine.slice(-2), ['v31', result.version.id]);
  const missing = missingScripts(model.state.versions, model.state.scripts, model.state.mainLine);
  const lastLink = missing.links.find((l) => l.to === result.version.id);
  assert.ok(lastLink, '新主线末端应有缺失段');
  assert.equal(lastLink.from, 'v31');
});

test('表单校验：重名版本、同源目标脚本、重名脚本均被拒绝', () => {
  const model = freshModel();
  assert.equal(model.addVersion({ label: 'v1.0.0' }).ok, false);
  assert.equal(model.addScript({ name: 'x', from: 'v1', to: 'v1', kind: 'upgrade' }).ok, false);
  assert.equal(model.addScript({ name: '001_init_core.sql', from: 'v1', to: 'v11', kind: 'upgrade' }).ok, false);
  assert.equal(model.addScript({ name: 'y', from: 'nope', to: 'v1', kind: 'upgrade' }).ok, false);
});

test('快照导入校验与往返', () => {
  const model = freshModel();
  const snapshot = model.exportSnapshot();
  assert.deepEqual(validateSnapshot(snapshot), []);
  const restored = freshModel();
  const loaded = restored.loadSnapshot(snapshot);
  assert.equal(loaded.ok, true);
  assert.equal(restored.state.versions.length, 8);
  assert.equal(restored.state.scripts.length, 13);

  const bad = { versions: [{ id: 'a', label: 'A' }], scripts: [{ id: 's', name: 'x', from: 'a', to: 'ghost', kind: 'upgrade' }] };
  const errors = validateSnapshot(bad);
  assert.ok(errors.some((e) => e.includes('ghost')));
  assert.equal(restored.loadSnapshot(bad).ok, false);
  assert.equal(restored.state.versions.length, 8, '失败导入不得破坏现有状态');
});

test('删除版本级联删除关联脚本并重算规划', () => {
  const model = freshModel();
  const result = model.deleteVersion('v20');
  assert.equal(result.ok, true);
  assert.equal(model.state.versions.length, 7);
  assert.ok(!model.getScript('u03'));
  assert.ok(!model.getScript('u04'));
  assert.ok(!model.getScript('r03'));
  assert.ok(!model.getScript('r04'));
});

test('重置样例恢复被删除的脚本与默认规划', () => {
  const model = freshModel();
  model.deleteScript('u03');
  model.addVersion({ label: 'vX' });
  model.resetSample();
  assert.equal(model.state.scripts.length, 13);
  assert.equal(model.state.versions.length, 8);
  assert.equal(model.state.planner.startId, 'v1');
  assert.equal(model.state.planner.targetId, 'v30');
  assert.equal(model.state.planner.saved.length, 0);
});

test('toast 与订阅接口可用', () => {
  const model = freshModel();
  const toasts = [];
  model.onToast((payload) => toasts.push(payload));
  model.deleteScript('u01');
  assert.ok(toasts.some((t) => t.tone === 'danger' && t.action?.action === 'undo-delete'));
});
