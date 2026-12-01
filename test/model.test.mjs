import test from 'node:test';
import assert from 'node:assert/strict';
import {
  analyze,
  detectConflicts,
  findPath,
  scheduleTasks,
  computeDesiredWindows,
} from '../src/model.js';
import { Store, createMemoryStorage } from '../src/store.js';
import { createSeedState, createMiniState } from '../src/seed.js';

function seedStore() {
  return new Store(createMemoryStorage());
}

test('示例数据可检测出全部期望窗口冲突', () => {
  const state = createSeedState();
  const conflicts = detectConflicts(state);
  const severe = conflicts.filter((item) => item.severity === 'conflict');
  assert.equal(severe.length, 6);
  assert.equal(conflicts.length, 7, '另有 1 条互斥冗余告警');

  const mutexConflict = severe.find((item) => item.type === 'mutex');
  assert.deepEqual(mutexConflict.path.nodes, ['T5', 'T6']);
  assert.deepEqual(mutexConflict.path.edges, ['E8']);

  const r1Conflict = severe.find(
    (item) => item.type === 'resource' && item.resourceId === 'R1',
  );
  assert.ok(r1Conflict, 'R1 独占冲突应存在');
  assert.deepEqual(r1Conflict.path.edges, ['E1', 'E2']);

  const shared = severe.find(
    (item) => item.taskA === 'T4' && item.taskB === 'T6',
  );
  assert.equal(shared, undefined, '共享+共享不产生冲突');
});

test('新增互斥关系后冲突与定位路径准确生成', () => {
  const store = seedStore();
  const before = detectConflicts(store.getState());
  assert.equal(
    before.find((item) => item.type === 'mutex'
      && item.taskA === 'T3' && item.taskB === 'T5'),
    undefined,
  );

  const edge = store.addEdge('T3', 'T5', 'mutex');
  const after = detectConflicts(store.getState());
  const located = after.find(
    (item) => item.type === 'mutex'
      && item.taskA === 'T3'
      && item.taskB === 'T5',
  );
  assert.ok(located, '新互斥边在重叠窗口上必须报冲突');
  assert.deepEqual(located.path, { nodes: ['T3', 'T5'], edges: [edge.id] });
});

test('不重叠窗口上的互斥边只在存在资源路径时给出冗余告警', () => {
  const store = seedStore();
  store.addEdge('T1', 'T5', 'mutex');
  const conflicts = detectConflicts(store.getState());
  const warning = conflicts.find(
    (item) => item.type === 'redundant-mutex'
      && item.taskA === 'T1'
      && item.taskB === 'T5',
  );
  assert.ok(warning);
  assert.deepEqual(warning.path.nodes, ['T1', 'R1', 'T5']);
  const hardConflict = conflicts.find(
    (item) => item.severity === 'conflict'
      && item.taskA === 'T1'
      && item.taskB === 'T5',
  );
  assert.equal(hardConflict, undefined, '窗口不重叠时不应报硬冲突');
});

test('BFS 返回最短路径且互斥边与资源边可分别过滤', () => {
  const state = createSeedState();
  const viaResource = findPath(state, 'T2', 'T4', new Set(['exclusive', 'share']));
  assert.deepEqual(viaResource.nodes, ['T2', 'R2', 'T4']);

  const viaMutex = findPath(state, 'T5', 'T6', new Set(['mutex']));
  assert.deepEqual(viaMutex.edges, ['E8']);

  assert.equal(findPath(state, 'T1', 'T1'), null);
  assert.equal(findPath(state, 'T1', 'T4', new Set(['mutex'])), null);
});

test('改变任务持续时间会重算期望窗口、冲突与排程窗口', () => {
  const store = seedStore();
  const before = analyze(store.getState());
  const t4Before = before.schedule.windows.get('T4');
  assert.deepEqual(t4Before, { start: 13, end: 16 });

  store.updateNode('T3', { duration: 8 });
  const after = analyze(store.getState());
  const t3Desired = after.desired.get('T3');
  assert.deepEqual(t3Desired, { start: 4, end: 12 });
  const t4After = after.schedule.windows.get('T4');
  assert.deepEqual(t4After, { start: 16, end: 19 }, 'T4 必须等待独占 R2 的 T3 结束');
  assert.notDeepEqual(t4After, t4Before);

  const makespanGrew = after.schedule.makespan > before.schedule.makespan;
  assert.ok(makespanGrew);
});

test('改变释放时间与优先级会重排最早可执行顺序', () => {
  const state = createMiniState();
  const first = scheduleTasks(state);
  assert.deepEqual(first.windows.get('T1'), { start: 0, end: 2 });
  assert.deepEqual(first.windows.get('T2'), { start: 2, end: 4 });
  assert.deepEqual(first.order, ['T1', 'T2']);

  state.nodes[1].release = 0;
  state.nodes[1].priority = 5;
  const second = scheduleTasks(state);
  assert.deepEqual(second.windows.get('T2'), { start: 0, end: 2 });
  assert.deepEqual(second.windows.get('T1'), { start: 2, end: 4 });
  assert.deepEqual(second.order, ['T2', 'T1']);
});

test('排程结果保证互斥任务窗口互不重叠', () => {
  const store = seedStore();
  store.addEdge('T2', 'T4', 'mutex');
  const { schedule } = analyze(store.getState());
  const w2 = schedule.windows.get('T2');
  const w4 = schedule.windows.get('T4');
  assert.ok(w2.end <= w4.start || w4.end <= w2.start);
});

test('状态与测试数据均通过可注入存储持久化', () => {
  const storage = createMemoryStorage();
  const store = new Store(storage);
  store.updateNode('T1', { duration: 7 });
  store.saveTestDataset('场景A');

  const reloaded = new Store(createMemoryStorage(
    JSON.parse(JSON.stringify(Object.fromEntries(
      [['rcg.state.v1', storage.getItem('rcg.state.v1')]],
    ))),
  ));
  assert.equal(reloaded.getState().nodes[0].duration, 7);

  store.resetToSeed();
  store.loadTestDataset('场景A');
  assert.equal(store.getState().nodes[0].duration, 7);
  assert.ok(storage.getItem('rcg.datasets.v1').includes('场景A'));
});

test('非法约束会被拒绝', () => {
  const store = seedStore();
  assert.throws(() => store.addEdge('T1', 'R1', 'mutex'), /互斥/);
  assert.throws(() => store.addEdge('T1', 'T2', 'exclusive'), /任务与资源/);
  assert.throws(() => store.addEdge('R1', 'R2', 'share'), /任务与资源/);
  assert.throws(() => store.addEdge('T1', 'R1', 'exclusive'), /已经存在/);
});

test('期望窗口采用半开区间，首尾相接不算冲突', () => {
  const state = createMiniState();
  state.nodes[0].duration = 1;
  state.nodes[1].release = 1;
  state.nodes[1].duration = 1;
  const conflicts = detectConflicts(state);
  assert.equal(conflicts.length, 0);
  assert.deepEqual(computeDesiredWindows(state).get('T2'), { start: 1, end: 2 });
});
