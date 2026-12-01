import test from 'node:test';
import assert from 'node:assert/strict';
import { createSeedData } from '../src/seed-data.js';
import {
  buildAdjacency,
  enumeratePaths,
  isEdgeAvailable,
  maxFlowMinCut,
  sumCapacity,
} from '../src/graph.js';

const seed = () => {
  const data = createSeedData();
  return {
    ...data,
    closed: new Set(),
    excluded: new Set(),
  };
};

test('enumeratePaths 返回简单路径并按里程升序，含里程与瓶颈', () => {
  const { stations, edges, closed, excluded } = seed();
  const paths = enumeratePaths(stations, edges, 's', 't', closed, excluded);

  assert.ok(paths.length >= 4, '示例网络至少存在 4 条 S->T 简单路径');
  for (let i = 1; i < paths.length; i += 1) {
    assert.ok(paths[i - 1].distance <= paths[i].distance, '路径按里程升序');
  }
  for (const path of paths) {
    assert.equal(new Set(path.edgeIds).size, path.edgeIds.length, '路径内边不重复（无环）');
    assert.ok(path.bottleneck > 0);
    const expectedDistance = path.edgeIds.reduce(
      (total, id) => total + edges.find((edge) => edge.id === id).distance,
      0,
    );
    assert.equal(path.distance, expectedDistance);
  }

  const shortest = paths[0];
  assert.deepEqual(
    shortest.edgeIds,
    ['e-sa', 'e-ae', 'e-et'],
  );
  assert.equal(shortest.distance, 148);
  assert.equal(shortest.bottleneck, 6);
  assert.equal(shortest.bottleneckEdgeId, 'e-ae');
});

test('最大流不重复计算环上的边，且等于最小割容量', () => {
  const { stations, edges, closed, excluded } = seed();
  const result = maxFlowMinCut(stations, edges, 's', 't', closed, excluded);

  assert.equal(result.reachable, true);
  assert.equal(result.maxFlow, 26);
  assert.equal(result.maxFlow, result.cutCapacity, '最大流等于最小割容量');
  assert.deepEqual([...result.cutEdgeIds].sort(), ['e-sa', 'e-sb']);

  // 朴素枚举：把所有简单路径瓶颈相加会重复计入环边，结果必然偏大。
  const paths = enumeratePaths(stations, edges, 's', 't', closed, excluded, {
    maxPaths: 50,
  });
  const naiveSum = paths.reduce((total, path) => total + path.bottleneck, 0);
  assert.ok(
    naiveSum > result.maxFlow,
    `朴素路径瓶颈合计 ${naiveSum} 会重复计算，应大于最大流 ${result.maxFlow}`,
  );

  // 每条边分配的流量不超过自身容量。
  for (const edge of edges) {
    const flow = result.flowByEdge[edge.id] ?? 0;
    assert.ok(flow <= edge.capacity, `${edge.id} 流量不超过容量`);
  }

  // 最小割边容量合计按边去重。
  assert.equal(sumCapacity(edges, result.cutEdgeIds), result.cutCapacity);
  assert.equal(sumCapacity(edges, [...result.cutEdgeIds, ...result.cutEdgeIds]),
    result.cutCapacity, '重复传入同一条割边只计算一次');
});

test('关闭一条边后立即得到替代路径与刷新后的瓶颈', () => {
  const { stations, edges, excluded } = seed();
  const before = enumeratePaths(stations, edges, 's', 't', new Set(), excluded);
  assert.ok(before.some((path) => path.edgeIds.includes('e-ce')));

  const closed = new Set(['e-ce']);
  const after = enumeratePaths(stations, edges, 's', 't', closed, excluded);
  assert.ok(after.length > 0, '关闭 e-ce 后仍存在替代路径');
  assert.ok(
    after.every((path) => !path.edgeIds.includes('e-ce')),
    '所有新路径均不包含已关闭的边',
  );

  const flow = maxFlowMinCut(stations, edges, 's', 't', closed, excluded);
  assert.equal(flow.reachable, true);
  assert.equal(flow.maxFlow, 16, '剩余网络最大流下降为 16（E 的入流仅剩 a->e 与 d->e）');
  assert.ok(flow.flowByEdge['e-ce'] === undefined, '已关闭边不参与流量分配');
});

test('切断所有离开源点的边后判定不可达', () => {
  const { stations, edges, excluded } = seed();
  const closed = new Set(['e-sa', 'e-sb']);
  const paths = enumeratePaths(stations, edges, 's', 't', closed, excluded);
  assert.deepEqual(paths, []);

  const flow = maxFlowMinCut(stations, edges, 's', 't', closed, excluded);
  assert.deepEqual(
    { reachable: flow.reachable, maxFlow: flow.maxFlow, cutEdgeIds: flow.cutEdgeIds },
    { reachable: false, maxFlow: 0, cutEdgeIds: [] },
  );
});

test('排除限制条件等同于临时关闭携带该条件的边并可恢复', () => {
  const { stations, edges, closed } = seed();
  const edge = edges.find((item) => item.id === 'e-sa');
  assert.equal(isEdgeAvailable(edge, new Set(), new Set()), true);
  assert.equal(
    isEdgeAvailable(edge, new Set(), new Set(['c-height'])),
    false,
    '排除限高条件后该边不可用',
  );

  const withoutHeight = maxFlowMinCut(
    stations,
    edges,
    's',
    't',
    closed,
    new Set(['c-height']),
  );
  assert.equal(withoutHeight.maxFlow, 11, '仅剩 S->B 出流，最大流为 11');

  const restored = maxFlowMinCut(stations, edges, 's', 't', closed, new Set());
  assert.equal(restored.maxFlow, 26, '恢复限制条件后容量回到 26');
});

test('邻接表只包含当前可用边，双向边各自独立', () => {
  const { edges } = seed();
  const adjacency = buildAdjacency(edges, new Set(['e-cd']), new Set());
  const outgoingC = adjacency.get('c').map((item) => item.edge.id);
  const outgoingD = adjacency.get('d').map((item) => item.edge.id);
  assert.ok(!outgoingC.includes('e-cd'));
  assert.deepEqual(outgoingD, ['e-dc', 'e-de']);
});

test('同源同点或未知节点返回空结果', () => {
  const { stations, edges, closed, excluded } = seed();
  assert.deepEqual(enumeratePaths(stations, edges, 's', 's', closed, excluded), []);
  const flow = maxFlowMinCut(stations, edges, 's', 'unknown', closed, excluded);
  assert.equal(flow.reachable, false);
});
