const test = require('node:test');
const assert = require('node:assert/strict');

const model = require('../js/data.js');
const E = require('../js/engine.js');

function overlapsResource(result, nodeById) {
  const byRes = new Map();
  result.schedules.forEach((s, id) => {
    const n = nodeById.get(id);
    if (!n || !n.res) return;
    if (!byRes.has(n.res)) byRes.set(n.res, []);
    byRes.get(n.res).push({ id, start: s.start, end: s.end });
  });
  const hits = [];
  byRes.forEach((list, res) => {
    for (let i = 0; i < list.length; i++) {
      for (let j = i + 1; j < list.length; j++) {
        const a = list[i], b = list[j];
        if (a.start < b.end && b.start < a.end) hits.push({ res, a: a.id, b: b.id });
      }
    }
  });
  return hits;
}

const nodeById = new Map(model.nodes.map((n) => [n.id, n]));

test('基线调度：所有主任务窗口内完成，T14 于 T+155 开始', () => {
  const base = E.scheduleBaseline(model);
  assert.equal(base.conflicts.length, 0, '基线不应有窗口冲突: ' + JSON.stringify(base.conflicts));
  assert.equal(base.blocked.size, 0);
  const t14 = base.schedules.get('T14');
  assert.deepEqual({ start: t14.start, end: t14.end }, { start: 155, end: 165 });
  // 备用分支节点基线不执行
  for (const id of ['T04A', 'T04B', 'T15A', 'T15B', 'T05A', 'T08A']) {
    assert.ok(!base.schedules.has(id), id + ' 基线应为备用状态');
  }
  assert.deepEqual(overlapsResource(base, nodeById), []);
});

test('T04 失败：两条替代路径枚举，R_COMMS 互斥冲突精确到 T15A/T15B', () => {
  const sim = E.simulateFailure(model, 'T04');
  assert.equal(sim.plans.length, 2);
  assert.equal(sim.plans[0].altId, 'T04A');
  assert.equal(sim.plans[1].altId, 'T04B');
  assert.equal(sim.chosenIndex, 1, '应选择完工更早的路径β');

  const mx = sim.mutexConflicts;
  assert.equal(mx.length, 1);
  assert.equal(mx[0].resourceId, 'R_COMMS');
  assert.equal(mx[0].resourceName, '通信中继车');
  const ids = mx[0].tasks.map((t) => t.taskId).sort();
  assert.deepEqual(ids, ['T15A', 'T15B']);
  assert.equal(mx[0].overlapStart, 48);
  assert.equal(mx[0].overlapEnd, 52);
  assert.equal(mx[0].overlapMinutes, 4);

  const pa = sim.plans[0].result;
  const pb = sim.plans[1].result;
  assert.deepEqual([pa.schedules.get('T04A').start, pa.schedules.get('T04A').end], [30, 48]);
  assert.deepEqual([pa.schedules.get('T15A').start, pa.schedules.get('T15A').end], [48, 58]);
  assert.equal(pa.schedules.get('T14').end, 183);
  assert.deepEqual([pb.schedules.get('T04B').start, pb.schedules.get('T04B').end], [15, 40]);
  assert.deepEqual([pb.schedules.get('T15B').start, pb.schedules.get('T15B').end], [40, 52]);
  assert.equal(pb.schedules.get('T14').end, 177);

  // 每个候选计划内部独占资源不重叠
  assert.deepEqual(overlapsResource(pa, nodeById), []);
  assert.deepEqual(overlapsResource(pb, nodeById), []);

  // 不变量：任一计划只激活一条替代分支，两条路径不会被共同占用
  const chosen = sim.plans[sim.chosenIndex];
  assert.ok(chosen.result.activeIds.includes('T04B'));
  assert.ok(chosen.result.activeIds.includes('T15B'));
  assert.ok(!chosen.result.activeIds.includes('T04A'));
  assert.ok(!chosen.result.activeIds.includes('T15A'));

  const view = E.buildView(model, E.scheduleBaseline(model), sim, sim.chosenIndex);
  assert.equal(view.nodeState.get('T04').status, 'failed');
  assert.equal(view.nodeState.get('T04B').status, 'ok');
  assert.equal(view.nodeState.get('T04B').branchActive, true);
  assert.equal(view.nodeState.get('T04A').status, 'rejected');
  assert.equal(view.edgeState.get('T04->T06'), 'dead');
  assert.equal(view.edgeState.get('T15B->T06'), 'active');
  const link = view.altLinks.find((l) => l.from === 'T04' && l.to === 'T04B');
  assert.equal(link.state, 'chosen');
  const linkA = view.altLinks.find((l) => l.from === 'T04' && l.to === 'T04A');
  assert.equal(linkA.state, 'rejected');
  assert.ok(view.nodeState.get('T15A').mutex);
  assert.ok(view.nodeState.get('T15B').mutex);
});

test('T05 失败：T05A 替代接入，但 T10 开始窗口冲突精确到任务编号', () => {
  const sim = E.simulateFailure(model, 'T05');
  assert.equal(sim.plans.length, 1);
  assert.equal(sim.plans[0].altId, 'T05A');
  const r = sim.plans[0].result;
  assert.equal(r.blocked.size, 0);
  assert.deepEqual([r.schedules.get('T05A').start, r.schedules.get('T05A').end], [20, 60]);
  assert.deepEqual([r.schedules.get('T08').start, r.schedules.get('T08').end], [60, 95]);
  assert.deepEqual([r.schedules.get('T10').start, r.schedules.get('T10').end], [95, 115]);
  assert.equal(r.conflicts.length, 1);
  const c = r.conflicts[0];
  assert.equal(c.taskId, 'T10');
  assert.equal(c.scheduledStart, 95);
  assert.equal(c.windowLo, 80);
  assert.equal(c.windowHi, 90);
  assert.equal(c.overdueMinutes, 5);
  const view = E.buildView(model, E.scheduleBaseline(model), sim, 0);
  assert.equal(view.nodeState.get('T10').status, 'window');
  assert.equal(view.nodeState.get('T05').status, 'failed');
  assert.equal(view.edgeState.get('T05->T08'), 'dead');
  assert.equal(view.edgeState.get('T05A->T08'), 'active');
});

test('T12 失败且无替代：T14 硬汇合被阻断，形成无法继续分支', () => {
  const sim = E.simulateFailure(model, 'T12');
  assert.equal(sim.plans.length, 1);
  assert.equal(sim.plans[0].altId, null);
  const r = sim.plans[0].result;
  assert.ok(r.blocked.has('T14'));
  assert.match(r.blocked.get('T14')[0], /T12/);
  assert.ok(r.schedules.has('T10'), 'T10 本身仍可排程');
  const view = E.buildView(model, E.scheduleBaseline(model), sim, 0);
  assert.equal(view.nodeState.get('T12').status, 'failed');
  assert.equal(view.nodeState.get('T14').status, 'blocked');
  assert.equal(view.edgeState.get('T12->T14'), 'dead');
  assert.equal(view.edgeState.get('T13->T14'), 'dead');
});

test('T03 失败：仅软依赖受影响，硬链 T04->T06 保持可继续', () => {
  const sim = E.simulateFailure(model, 'T03');
  const r = sim.plans[0].result;
  assert.equal(r.blocked.size, 0);
  assert.ok(r.schedules.has('T06'));
  assert.equal(r.conflicts.length, 0);
});

test('时钟格式化以 T0=08:00 为基准', () => {
  assert.equal(E.clockAt(0, 480), '08:00');
  assert.equal(E.clockAt(48, 480), '08:48');
  assert.equal(E.clockAt(177, 480), '10:57');
});
