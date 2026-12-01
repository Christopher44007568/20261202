import { describe, it, expect } from 'vitest'
import {
  buildNormalPageGraph,
  buildNestedModalGraph,
  buildDrawerGraph
} from '../src/engine/sampleGraphs.js'
import { analyzeGraph, reachableNodeIds } from '../src/engine/analysis.js'
import { createSimState, simulateAction, isVisible } from '../src/engine/simulator.js'
import { createGraph, createNode, createEdge } from '../src/engine/model.js'

describe('analysis on sample graphs', () => {
  it('normal page: duplicate tab path and unreachable banner', () => {
    const graph = buildNormalPageGraph()
    const report = analyzeGraph(graph)
    expect(report.duplicates).toHaveLength(1)
    expect(report.duplicates[0].edgeIds).toContain('e2b')
    expect(report.unreachable.map((i) => i.nodeId)).toEqual(
      expect.arrayContaining(['n_banner_btn', 'n_trap'])
    )
  })

  it('normal page: self-loop without exit is a trap', () => {
    const graph = buildNormalPageGraph()
    const report = analyzeGraph(graph)
    expect(report.traps).toHaveLength(1)
    expect(report.traps[0].nodeIds).toEqual(['n_trap'])
  })

  it('nested modal: missing back edges on confirm and orphan modals', () => {
    const graph = buildNestedModalGraph()
    const report = analyzeGraph(graph)
    const targets = report.missingBack.map((i) => i.targetId).sort()
    expect(targets).toEqual(['m_c_ok'])
    expect(report.unreachable.map((i) => i.nodeId)).toContain('m_orphan')
  })

  it('drawer: self-loop trap on modal button and unreachable ghost modal', () => {
    const graph = buildDrawerGraph()
    const report = analyzeGraph(graph)
    expect(report.traps.some((t) => t.nodeIds.includes('d_m_ok'))).toBe(true)
    expect(report.unreachable.map((i) => i.nodeId)).toContain('d_ghost')
    expect(report.missingBack.map((i) => i.targetId)).toContain('d_m_ok')
  })

  it('reachability ignores no-entry graph', () => {
    const graph = createGraph({ nodes: [createNode({ id: 'a' })], edges: [] })
    expect(reachableNodeIds(graph).size).toBe(0)
  })
})

describe('simulator', () => {
  it('walks tab order and records every step', () => {
    const graph = buildNormalPageGraph()
    const state = createSimState(graph)
    simulateAction(graph, state, 'Tab')
    expect(state.currentId).toBe('n_search')
    simulateAction(graph, state, 'Tab')
    expect(state.currentId).toBe('n_help')
    expect(state.steps).toHaveLength(3)
  })

  it('opens modal, hides outside nodes, and back restores focus', () => {
    const graph = buildNestedModalGraph()
    const state = createSimState(graph)
    simulateAction(graph, state, 'Tab')
    expect(state.currentId).toBe('m_open_settings')
    simulateAction(graph, state, 'Enter')
    expect(state.currentId).toBe('m_s_tab1')
    expect(state.openLayers.has('m_settings')).toBe(true)
    const tab1 = graph.nodes.find((n) => n.id === 'm_s_tab1')
    expect(isVisible(tab1, state.openLayers)).toBe(true)
    expect(isVisible(graph.nodes.find((n) => n.id === 'm_logo'), state.openLayers)).toBe(false)
    simulateAction(graph, state, 'Tab')
    simulateAction(graph, state, 'Tab')
    simulateAction(graph, state, 'Tab')
    expect(state.currentId).toBe('m_s_close')
    simulateAction(graph, state, 'Back')
    expect(state.currentId).toBe('m_open_settings')
    expect(state.openLayers.size).toBe(0)
  })

  it('esc without back edge warns and forces focus back to opener', () => {
    const graph = buildNestedModalGraph()
    const state = createSimState(graph)
    simulateAction(graph, state, 'Tab')
    simulateAction(graph, state, 'Enter')
    simulateAction(graph, state, 'Tab')
    simulateAction(graph, state, 'Tab')
    simulateAction(graph, state, 'Enter')
    expect(state.currentId).toBe('m_c_ok')
    const record = simulateAction(graph, state, 'Esc')
    expect(record.warning).toContain('返回点缺失')
    expect(state.currentId).toBe('m_s_confirm')
    expect(state.openLayers.has('m_confirm')).toBe(false)
  })

  it('deleting a back edge immediately flags the enter path', () => {
    const graph = buildNestedModalGraph()
    const before = analyzeGraph(graph)
    expect(before.missingBack.map((i) => i.targetId)).not.toContain('m_s_tab1')
    graph.edges = graph.edges.filter((e) => e.id !== 'mback1')
    const after = analyzeGraph(graph)
    expect(after.missingBack.map((i) => i.targetId)).toContain('m_s_tab1')
    expect(after.flaggedEdgeIds).toContain('menter1')
  })

  it('records warning when tab has no exit', () => {
    const graph = createGraph({
      nodes: [createNode({ id: 'a' })],
      edges: [],
      entryNodeId: 'a'
    })
    const state = createSimState(graph)
    const record = simulateAction(graph, state, 'Tab')
    expect(record.ok).toBe(false)
    expect(record.warning).toContain('Tab')
  })

  it('shift+tab follows shift edges', () => {
    const graph = buildDrawerGraph()
    const state = createSimState(graph)
    simulateAction(graph, state, 'Tab')
    expect(state.currentId).toBe('d_search')
    simulateAction(graph, state, 'Shift+Tab')
    expect(state.currentId).toBe('d_menu')
  })
})

describe('duplicate detection', () => {
  it('flags identical source-target-type edges', () => {
    const graph = createGraph({
      nodes: [createNode({ id: 'a' }), createNode({ id: 'b' })],
      edges: [
        createEdge({ id: 'x1', source: 'a', target: 'b', type: 'tab' }),
        createEdge({ id: 'x2', source: 'a', target: 'b', type: 'tab' })
      ],
      entryNodeId: 'a'
    })
    expect(analyzeGraph(graph).duplicates[0].edgeIds).toEqual(['x1', 'x2'])
  })
})
