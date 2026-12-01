import { test } from 'node:test'
import assert from 'node:assert/strict'
import { buildIndex, collectDownstream, findCycles, topoOrder } from '../graph.js'
import { computeAllStatuses, recomputeSubset, criticalPath, STATUS } from '../status.js'
import { diagnose } from '../diagnose.js'
import { generateSeedGraph } from '../seed.js'

const TODAY = '2026-12-02'

function chain() {
  const nodes = [
    { id: 'a', type: 'batch', label: 'A', duration: 2 },
    { id: 'b', type: 'preprocess', label: 'B', duration: 3 },
    { id: 'c', type: 'detect', label: 'C', duration: 1, records: [{ id: 'r1' }] },
    { id: 'd', type: 'output', label: 'D', duration: 1 }
  ]
  const edges = [
    { id: 'e1', from: 'a', to: 'b' },
    { id: 'e2', from: 'b', to: 'c' },
    { id: 'e3', from: 'c', to: 'd' }
  ]
  return { nodes, edges }
}

test('downstream collection only touches affected nodes', () => {
  const { nodes, edges } = chain()
  const { out } = buildIndex(nodes, edges)
  assert.deepEqual([...collectDownstream(out, ['b'])].sort(), ['b', 'c', 'd'])
})

test('cycle detection finds scc', () => {
  const nodes = [
    { id: 'a', type: 'batch' },
    { id: 'b', type: 'preprocess' },
    { id: 'c', type: 'detect' }
  ]
  const edges = [
    { id: 'e1', from: 'a', to: 'b' },
    { id: 'e2', from: 'b', to: 'c' },
    { id: 'e3', from: 'c', to: 'b' }
  ]
  const cycles = findCycles(nodes, edges)
  assert.equal(cycles.length, 1)
  assert.deepEqual(cycles[0].sort(), ['b', 'c'])
})

test('status propagation: expired batch blocks downstream', () => {
  const { nodes, edges } = chain()
  nodes[0].expiry = '2026-01-01'
  const s = computeAllStatuses(nodes, edges, TODAY)
  assert.equal(s.get('a'), STATUS.EXPIRED)
  assert.equal(s.get('b'), STATUS.BLOCKED)
  assert.equal(s.get('d'), STATUS.BLOCKED)
})

test('expired batch with valid substitute stays ok', () => {
  const { nodes, edges } = chain()
  nodes[0].expiry = '2026-01-01'
  nodes[0].substitutes = [{ name: 's', expiry: '2027-01-01', active: true }]
  assert.equal(computeAllStatuses(nodes, edges, TODAY).get('a'), STATUS.OK)
})

test('incremental recompute matches full recompute', () => {
  const { nodes, edges } = chain()
  const before = computeAllStatuses(nodes, edges, TODAY)
  nodes[0].expiry = '2026-01-01'
  const { out } = buildIndex(nodes, edges)
  const affected = collectDownstream(out, ['a'])
  const inc = recomputeSubset(nodes, edges, affected, before, TODAY)
  const full = computeAllStatuses(nodes, edges, TODAY)
  assert.deepEqual([...inc.entries()], [...full.entries()])
})

test('missing input and blocked path diagnostics', () => {
  const nodes = [
    { id: 'p', type: 'preprocess', label: 'P' },
    { id: 'o', type: 'output', label: 'O' }
  ]
  const edges = [{ id: 'e', from: 'p', to: 'o' }]
  const s = computeAllStatuses(nodes, edges, TODAY)
  const d = diagnose(nodes, edges, s, TODAY)
  assert.equal(d.missingInputs.length, 1)
  assert.equal(d.blockedPaths.length, 1)
})

test('critical path picks longest weighted chain', () => {
  const { nodes, edges } = chain()
  const s = computeAllStatuses(nodes, edges, TODAY)
  const cp = criticalPath(nodes, edges, s)
  assert.deepEqual(cp.path, ['a', 'b', 'c', 'd'])
  assert.equal(cp.length, 7)
})

test('seed graph: 500 nodes, topo valid, recompute fast', () => {
  const { nodes, edges } = generateSeedGraph(500)
  assert.equal(nodes.length, 500)
  assert.equal(topoOrder(nodes, edges).length, 500)
  const t0 = performance.now()
  const s = computeAllStatuses(nodes, edges, TODAY)
  assert.ok(performance.now() - t0 < 200)
  assert.ok(s.size === 500)
})
